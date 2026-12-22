import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SABACC_DEALER_PLAYER_ID,
  SABACC_TURN_TIMEOUT_SEC,
  SabaccTableEngine,
  compareSabaccHands,
  createSabaccDeck,
  sumSabaccHand,
  type SabaccCard,
} from './sabaccEngine.ts';
import {
  RoomRegistry,
  routeHostClientMessage,
  type ServerMessage,
} from './multiplayerProtocol.ts';

function seededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function card(value: number, suit: SabaccCard['suit'] = 'Sand', id = 1): SabaccCard {
  return { id, value, suit, label: value > 0 ? `+${value}` : `${value}` };
}

test('createSabaccDeck produces 62 valid cards with two Sylop wilds', () => {
  const deck = createSabaccDeck(seededRng(42));
  assert.equal(deck.length, 62);
  const sylops = deck.filter((c) => c.value === 0 && c.suit === 'Sylop');
  assert.equal(sylops.length, 2);
  const pos = deck.filter((c) => c.value > 0);
  const neg = deck.filter((c) => c.value < 0);
  assert.equal(pos.length, 30);
  assert.equal(neg.length, 30);
});

test('compareSabaccHands enforces Pure Sabacc and tie-breaker hierarchy', () => {
  const pureTwo = [card(4), card(-4)];
  const pureThree = [card(2), card(3), card(-5)];
  const plusOne = [card(5), card(-4)];
  const minusOne = [card(-5), card(4)];
  const minusOneThree = [card(-3), card(-1), card(3)];

  assert.equal(sumSabaccHand(pureTwo), 0);
  assert.ok(compareSabaccHands(pureTwo, plusOne) > 0, 'Pure Sabacc beats +1');
  assert.ok(compareSabaccHands(pureThree, pureTwo) > 0, 'More cards breaks Pure Sabacc tie');
  assert.ok(compareSabaccHands(plusOne, minusOne) > 0, 'Positive beats negative on |total| tie');
  assert.ok(compareSabaccHands(minusOneThree, plusOne) > 0, 'More cards beats higher sign');
  assert.equal(compareSabaccHands([card(5), card(-3)], [card(5), card(-3)]), 0, 'Identical hands tie');
});

test('solo seating spawns house rival and removes it when second human joins', () => {
  const eng = new SabaccTableEngine('sabacc_center', seededRng(7));
  eng.join('p1', 'Han', '#fbbf24', 50);
  let dto = eng.getDTOForViewer('p1');
  assert.equal(dto.humanCount, 1);
  assert.equal(dto.phase, 'BETTING');
  assert.ok(dto.seats.some((s) => s.isBot && s.playerId === SABACC_DEALER_PLAYER_ID));

  // Second human joins -> house bot steps aside for pure PvP
  eng.join('p2', 'Lando', '#38bdf8', 50);
  dto = eng.getDTOForViewer('p1');
  assert.equal(dto.humanCount, 2);
  assert.equal(dto.seats.some((s) => s.isBot), false);
});

test('table enforces 4-human maximum capacity', () => {
  const eng = new SabaccTableEngine('sabacc_west', seededRng(9));
  assert.equal(eng.join('p1', 'A').error, undefined);
  assert.equal(eng.join('p2', 'B').error, undefined);
  assert.equal(eng.join('p3', 'C').error, undefined);
  assert.equal(eng.join('p4', 'D').error, undefined);
  const fifth = eng.join('p5', 'E');
  assert.ok(fifth.error);
  assert.equal(eng.getHumanCount(), 4);
});

test('private hole cards remain hidden from opponents until RESULT showdown', () => {
  const eng = new SabaccTableEngine('sabacc_center', seededRng(11));
  eng.join('p1', 'Alice');
  eng.join('p2', 'Bob');
  const dealOut = eng.deal('p1', 25);
  assert.equal(dealOut.payouts.length, 2);
  assert.equal(dealOut.payouts[0].delta, -25);
  assert.equal(dealOut.payouts[1].delta, -25);

  const viewA = eng.getDTOForViewer('p1');
  const seatAforA = viewA.seats.find((s) => s.playerId === 'p1')!;
  const seatBforA = viewA.seats.find((s) => s.playerId === 'p2')!;
  assert.equal(seatAforA.hand.length, 2);
  assert.notEqual(seatAforA.handTotal, null);
  assert.equal(seatBforA.hand.length, 0, 'Opponent cards must be hidden during play');
  assert.equal(seatBforA.handTotal, null);
  assert.equal(seatBforA.cardCount, 2);

  // Out-of-turn action rejected
  const bad = eng.performAction('p2', 'draw');
  assert.ok(bad.error);

  // Both stand -> immediate showdown reveals both hands
  eng.performAction('p1', 'stand');
  eng.performAction('p2', 'stand');
  const resultView = eng.getDTOForViewer('p1');
  assert.equal(resultView.phase, 'RESULT');
  assert.equal(resultView.seats.find((s) => s.playerId === 'p1')!.hand.length, 2);
  assert.equal(resultView.seats.find((s) => s.playerId === 'p2')!.hand.length, 2);
  assert.notEqual(resultView.seats.find((s) => s.playerId === 'p2')!.handTotal, null);
});

test('raise requires opponent to call or fold before card moves', () => {
  const eng = new SabaccTableEngine('sabacc_west', seededRng(13));
  eng.join('p1', 'Luke');
  eng.join('p2', 'Leia');
  eng.deal('p1', 10);

  const raiseRes = eng.performAction('p1', 'raise', { amount: 20 });
  assert.equal(raiseRes.error, undefined);
  assert.equal(eng.currentBet, 30);
  assert.equal(eng.mainPot, 40);
  assert.equal(raiseRes.payouts[0].delta, -20);

  eng.performAction('p1', 'stand');

  // p2 cannot stand before calling the raise
  const blocked = eng.performAction('p2', 'stand');
  assert.ok(blocked.error);

  const callRes = eng.performAction('p2', 'call');
  assert.equal(callRes.error, undefined);
  assert.equal(callRes.payouts[0].delta, -20);
  assert.equal(eng.mainPot, 60);

  // Now p2 can stand and resolve the hand
  const endRes = eng.performAction('p2', 'stand');
  assert.equal(eng.phase, 'RESULT');
  assert.ok(endRes.payouts.length >= 1);
  const totalWon = endRes.payouts.reduce((s, p) => s + p.delta, 0);
  assert.ok(totalWon >= 60);
});

test('doubles on Chance Cubes trigger Sabacc Shift and scramble cards', () => {
  // Construct RNG that yields doubles (0.0 -> die 1) on cube roll calls
  let callCount = 0;
  const rng = () => {
    callCount += 1;
    // Deck shuffle uses exactly 61 calls (i = 61..1); return 0.01 for die rolls -> doubles (1, 1)
    if (callCount > 61) return 0.01;
    return ((callCount * 37) % 100) / 100;
  };
  const eng = new SabaccTableEngine('sabacc_east', rng);
  eng.join('p1', 'Rex');
  eng.join('p2', 'Ahsoka');
  eng.deal('p1', 10);

  eng.performAction('p1', 'draw');
  const endRound = eng.performAction('p2', 'draw');
  const shiftEv = endRound.events.find((e) => e.kind === 'shift');
  assert.ok(shiftEv, 'Expected Sabacc Shift on rolled doubles');
  assert.equal(eng.round, 2);
});

test('turn timeout auto-stands AFK player so table never stalls', () => {
  const eng = new SabaccTableEngine('sabacc_west', seededRng(21));
  eng.join('p1', 'AFK');
  eng.join('p2', 'Active');
  eng.deal('p1', 10);
  assert.equal(eng.turnSeatIndex, 0);

  // Step past full timeout in realistic 1s slices
  for (let i = 0; i < SABACC_TURN_TIMEOUT_SEC + 2; i++) {
    eng.step(1.0);
  }
  assert.equal(eng.getDTOForViewer('p1').seats[0].status, 'stood');
  assert.equal(eng.turnSeatIndex, 1);
});

test('opponent leaving mid-hand awards pot and preserves RESULT phase', () => {
  const eng = new SabaccTableEngine('sabacc_center', seededRng(33));
  eng.join('p1', 'Winner');
  eng.join('p2', 'Quitter');
  eng.deal('p1', 50);

  const leaveOut = eng.leave('p2');
  assert.equal(eng.phase, 'RESULT', 'Survivor must see RESULT screen after opponent quits');
  assert.equal(leaveOut.payouts.length, 1);
  assert.equal(leaveOut.payouts[0].playerId, 'p1');
  assert.ok(leaveOut.payouts[0].delta >= 100);
});

test('routeHostClientMessage routes full multiplayer Sabacc flow and cleans up on leave', () => {
  const reg = new RoomRegistry();
  const inbox = new Map<string, ServerMessage[]>();
  const occupancyBroadcasts: Record<string, number>[] = [];

  const sendTo = (id: string, msg: ServerMessage) => {
    const list = inbox.get(id) ?? [];
    list.push(msg);
    inbox.set(id, list);
  };
  const broadcast = (_room: string, msg: ServerMessage) => {
    if (msg.type === 'sabacc:occupancy') occupancyBroadcasts.push(msg.counts);
  };

  routeHostClientMessage(
    reg,
    'host1',
    {
      type: 'room:join',
      roomCode: 'SABC99',
      player: { name: 'Host', classId: 'smuggler', zone: 'casino', x: 0, y: 0, z: 0, yaw: 0, hp: 90, maxHp: 90 },
    },
    sendTo,
    broadcast
  );
  routeHostClientMessage(
    reg,
    'cli1',
    {
      type: 'room:join',
      roomCode: 'SABC99',
      player: { name: 'Brother', classId: 'bounty_hunter', zone: 'casino', x: 1, y: 0, z: 0, yaw: 0, hp: 110, maxHp: 110 },
    },
    sendTo,
    broadcast
  );

  routeHostClientMessage(reg, 'host1', { type: 'sabacc:join', tableId: 'sabacc_center', stake: 25 }, sendTo, broadcast);
  routeHostClientMessage(reg, 'cli1', { type: 'sabacc:join', tableId: 'sabacc_center', stake: 25 }, sendTo, broadcast);

  assert.equal(occupancyBroadcasts.at(-1)?.sabacc_center, 2);

  routeHostClientMessage(reg, 'host1', { type: 'sabacc:deal', stake: 25 }, sendTo, broadcast);
  const hostSyncs = (inbox.get('host1') ?? []).filter((m) => m.type === 'sabacc:sync');
  const cliSyncs = (inbox.get('cli1') ?? []).filter((m) => m.type === 'sabacc:sync');
  const lastHostDto = hostSyncs.at(-1);
  const lastCliDto = cliSyncs.at(-1);
  assert.equal(lastHostDto?.type, 'sabacc:sync');
  assert.equal(lastCliDto?.type, 'sabacc:sync');

  if (lastHostDto?.type === 'sabacc:sync' && lastCliDto?.type === 'sabacc:sync') {
    assert.equal(lastHostDto.table.seats.find((s) => s.playerId === 'host1')!.hand.length, 2);
    assert.equal(lastHostDto.table.seats.find((s) => s.playerId === 'cli1')!.hand.length, 0);
    assert.equal(lastCliDto.table.seats.find((s) => s.playerId === 'cli1')!.hand.length, 2);
    assert.equal(lastCliDto.table.seats.find((s) => s.playerId === 'host1')!.hand.length, 0);
  }

  routeHostClientMessage(reg, 'cli1', { type: 'room:leave' }, sendTo, broadcast);
  assert.equal(occupancyBroadcasts.at(-1)?.sabacc_center, 1);
});
