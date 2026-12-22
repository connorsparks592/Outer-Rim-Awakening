import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASS_ORDER,
  PLAYER_CLASSES,
  computeClassStats,
  getClassDef,
  isValidClassId,
} from './classes.ts';
import {
  EMPTY_ROOM_TTL_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  RoomRegistry,
  SERVER_HOST_ID,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  routeHostClientMessage,
  sanitizeDisplayName,
  type ServerMessage,
} from './multiplayerProtocol.ts';
import {
  applyRadialDeadzone,
  createGamepadEdgeState,
  pollXboxGamepad,
} from './gamepad.ts';
import { ServerRoomSimulation } from './serverRaceSim.ts';
import { createAnnouncerTracker, deriveRaceAnnouncements } from './raceAnnouncer.ts';
import { getMaxTradeableQty } from './items.ts';
import {
  CombatSimulation,
  KRAYT_TELEGRAPH_COOLDOWN_SEC,
  KRAYT_TELEGRAPH_DURATION_SEC,
} from './combatEngine.ts';

test('all playable classes exist with valid stats', () => {
  assert.equal(CLASS_ORDER.length, 4);
  for (const id of CLASS_ORDER) {
    assert.equal(isValidClassId(id), true);
    const def = PLAYER_CLASSES[id];
    assert.ok(def.baseMaxHp >= 80);
    assert.ok(def.blasterDamage >= 15);
    assert.ok(def.fireCooldown >= 0.1 && def.fireCooldown <= 0.5);
    assert.ok(def.speedMultiplier >= 0.8 && def.speedMultiplier <= 1.3);
  }
  assert.equal(getClassDef('unknown_class').id, 'bounty_hunter');
});

test('computeClassStats applies vest and capacitor bonuses cleanly', () => {
  const base = computeClassStats('heavy_trooper');
  const buffed = computeClassStats('heavy_trooper', { hasVestBonus: true, capacitorBonus: 10 });
  assert.equal(buffed.maxHp, base.maxHp + 25);
  assert.equal(buffed.energyRegenBonus, base.energyRegenBonus + 10);
});

test('generateRoomCode returns unambiguous uppercase code of expected length', () => {
  const code = generateRoomCode();
  assert.equal(code.length, ROOM_CODE_LENGTH);
  assert.equal(isValidRoomCode(code), true);
  for (const ch of code) {
    assert.ok(ROOM_CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
  }
});

test('normalizeRoomCode and sanitizeDisplayName clean user inputs', () => {
  assert.equal(normalizeRoomCode(' mk-49tx '), 'MK49TX');
  assert.equal(isValidRoomCode('a1'), false);
  assert.equal(isValidRoomCode('mk49tx'), true);
  assert.equal(sanitizeDisplayName('  '), 'Spacer');
  assert.equal(sanitizeDisplayName('Boba\u0007FettExtraLongName'), 'BobaFettExtraLon');
});

test('RoomRegistry isolates rooms, updates players, and keeps authoritative SERVER host', () => {
  const reg = new RoomRegistry();
  const aJoin = reg.joinRoom('p1', 'ab12cd', {
    name: 'Alice',
    classId: 'smuggler',
    zone: 'cantina',
    x: 1,
    y: 0,
    z: 2,
    yaw: 0.5,
    hp: 90,
    maxHp: 90,
  });
  assert.equal(aJoin.ok, true);
  if (!aJoin.ok) return;
  assert.equal(aJoin.hostId, SERVER_HOST_ID);
  assert.equal(aJoin.snapshot.length, 1);

  const bJoin = reg.joinRoom('p2', 'AB12CD', {
    name: 'Bob',
    classId: 'heavy_trooper',
    zone: 'cantina',
    x: -2,
    y: 0,
    z: 4,
    yaw: 1.2,
    hp: 145,
    maxHp: 145,
  });
  assert.equal(bJoin.ok, true);
  if (!bJoin.ok) return;
  assert.equal(bJoin.snapshot.length, 2);
  assert.equal(bJoin.hostId, SERVER_HOST_ID);

  const otherJoin = reg.joinRoom('p3', 'ZZ99YY', { name: 'Eve', classId: 'shadow_scout' });
  assert.equal(otherJoin.ok, true);
  assert.equal(reg.getRoomPlayers('AB12CD').length, 2);
  assert.equal(reg.getRoomPlayers('ZZ99YY').length, 1);

  const upd = reg.updatePlayer('p2', { x: 10, z: -5, moving: true, zone: 'spaceport' });
  assert.ok(upd);
  assert.equal(upd.player.x, 10);
  assert.equal(upd.player.zone, 'spaceport');
  assert.equal(upd.player.moving, true);

  const shot = reg.recordShot('p2', 'spaceport', [10, 1.2, -5], [0, 0, 2]);
  assert.ok(shot);
  assert.equal(shot.shot.dir[2], 1);

  const left = reg.leaveRoom('p1');
  assert.ok(left);
  assert.equal(left.hostId, SERVER_HOST_ID);
  assert.equal(reg.getRoomPlayers('AB12CD').length, 1);

  // Switching p2 into ZZ99YY retains empty room briefly for reconnects, then prunes after TTL
  const switched = reg.joinRoom('p2', 'ZZ99YY', { name: 'Bob' });
  assert.equal(switched.ok, true);
  if (switched.ok) {
    assert.equal(switched.leftRoom?.roomCode, 'AB12CD');
  }
  assert.equal(reg.getRoomInfo('AB12CD').exists, true);
  const pruned = reg.pruneExpiredRooms(Date.now() + EMPTY_ROOM_TTL_MS + 100);
  assert.ok(pruned.includes('AB12CD'));
  assert.equal(reg.getRoomInfo('AB12CD').exists, false);
  assert.equal(reg.getRoomPlayers('ZZ99YY').length, 2);
});

import {
  MOS_ESPA_SEATS,
  SEAT_SLOT_SPACING,
  getPodiumWorldTransform,
  getSeatSlotTransform,
  mapRotatedPointerDelta,
  mapRotatedStickVector,
} from './seats.ts';
import {
  cameraYawForBodyYaw,
  createPerfGovernor,
  getEffectiveBroadcastIntervalSec,
  getPerfConfig,
  recordPerfSample,
  selectInitialPerfTier,
  shouldRenderPodraceBroadcast,
} from './perfOptimizer.ts';

test('dual seat slots sit side-by-side without overlapping and podiums face viewers', () => {
  for (const seat of MOS_ESPA_SEATS) {
    const s0 = getSeatSlotTransform(seat, 0);
    const s1 = getSeatSlotTransform(seat, 1);
    const dist = Math.hypot(s1.x - s0.x, s1.z - s0.z);
    assert.ok(Math.abs(dist - SEAT_SLOT_SPACING) < 1e-4, `Expected ${SEAT_SLOT_SPACING}m spacing for ${seat.id}`);
    assert.equal(s0.y, seat.y);
    assert.equal(s1.y, seat.y);

    const p0 = getPodiumWorldTransform(seat, 0);
    const p1 = getPodiumWorldTransform(seat, 1);
    const podDist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    assert.ok(Math.abs(podDist - SEAT_SLOT_SPACING) < 1e-4, `Podium spacing mismatch for ${seat.id}`);
    assert.ok(p0.screenTiltX < -0.5 && p0.screenTiltX > -1.3, `Expected upward screen tilt for ${seat.id}`);
  }
});

test('rotated horizontal landscape maps screen deltas back cleanly', () => {
  assert.deepEqual(mapRotatedPointerDelta(10, -4, false), { dx: 10, dy: -4 });
  assert.deepEqual(mapRotatedPointerDelta(10, -4, true), { dx: -4, dy: -10 });
  assert.deepEqual(mapRotatedStickVector(0, -1, true), { x: -1, y: -0 });
});

test('RoomRegistry enforces 2 seats per section and frees slots on release or zone exit', () => {
  const reg = new RoomRegistry();
  reg.joinRoom('p1', 'RACE01', { name: 'Han', zone: 'mos_espa' });
  reg.joinRoom('p2', 'RACE01', { name: 'Luke', zone: 'mos_espa' });
  reg.joinRoom('p3', 'RACE01', { name: 'Chewie', zone: 'mos_espa' });
  reg.joinRoom('other', 'RACE99', { name: 'Lando', zone: 'mos_espa' });

  const c1 = reg.claimSeat('p1', 'seat_vip_box');
  assert.equal(c1.ok, true);
  if (c1.ok) assert.equal(c1.seatSlot, 0);

  // Re-claiming same section is idempotent
  const c1Again = reg.claimSeat('p1', 'seat_vip_box');
  assert.equal(c1Again.ok, true);
  if (c1Again.ok) assert.equal(c1Again.seatSlot, 0);

  const c2 = reg.claimSeat('p2', 'seat_vip_box');
  assert.equal(c2.ok, true);
  if (c2.ok) assert.equal(c2.seatSlot, 1);

  // 3rd player in same room cannot take the full section
  const c3 = reg.claimSeat('p3', 'seat_vip_box');
  assert.equal(c3.ok, false);

  // Different room code is completely isolated
  const cOther = reg.claimSeat('other', 'seat_vip_box');
  assert.equal(cOther.ok, true);
  if (cOther.ok) assert.equal(cOther.seatSlot, 0);

  // Releasing slot 0 opens it for p3
  const rel = reg.releaseSeat('p1');
  assert.ok(rel);
  assert.equal(rel.player.seatId, null);
  const c3Retry = reg.claimSeat('p3', 'seat_vip_box');
  assert.equal(c3Retry.ok, true);
  if (c3Retry.ok) assert.equal(c3Retry.seatSlot, 0);

  // Leaving mos_espa clears seat automatically
  const exit = reg.updatePlayer('p2', { zone: 'cantina' });
  assert.ok(exit);
  assert.equal(exit.player.seatId, null);
  assert.equal(exit.player.seatSlot, null);
});

test('perfOptimizer picks device tier and adapts smoothly on frame drops', () => {
  assert.equal(selectInitialPerfTier({ isTouchDevice: true, hardwareConcurrency: 4 }), 'performance');
  assert.equal(selectInitialPerfTier({ isTouchDevice: true, hardwareConcurrency: 8 }), 'balanced');
  assert.equal(selectInitialPerfTier({ isTouchDevice: false, hardwareConcurrency: 8 }), 'high');

  const gov = createPerfGovernor('high');
  let changed = false;
  for (let i = 0; i < 60; i++) {
    if (recordPerfSample(gov, 34, 3 + i * 0.05)) changed = true;
  }
  assert.equal(changed, true);
  assert.equal(gov.tier, 'balanced');
  assert.ok(getPerfConfig('balanced').shadowMapInterval > getPerfConfig('high').shadowMapInterval);

  // Recover back to high only after sustained fast frames
  let recovered = false;
  for (let i = 0; i < 140; i++) {
    if (recordPerfSample(gov, 10, 10 + i * 0.05)) recovered = true;
  }
  assert.equal(recovered, true);
  assert.equal(gov.tier, 'high');
});

test('shouldRenderPodraceBroadcast skips lobby, off-zone, and non-stand spectator cams', () => {
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'cantina', isSeated: false, spectatorCamMode: 'stand', playerZ: 0 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: false, spectatorCamMode: 'stand', playerZ: 54 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: true, spectatorCamMode: 'follow', playerZ: 36.9 }),
    false
  );
  assert.equal(
    shouldRenderPodraceBroadcast({ zone: 'mos_espa', isSeated: true, spectatorCamMode: 'stand', playerZ: 36.9 }),
    true
  );
});

test('cameraYawForBodyYaw aligns camera look direction with character facing direction', () => {
  // Camera forward Z is -Math.cos(camYaw); body forward Z is +Math.cos(playerYaw).
  // Body faces -Z (North, away from Chalmun's door at +Z) when playerYaw = Math.PI -> camFwdZ = -1
  assert.equal(Math.round(-Math.cos(cameraYawForBodyYaw(Math.PI))), -1);
  // Body faces +Z (South, away from Cantina interior exit at -Z) when playerYaw = 0 -> camFwdZ = +1
  assert.equal(Math.round(-Math.cos(cameraYawForBodyYaw(0))), 1);
});

import {
  DROID_COLORS,
  DROID_TYPES,
  computeDroidCreditReward,
  computeDroidPerks,
  computeTaxiFare,
  getDroidColorPreset,
  sanitizeCompanionDroid,
} from './droids.ts';

test('companion droids expose 8 distinct colors and meaningful active/passive perks', () => {
  assert.ok(DROID_COLORS.length >= 8);
  const uniqueIds = new Set(DROID_COLORS.map((c) => c.id));
  assert.equal(uniqueIds.size, DROID_COLORS.length);
  assert.equal(getDroidColorPreset('violet').id, 'violet');
  assert.equal(getDroidColorPreset('missing').id, DROID_COLORS[0].id);

  assert.equal(sanitizeCompanionDroid({ type: 'invalid', colorId: 'cobalt' }), null);
  assert.deepEqual(sanitizeCompanionDroid({ type: 'protocol', colorId: 'emerald' }), {
    type: 'protocol',
    colorId: 'emerald',
  });

  const astroPerks = computeDroidPerks({ type: 'astromech', colorId: 'cobalt' }, 0);
  assert.ok(astroPerks.energyRegenMult > 1.2);
  assert.equal(DROID_TYPES.astromech.activeHealHp > 0, true);

  const protoBase = computeDroidPerks({ type: 'protocol', colorId: 'gold' }, 0);
  const protoBuff = computeDroidPerks({ type: 'protocol', colorId: 'gold' }, 5);
  assert.ok(protoBase.creditBonusMult > 1.2);
  assert.ok(protoBuff.damageMult > 1.2 && protoBuff.speedMult > 1.1);
  assert.equal(computeDroidCreditReward(100, { type: 'protocol', colorId: 'gold' }), 125);
  assert.equal(computeTaxiFare(15, { type: 'protocol', colorId: 'gold' }), 8);
  assert.equal(computeTaxiFare(15, null), 15);
});

test('RoomRegistry manages party invites, shared mission credit, companion sync, and auto-disband', () => {
  const reg = new RoomRegistry();
  reg.joinRoom('p1', 'PARTY1', {
    name: 'Din',
    classId: 'bounty_hunter',
    companion: { type: 'astromech', colorId: 'cobalt' },
  });
  reg.joinRoom('p2', 'PARTY1', { name: 'Grogu', classId: 'shadow_scout' });
  reg.joinRoom('p3', 'PARTY1', { name: 'Cara', classId: 'heavy_trooper' });
  reg.joinRoom('outsider', 'OTHER9', { name: 'Greef' });

  // Cannot invite across rooms or invite self
  assert.equal(reg.inviteToParty('p1', 'p1').ok, false);
  assert.equal(reg.inviteToParty('p1', 'outsider').ok, false);

  const inv = reg.inviteToParty('p1', 'p2');
  assert.equal(inv.ok, true);
  if (inv.ok) assert.equal(inv.fromName, 'Din');

  const declined = reg.respondPartyInvite('p2', 'p1', false);
  assert.equal(declined.ok, true);
  if (declined.ok) assert.equal(declined.accepted, false);

  const accepted = reg.respondPartyInvite('p2', 'p1', true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return;
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.memberIds.length, 2);

  // Shared mission credit targets ONLY other party members (not p3 who isn't in party)
  const credit = reg.getPartyCreditTargets('p1', 'droid', 2, 120);
  assert.ok(credit);
  assert.deepEqual(credit.targetIds, ['p2']);
  assert.equal(credit.stage, 2);
  assert.equal(credit.rewardCredits, 120);

  // Companion updates sanitize & persist
  const upd = reg.updatePlayer('p2', { companion: { type: 'protocol', colorId: 'violet' } });
  assert.ok(upd);
  assert.deepEqual(upd.player.companion, { type: 'protocol', colorId: 'violet' });

  // Leaving room disbands a 2-player party cleanly
  const left = reg.leaveRoom('p1');
  assert.ok(left);
  assert.equal(left.partyUpdates?.remainingMemberIds.length, 0);
  const p2After = reg.getRoomPlayers('PARTY1').find((p) => p.id === 'p2');
  assert.equal(p2After?.partyId, null);
});

test('getEffectiveBroadcastIntervalSec delivers 30fps+ seat monitors on real GPUs', () => {
  const perfCfg = getPerfConfig('performance');
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: true,
      spectatorCamMode: 'stand',
      isSoftwareGl: false,
    }),
    0.033
  );
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: false,
      spectatorCamMode: 'stand',
      isSoftwareGl: false,
    }),
    perfCfg.broadcastIntervalSec
  );
  assert.equal(
    getEffectiveBroadcastIntervalSec(perfCfg, {
      isSeated: true,
      spectatorCamMode: 'stand',
      isSoftwareGl: true,
    }),
    Math.max(perfCfg.broadcastIntervalSec, 0.1)
  );
});

test('ServerRoomSimulation drives authoritative podraces, wagers, and settlements on server', () => {
  const sim = new ServerRoomSimulation();
  const initialDayTime = sim.dayTime;
  const betRes = sim.placeBet('p1', 'twin_sun', 50);
  assert.equal(betRes.ok, true);
  assert.equal(sim.placeBet('p1', 'crimson_dart', 25).ok, false);

  assert.equal(sim.startRaceNow(), true);
  assert.equal(sim.status, 'LIVE');

  let settled = [] as ReturnType<ServerRoomSimulation['step']>;
  for (let i = 0; i < 4000; i++) {
    const res = sim.step(0.1, true);
    if (res.length > 0) {
      settled = res;
      break;
    }
  }
  assert.equal(settled.length, 1);
  assert.equal(settled[0].playerId, 'p1');
  assert.ok(sim.dayTime !== initialDayTime);
  assert.equal(sim.status, 'FINISHED');
});

test('ServerRoomSimulation supports canceling open bets and refunds all-DNF voided heats', () => {
  const sim = new ServerRoomSimulation();
  const first = sim.placeBet('p1', 'twin_sun', 60);
  assert.equal(first.ok, true);
  if (first.ok) assert.equal(first.bet.heatNumber, sim.heatNumber);

  const cancelled = sim.cancelBet('p1');
  assert.equal(cancelled.ok, true);
  if (cancelled.ok) assert.equal(cancelled.bet.amount, 60);
  assert.equal(sim.getPlayerBet('p1'), null);

  // Re-bet after canceling, then start and verify cancel is blocked once LIVE
  const second = sim.placeBet('p1', 'crimson_dart', 45);
  assert.equal(second.ok, true);
  assert.equal(sim.startRaceNow(), true);
  assert.equal(sim.cancelBet('p1').ok, false);

  // Simulate all pods DNF -> heat voids and bettor receives full refund
  for (const r of sim.racers) {
    r.dnf = true;
    r.speed = 0;
  }
  const settlements = sim.step(0.1, true);
  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].won, false);
  assert.equal(settlements[0].payout, 45);
  assert.match(settlements[0].message, /refund/i);
  assert.equal(sim.status, 'FINISHED');
});

test('deriveRaceAnnouncements emits countdown, start, lead change, and checkered flag lines', () => {
  const tracker = createAnnouncerTracker();
  const baseStandings = [
    { id: 'a', name: 'Korr', rank: 1, lap: 1, dnf: false, finished: false },
    { id: 'b', name: 'Sola', rank: 2, lap: 1, dnf: false, finished: false },
  ];

  // Spectator sits -> OPEN countdown triggered
  const openEvents = deriveRaceAnnouncements(
    { heatNumber: 1, status: 'OPEN', waitingForSeat: false, countdown: 6, totalLaps: 3, callout: null, standings: baseStandings },
    tracker,
    1000
  );
  assert.ok(openEvents.some((e) => e.chimeKind === 'countdown'));

  // Race starts
  const startEvents = deriveRaceAnnouncements(
    { heatNumber: 1, status: 'LIVE', waitingForSeat: false, countdown: 0, totalLaps: 3, callout: null, standings: baseStandings },
    tracker,
    2000
  );
  assert.ok(startEvents.some((e) => e.chimeKind === 'start'));

  // Final lap lead change
  const finalEvents = deriveRaceAnnouncements(
    {
      heatNumber: 1,
      status: 'LIVE',
      waitingForSeat: false,
      countdown: 0,
      totalLaps: 3,
      callout: null,
      standings: [
        { id: 'b', name: 'Sola', rank: 1, lap: 3, dnf: false, finished: false },
        { id: 'a', name: 'Korr', rank: 2, lap: 2, dnf: false, finished: false },
      ],
    },
    tracker,
    8000
  );
  assert.ok(finalEvents.some((e) => /Final lap/i.test(e.text)));

  // Checkered flag finish
  const finishEvents = deriveRaceAnnouncements(
    {
      heatNumber: 1,
      status: 'FINISHED',
      waitingForSeat: false,
      countdown: 10,
      totalLaps: 3,
      callout: null,
      standings: [
        { id: 'b', name: 'Sola', rank: 1, lap: 3, dnf: false, finished: true },
        { id: 'a', name: 'Korr', rank: 2, lap: 3, dnf: false, finished: true },
      ],
    },
    tracker,
    12000
  );
  assert.ok(finishEvents.some((e) => e.chimeKind === 'finish' && /Sola/.test(e.text)));
});

test('applyRadialDeadzone and pollXboxGamepad handle deadzone, sticks, and rising-edge buttons', () => {
  assert.deepEqual(applyRadialDeadzone(0.08, -0.09, 0.16), { x: 0, y: 0 });
  const full = applyRadialDeadzone(1, 0, 0.16);
  assert.ok(Math.abs(full.x - 1) < 1e-6);
  assert.equal(full.y, 0);

  const edge = createGamepadEdgeState();
  const makePad = (
    axes: [number, number, number, number],
    pressedIndices: number[]
  ): Gamepad => {
    const buttons = Array.from({ length: 16 }, (_, idx) => {
      const pressed = pressedIndices.includes(idx);
      return { pressed, touched: pressed, value: pressed ? 1 : 0 };
    });
    return {
      id: 'Retroid Pocket 5 Controller (Xbox)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes,
      buttons,
      timestamp: 100,
      hapticActuators: [],
      vibrationActuator: null as unknown as GamepadHapticActuator,
    };
  };

  // Frame 1: push forward (axis[1] = -1), look right (axis[2] = 0.8), press A(0), Start(9), RT(7)
  const frame1 = pollXboxGamepad(edge, 1000, [makePad([0, -1, 0.8, 0], [0, 7, 9])]);
  assert.equal(frame1.connected, true);
  assert.ok(frame1.moveY > 0.99);
  assert.ok(frame1.lookX > 0.7);
  assert.equal(frame1.justPressedA, true);
  assert.equal(frame1.justPressedStart, true);
  assert.equal(frame1.justFired, true);
  assert.equal(frame1.fireHeld, true);

  // Frame 2: holding RT & A should clear rising edges while keeping fireHeld true
  const frame2 = pollXboxGamepad(edge, 1016, [makePad([0, -1, 0.8, 0], [0, 7])]);
  assert.equal(frame2.justPressedA, false);
  assert.equal(frame2.justFired, false);
  assert.equal(frame2.fireHeld, true);
  assert.equal(frame2.justPressedB, false);

  // Restricted iframe permissions-policy guard: SecurityError on navigator.getGamepads must never throw
  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        getGamepads() {
          throw new DOMException('Access to the feature "gamepad" is disallowed by permissions policy.', 'SecurityError');
        },
      },
    });
    const blocked = pollXboxGamepad(edge, 1032);
    assert.equal(blocked.connected, false);
    assert.equal(blocked.justPressedA, false);
  } finally {
    if (origDescriptor) Object.defineProperty(globalThis, 'navigator', origDescriptor);
  }
});

test('routeHostClientMessage runs authoritative Host-as-Server room, party, seat, and race flow', () => {
  const reg = new RoomRegistry();
  const inbox: Record<string, ServerMessage[]> = { p1: [], p2: [] };
  const sendToPlayer = (targetId: string, payload: ServerMessage) => {
    if (!inbox[targetId]) inbox[targetId] = [];
    inbox[targetId].push(payload);
  };
  const broadcastToRoom = (roomCode: string, payload: ServerMessage, excludeId?: string) => {
    for (const p of reg.getRoomPlayers(roomCode)) {
      if (p.id !== excludeId) sendToPlayer(p.id, payload);
    }
  };

  routeHostClientMessage(
    reg,
    'p1',
    {
      type: 'room:join',
      roomCode: 'HOST01',
      player: { name: 'HostLuke', classId: 'bounty_hunter', zone: 'mos_espa', x: 0, y: 0, z: 0, yaw: 0, hp: 120, maxHp: 120 },
    },
    sendToPlayer,
    broadcastToRoom,
    1000
  );
  routeHostClientMessage(
    reg,
    'p2',
    {
      type: 'room:join',
      roomCode: 'HOST01',
      player: { name: 'GuestHan', classId: 'smuggler', zone: 'mos_espa', x: 2, y: 0, z: 2, yaw: 0, hp: 95, maxHp: 95 },
    },
    sendToPlayer,
    broadcastToRoom,
    1010
  );

  assert.ok(inbox.p1.some((m) => m.type === 'room:init' && m.roomCode === 'HOST01'));
  assert.ok(inbox.p1.some((m) => m.type === 'player:joined' && m.player.id === 'p2'));
  assert.ok(inbox.p2.some((m) => m.type === 'room:init' && m.players.length === 2));

  // Movement + shot relay
  routeHostClientMessage(
    reg,
    'p2',
    { type: 'player:update', state: { x: 14, z: -8, moving: true } },
    sendToPlayer,
    broadcastToRoom,
    1020
  );
  assert.ok(inbox.p1.some((m) => m.type === 'player:updated' && m.player.x === 14 && m.player.moving === true));

  routeHostClientMessage(
    reg,
    'p2',
    { type: 'player:shot', zone: 'mos_espa', origin: [14, 1.2, -8], dir: [0, 0, 1], colorHex: 0xff4422 },
    sendToPlayer,
    broadcastToRoom,
    1030
  );
  assert.ok(inbox.p1.some((m) => m.type === 'player:shot' && m.shot.playerId === 'p2'));

  // Shared dual-seat claim
  routeHostClientMessage(reg, 'p1', { type: 'seat:claim', seatId: 'seat_vip_box' }, sendToPlayer, broadcastToRoom, 1040);
  routeHostClientMessage(reg, 'p2', { type: 'seat:claim', seatId: 'seat_vip_box' }, sendToPlayer, broadcastToRoom, 1050);
  assert.ok(inbox.p1.some((m) => m.type === 'seat:result' && m.ok && m.seatSlot === 0));
  assert.ok(inbox.p2.some((m) => m.type === 'seat:result' && m.ok && m.seatSlot === 1));

  // Party invite + mission credit sharing
  routeHostClientMessage(reg, 'p1', { type: 'party:invite', targetId: 'p2' }, sendToPlayer, broadcastToRoom, 1060);
  assert.ok(inbox.p2.some((m) => m.type === 'party:invited' && m.fromId === 'p1'));
  routeHostClientMessage(reg, 'p2', { type: 'party:respond', fromId: 'p1', accept: true }, sendToPlayer, broadcastToRoom, 1070);
  assert.ok(inbox.p1.some((m) => m.type === 'party:updated' && m.memberIds.length === 2));
  routeHostClientMessage(
    reg,
    'p1',
    { type: 'party:missionProgress', questKey: 'droid', stage: 2, rewardCredits: 150 },
    sendToPlayer,
    broadcastToRoom,
    1080
  );
  assert.ok(
    inbox.p2.some(
      (m) => m.type === 'party:missionCredit' && m.questKey === 'droid' && m.stage === 2 && m.rewardCredits === 150
    )
  );

  // Authoritative host podrace wager + start
  routeHostClientMessage(
    reg,
    'p1',
    { type: 'race:bet', racerId: 'twin_sun', amount: 40 },
    sendToPlayer,
    broadcastToRoom,
    1090
  );
  assert.ok(inbox.p1.some((m) => m.type === 'race:betResult' && m.ok && m.bet?.amount === 40));
  routeHostClientMessage(reg, 'p1', { type: 'race:cancelBet' }, sendToPlayer, broadcastToRoom, 1095);
  assert.ok(inbox.p1.some((m) => m.type === 'race:cancelResult' && m.ok && m.refundAmount === 40));
  routeHostClientMessage(
    reg,
    'p1',
    { type: 'race:bet', racerId: 'dune_viper', amount: 55 },
    sendToPlayer,
    broadcastToRoom,
    1098
  );
  assert.ok(inbox.p1.some((m) => m.type === 'race:betResult' && m.ok && m.bet?.amount === 55));
  routeHostClientMessage(reg, 'p1', { type: 'race:start' }, sendToPlayer, broadcastToRoom, 1100);
  assert.ok(inbox.p2.some((m) => m.type === 'race:sync' && m.snapshot.status === 'LIVE'));
  routeHostClientMessage(reg, 'p1', { type: 'race:cancelBet' }, sendToPlayer, broadcastToRoom, 1110);
  assert.ok(inbox.p1.some((m) => m.type === 'race:cancelResult' && !m.ok));
});

test('chat channels, sanitization, rate limits, recent history, and emotes route properly', () => {
  const reg = new RoomRegistry();
  const inbox: Record<string, ServerMessage[]> = { p1: [], p2: [], p3: [], p4: [] };
  const sendToPlayer = (targetId: string, payload: ServerMessage) => {
    if (!inbox[targetId]) inbox[targetId] = [];
    inbox[targetId].push(payload);
  };
  const broadcastToRoom = (roomCode: string, payload: ServerMessage, excludeId?: string) => {
    for (const p of reg.getRoomPlayers(roomCode)) {
      if (p.id !== excludeId) sendToPlayer(p.id, payload);
    }
  };

  routeHostClientMessage(
    reg,
    'p1',
    { type: 'room:join', roomCode: 'CANT01', player: { name: 'Han', classId: 'smuggler', zone: 'cantina', x: 0, y: 0, z: 0, yaw: 0, hp: 95, maxHp: 95 } },
    sendToPlayer,
    broadcastToRoom,
    1000
  );
  routeHostClientMessage(
    reg,
    'p2',
    { type: 'room:join', roomCode: 'CANT01', player: { name: 'Luke', classId: 'bounty_hunter', zone: 'cantina', x: 2, y: 0, z: 0, yaw: 0, hp: 120, maxHp: 120 } },
    sendToPlayer,
    broadcastToRoom,
    1010
  );
  routeHostClientMessage(
    reg,
    'p3',
    { type: 'room:join', roomCode: 'CANT01', player: { name: 'Leia', classId: 'shadow_scout', zone: 'spaceport', x: 0, y: 0, z: 0, yaw: 0, hp: 100, maxHp: 100 } },
    sendToPlayer,
    broadcastToRoom,
    1020
  );

  // Room chat reaches all players in room, sanitized
  routeHostClientMessage(reg, 'p1', { type: 'chat:send', channel: 'room', text: '  Meet\u0007 at   the bar!  ' }, sendToPlayer, broadcastToRoom, 2000);
  assert.ok(inbox.p3.some((m) => m.type === 'chat:message' && m.message.channel === 'room' && m.message.text === 'Meet at the bar!'));

  // Rate limit blocks immediate follow-up (<300ms)
  routeHostClientMessage(reg, 'p1', { type: 'chat:send', channel: 'room', text: 'Spam' }, sendToPlayer, broadcastToRoom, 2100);
  assert.ok(inbox.p1.some((m) => m.type === 'chat:error'));

  // Zone chat from cantina reaches p1 & p2, NOT p3 in spaceport
  routeHostClientMessage(reg, 'p1', { type: 'chat:send', channel: 'zone', text: 'Drinks on me' }, sendToPlayer, broadcastToRoom, 2500);
  assert.ok(inbox.p2.some((m) => m.type === 'chat:message' && m.message.channel === 'zone' && m.message.text === 'Drinks on me'));
  assert.equal(inbox.p3.some((m) => m.type === 'chat:message' && m.message.channel === 'zone'), false);

  // Party chat requires a party, then filters to party members only
  routeHostClientMessage(reg, 'p1', { type: 'chat:send', channel: 'party', text: 'Secret' }, sendToPlayer, broadcastToRoom, 3000);
  assert.ok(inbox.p1.some((m) => m.type === 'chat:error' && /party/i.test(m.message)));

  routeHostClientMessage(reg, 'p1', { type: 'party:invite', targetId: 'p2' }, sendToPlayer, broadcastToRoom, 3100);
  routeHostClientMessage(reg, 'p2', { type: 'party:respond', fromId: 'p1', accept: true }, sendToPlayer, broadcastToRoom, 3200);
  routeHostClientMessage(reg, 'p1', { type: 'chat:send', channel: 'party', text: 'Squad move out' }, sendToPlayer, broadcastToRoom, 3500);
  assert.ok(inbox.p2.some((m) => m.type === 'chat:message' && m.message.channel === 'party' && m.message.text === 'Squad move out'));
  assert.equal(inbox.p3.some((m) => m.type === 'chat:message' && m.message.channel === 'party'), false);

  // New joiner receives recent non-party chat history filtered to room + their zone
  routeHostClientMessage(
    reg,
    'p4',
    { type: 'room:join', roomCode: 'CANT01', player: { name: 'Lando', classId: 'smuggler', zone: 'cantina', x: 1, y: 0, z: 1, yaw: 0, hp: 95, maxHp: 95 } },
    sendToPlayer,
    broadcastToRoom,
    3600
  );
  const initP4 = inbox.p4.find((m) => m.type === 'room:init');
  assert.ok(initP4 && initP4.type === 'room:init');
  assert.equal(initP4.recentChat?.length, 2);
  assert.equal(initP4.recentChat?.some((m) => m.channel === 'party'), false);

  // Emote broadcasts and records activeEmote on player state
  routeHostClientMessage(reg, 'p2', { type: 'player:emote', emoteId: 'toast' }, sendToPlayer, broadcastToRoom, 4000);
  assert.ok(inbox.p1.some((m) => m.type === 'player:emoted' && m.event.playerId === 'p2' && m.event.emoteId === 'toast'));
  const p2State = reg.getRoomPlayers('CANT01').find((p) => p.id === 'p2');
  assert.equal(p2State?.activeEmote, 'toast');
});

test('locked trade escrow prevents bait-and-switch, enforces tradeable limits, commits atomically, and cleans up on leave', () => {
  assert.equal(getMaxTradeableQty('dl18_blaster', 1), 0);
  assert.equal(getMaxTradeableQty('dl18_blaster', 2), 1);
  assert.equal(getMaxTradeableQty('bounty_puck', 1), 0);
  assert.equal(getMaxTradeableQty('bacta_vial', 3), 3);

  const reg = new RoomRegistry();
  const inbox: Record<string, ServerMessage[]> = { a: [], b: [] };
  const sendToPlayer = (targetId: string, payload: ServerMessage) => {
    if (!inbox[targetId]) inbox[targetId] = [];
    inbox[targetId].push(payload);
  };
  const broadcastToRoom = (roomCode: string, payload: ServerMessage, excludeId?: string) => {
    for (const p of reg.getRoomPlayers(roomCode)) {
      if (p.id !== excludeId) sendToPlayer(p.id, payload);
    }
  };

  routeHostClientMessage(
    reg,
    'a',
    { type: 'room:join', roomCode: 'TRD001', player: { name: 'Din', classId: 'bounty_hunter', zone: 'cantina', x: 0, y: 0, z: 0, yaw: 0, hp: 120, maxHp: 120 } },
    sendToPlayer,
    broadcastToRoom,
    1000
  );
  routeHostClientMessage(
    reg,
    'b',
    { type: 'room:join', roomCode: 'TRD001', player: { name: 'Peli', classId: 'smuggler', zone: 'cantina', x: 1, y: 0, z: 0, yaw: 0, hp: 95, maxHp: 95 } },
    sendToPlayer,
    broadcastToRoom,
    1010
  );

  // Request trade with holdings snapshot
  routeHostClientMessage(
    reg,
    'a',
    {
      type: 'trade:request',
      targetId: 'b',
      credits: 200,
      items: [
        { id: 'bacta_vial', qty: 3 },
        { id: 'bounty_puck', qty: 1 }, // non-tradeable, must be stripped
        { id: 'dl18_blaster', qty: 1 }, // keepMinQty=1, max tradeable=0
      ],
    },
    sendToPlayer,
    broadcastToRoom,
    1100
  );
  const invited = inbox.b.find((m) => m.type === 'trade:invited');
  assert.ok(invited && invited.type === 'trade:invited');
  const tradeId = invited.tradeId;

  routeHostClientMessage(
    reg,
    'b',
    {
      type: 'trade:respond',
      tradeId,
      accept: true,
      credits: 50,
      items: [{ id: 'beskar_charm', qty: 1 }],
    },
    sendToPlayer,
    broadcastToRoom,
    1200
  );
  assert.ok(inbox.a.some((m) => m.type === 'trade:sync' && m.session.status === 'active'));

  // Offer update clamps to holdings and strips non-tradeable items
  routeHostClientMessage(
    reg,
    'a',
    {
      type: 'trade:updateOffer',
      tradeId,
      credits: 500, // clamped to 200
      items: [
        { id: 'bacta_vial', qty: 2 },
        { id: 'bounty_puck', qty: 1 },
      ],
    },
    sendToPlayer,
    broadcastToRoom,
    1300
  );
  routeHostClientMessage(
    reg,
    'b',
    {
      type: 'trade:updateOffer',
      tradeId,
      credits: 0,
      items: [{ id: 'beskar_charm', qty: 1 }],
    },
    sendToPlayer,
    broadcastToRoom,
    1310
  );

  // Lock both sides
  routeHostClientMessage(reg, 'a', { type: 'trade:setLocked', tradeId, locked: true }, sendToPlayer, broadcastToRoom, 1400);
  routeHostClientMessage(reg, 'b', { type: 'trade:setLocked', tradeId, locked: true }, sendToPlayer, broadcastToRoom, 1410);

  // Player A confirms first
  routeHostClientMessage(reg, 'a', { type: 'trade:confirm', tradeId }, sendToPlayer, broadcastToRoom, 1420);
  const afterAConfirm = inbox.b[inbox.b.length - 1];
  assert.ok(afterAConfirm.type === 'trade:sync' && afterAConfirm.session.a.confirmed && afterAConfirm.session.b.locked);

  // Anti-bait-and-switch: editing an offer unlocks AND unconfirms BOTH sides
  routeHostClientMessage(
    reg,
    'b',
    { type: 'trade:updateOffer', tradeId, credits: 0, items: [] },
    sendToPlayer,
    broadcastToRoom,
    1430
  );
  const afterEdit = inbox.a[inbox.a.length - 1];
  assert.ok(
    afterEdit.type === 'trade:sync' &&
      !afterEdit.session.a.locked &&
      !afterEdit.session.a.confirmed &&
      !afterEdit.session.b.locked &&
      !afterEdit.session.b.confirmed
  );

  // Confirm must fail while unlocked
  routeHostClientMessage(reg, 'a', { type: 'trade:confirm', tradeId }, sendToPlayer, broadcastToRoom, 1440);
  assert.ok(inbox.a.some((m) => m.type === 'trade:error' && /lock/i.test(m.message)));

  // Re-offer, dual lock, and dual confirm -> atomic commit with shared txId
  routeHostClientMessage(
    reg,
    'b',
    { type: 'trade:updateOffer', tradeId, credits: 0, items: [{ id: 'beskar_charm', qty: 1 }] },
    sendToPlayer,
    broadcastToRoom,
    1450
  );
  routeHostClientMessage(reg, 'a', { type: 'trade:setLocked', tradeId, locked: true }, sendToPlayer, broadcastToRoom, 1460);
  routeHostClientMessage(reg, 'b', { type: 'trade:setLocked', tradeId, locked: true }, sendToPlayer, broadcastToRoom, 1470);
  routeHostClientMessage(reg, 'a', { type: 'trade:confirm', tradeId }, sendToPlayer, broadcastToRoom, 1480);
  routeHostClientMessage(reg, 'b', { type: 'trade:confirm', tradeId }, sendToPlayer, broadcastToRoom, 1490);

  const commitA = inbox.a.find((m) => m.type === 'trade:committed');
  const commitB = inbox.b.find((m) => m.type === 'trade:committed');
  assert.ok(commitA && commitA.type === 'trade:committed');
  assert.ok(commitB && commitB.type === 'trade:committed');
  assert.equal(commitA.payload.txId, commitB.payload.txId);
  assert.equal(commitA.payload.sentCredits, 200);
  assert.deepEqual(commitA.payload.sentItems, [{ id: 'bacta_vial', qty: 2 }]);
  assert.deepEqual(commitA.payload.receivedItems, [{ id: 'beskar_charm', qty: 1 }]);
  assert.equal(commitB.payload.receivedCredits, 200);
  assert.deepEqual(commitB.payload.receivedItems, [{ id: 'bacta_vial', qty: 2 }]);
  assert.deepEqual(commitB.payload.sentItems, [{ id: 'beskar_charm', qty: 1 }]);

  // Disconnect / room:leave cancels an active trade and notifies partner
  routeHostClientMessage(
    reg,
    'a',
    { type: 'trade:request', targetId: 'b', credits: 10, items: [] },
    sendToPlayer,
    broadcastToRoom,
    2000
  );
  const inv2 = [...inbox.b].reverse().find((m) => m.type === 'trade:invited');
  assert.ok(inv2 && inv2.type === 'trade:invited');
  routeHostClientMessage(
    reg,
    'b',
    { type: 'trade:respond', tradeId: inv2.tradeId, accept: true, credits: 10, items: [] },
    sendToPlayer,
    broadcastToRoom,
    2010
  );
  routeHostClientMessage(reg, 'a', { type: 'room:leave' }, sendToPlayer, broadcastToRoom, 2020);
  assert.ok(inbox.b.some((m) => m.type === 'trade:closed' && m.tradeId === inv2.tradeId));
});

test('CombatSimulation tracks threat/aggro, Krayt Phase 2 enrage, Seismic Slam telegraphs, loot drops, and boss respawn', () => {
  const sim = new CombatSimulation();
  const p1 = { id: 'p1', name: 'Din', zone: 'jundland', x: -0.6, y: 0, z: -26, hp: 120 };
  const p2 = { id: 'p2', name: 'Fennec', zone: 'jundland', x: 2.0, y: 0, z: -26, hp: 100 };
  const players = [p1, p2];

  // Damage clamps to [1..68] and flags crit >= 34
  const clamped = sim.hitEnemy(p1, 'krayt_apex_boss', 999, undefined, players, 1000);
  assert.equal(clamped.ok, true);
  if (!clamped.ok) return;
  assert.equal(clamped.damageEvent.amount, 68);
  assert.equal(clamped.damageEvent.isCrit, true);
  assert.equal(clamped.damageEvent.aggroTargetId, 'p1');

  // Higher cumulative threat from p2 swaps boss aggro to p2
  sim.hitEnemy(p2, 'krayt_apex_boss', 50, undefined, players, 1200);
  const swapHit = sim.hitEnemy(p2, 'krayt_apex_boss', 50, undefined, players, 1400);
  assert.equal(swapHit.ok, true);
  if (swapHit.ok) {
    assert.equal(swapHit.damageEvent.aggroTargetId, 'p2');
  }

  // Step until Krayt Seismic Slam telegraph starts, progresses, and emits AoE burst
  let sawTelegraph = false;
  let burstCount = 0;
  const totalSteps = Math.ceil((KRAYT_TELEGRAPH_COOLDOWN_SEC + KRAYT_TELEGRAPH_DURATION_SEC + 1) / 0.1);
  for (let i = 0; i < totalSteps; i++) {
    const step = sim.step(0.1, players, 2000 + i * 100);
    if (step.snapshot.raidBossStatus.telegraphActive) sawTelegraph = true;
    burstCount += step.aoeBursts.length;
  }
  assert.equal(sawTelegraph, true);
  assert.ok(burstCount >= 1);

  // Drive boss below 50% HP -> Phase 2 Enraged, then kill for participant loot cache (krayt_pearl)
  let t = 20_000;
  let killedBoss = false;
  let lootId = '';
  for (let i = 0; i < 15; i++) {
    t += 150;
    const hit = sim.hitEnemy(i % 2 === 0 ? p1 : p2, 'krayt_apex_boss', 60, undefined, players, t);
    if (hit.ok && hit.defeatedEvent) {
      killedBoss = true;
      assert.equal(hit.defeatedEvent.lootDrop?.itemId, 'krayt_pearl');
      assert.ok(hit.defeatedEvent.participantIds.includes('p1'));
      assert.ok(hit.defeatedEvent.participantIds.includes('p2'));
      lootId = hit.defeatedEvent.lootDrop?.id ?? '';
      break;
    }
    const snap = sim.getSnapshot(t);
    if (snap.raidBossStatus.alive && snap.raidBossStatus.hp <= 360) {
      assert.equal(snap.raidBossStatus.phase, 2);
    }
  }
  assert.equal(killedBoss, true);
  assert.ok(lootId.length > 0);

  // Move players onto boss drop at (-0.6, -33.8) so both participants can claim once
  p1.z = -33.5;
  p2.z = -33.5;
  const c1 = sim.claimLootDrop(p1, lootId, t + 100);
  assert.equal(c1.ok, true);
  if (c1.ok) {
    assert.equal(c1.event.itemId, 'krayt_pearl');
    assert.equal(c1.fullyClaimed, false);
  }
  const dup = sim.claimLootDrop(p1, lootId, t + 150);
  assert.equal(dup.ok, false);
  const c2 = sim.claimLootDrop(p2, lootId, t + 200);
  assert.equal(c2.ok, true);
  if (c2.ok) assert.equal(c2.fullyClaimed, true);

  // Captain Skar kill sets bountyStageCredited = true
  const spPlayer = { id: 'p1', name: 'Din', zone: 'spaceport', x: 0, y: 0, z: -50, hp: 120 };
  let skarKilled = false;
  for (let i = 0; i < 4; i++) {
    t += 150;
    const hit = sim.hitEnemy(spPlayer, 'captain_skar', 55, undefined, [spPlayer], t);
    if (hit.ok && hit.defeatedEvent) {
      skarKilled = true;
      assert.equal(hit.defeatedEvent.bountyStageCredited, true);
    }
  }
  assert.equal(skarKilled, true);

  // Stepping 90s respawns the Krayt Raid Boss
  let bossRespawned = false;
  for (let i = 0; i < 460; i++) {
    const s = sim.step(0.2, [], t + 1000 + i * 200);
    if (s.respawnedBoss) {
      bossRespawned = true;
      break;
    }
  }
  assert.equal(bossRespawned, true);
  assert.equal(sim.getSnapshot(t + 100_000).raidBossStatus.alive, true);
});

test('routeHostClientMessage handles shared crates, loot claims, and teammate revival', () => {
  const reg = new RoomRegistry();
  const inbox: Record<string, ServerMessage[]> = { p1: [], p2: [] };
  const sendToPlayer = (targetId: string, payload: ServerMessage) => {
    if (!inbox[targetId]) inbox[targetId] = [];
    inbox[targetId].push(payload);
  };
  const broadcastToRoom = (roomCode: string, payload: ServerMessage, excludeId?: string) => {
    for (const p of reg.getRoomPlayers(roomCode)) {
      if (p.id !== excludeId) sendToPlayer(p.id, payload);
    }
  };

  routeHostClientMessage(
    reg,
    'p1',
    {
      type: 'room:join',
      roomCode: 'RAID01',
      player: { name: 'Din', classId: 'bounty_hunter', zone: 'spaceport', x: 18, y: 0, z: -15, yaw: 0, hp: 120, maxHp: 120 },
    },
    sendToPlayer,
    broadcastToRoom,
    1000
  );
  routeHostClientMessage(
    reg,
    'p2',
    {
      type: 'room:join',
      roomCode: 'RAID01',
      player: { name: 'BoKatan', classId: 'heavy_trooper', zone: 'spaceport', x: 19, y: 0, z: -15, yaw: 0, hp: 145, maxHp: 145 },
    },
    sendToPlayer,
    broadcastToRoom,
    1010
  );

  // Crate damage -> broken event + respawn after 60s
  routeHostClientMessage(reg, 'p1', { type: 'combat:hitCrate', crateId: 'crate_1', damage: 25 }, sendToPlayer, broadcastToRoom, 1100);
  assert.ok(inbox.p2.some((m) => m.type === 'combat:crateBroken' && m.event.crateId === 'crate_1' && m.event.credits === 30));
  for (let i = 0; i < 310; i++) {
    reg.stepRooms(0.2, 1200 + i * 200);
  }
  const crateSnap = reg.getRoomPlayers('RAID01');
  assert.equal(crateSnap.length, 2);
  const checkBreakAgain = reg.combatHitCrate('p1', 'crate_1', 25, 80_000);
  assert.equal(checkBreakAgain.ok, true);

  // Downed player revival restores 50% HP and clears downed flag
  routeHostClientMessage(reg, 'p2', { type: 'player:update', state: { hp: 0, downed: true, x: 20, z: -15 } }, sendToPlayer, broadcastToRoom, 81_000);
  routeHostClientMessage(reg, 'p1', { type: 'combat:revive', targetId: 'p2' }, sendToPlayer, broadcastToRoom, 81_100);
  assert.ok(inbox.p2.some((m) => m.type === 'combat:revived' && m.event.targetId === 'p2' && m.event.hp === 73));
  const p2After = reg.getRoomPlayers('RAID01').find((p) => p.id === 'p2');
  assert.equal(p2After?.downed, false);
  assert.equal(p2After?.hp, 73);

  // Out-of-range revive fails with combat:error
  routeHostClientMessage(reg, 'p2', { type: 'player:update', state: { hp: 0, downed: true, x: 45, z: -15 } }, sendToPlayer, broadcastToRoom, 82_000);
  routeHostClientMessage(reg, 'p1', { type: 'combat:revive', targetId: 'p2' }, sendToPlayer, broadcastToRoom, 82_100);
  assert.ok(inbox.p1.some((m) => m.type === 'combat:error' && /closer/i.test(m.message)));
});
