export interface ItemDef {
  id: string;
  name: string;
  category: 'weapon' | 'consumable' | 'quest' | 'gear';
  description: string;
  value: number;
  tradeable?: boolean;
  keepMinQty?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  dl18_blaster: {
    id: 'dl18_blaster',
    name: 'DL-18 Spacer Blaster',
    category: 'weapon',
    description: 'Reliable Outer Rim sidearm. Deals 24 plasma damage per bolt.',
    value: 150,
    tradeable: true,
    keepMinQty: 1,
  },
  bacta_vial: {
    id: 'bacta_vial',
    name: 'Bacta Stim Vial',
    category: 'consumable',
    description: 'Press [1] to inject and restore +45 HP immediately.',
    value: 35,
    tradeable: true,
    keepMinQty: 0,
  },
  bounty_puck: {
    id: 'bounty_puck',
    name: 'Encrypted Bounty Puck',
    category: 'quest',
    description: 'Contract issued by WA-7: Eliminate Raider Captain Skar in the dunes.',
    value: 0,
    tradeable: false,
  },
  krayt_core: {
    id: 'krayt_core',
    name: 'Stolen Hyperdrive Coil',
    category: 'quest',
    description: 'Recovered from Captain Skar. Return this to WA-7 at the Cantina bar.',
    value: 350,
    tradeable: true,
    keepMinQty: 0,
  },
  beskar_charm: {
    id: 'beskar_charm',
    name: 'Reinforced Durasteel Vest',
    category: 'gear',
    description: 'Bolted armor plating awarded by WA-7. Increases Max HP by +25.',
    value: 200,
    tradeable: true,
    keepMinQty: 0,
  },
  mos_espa_pass: {
    id: 'mos_espa_pass',
    name: 'Mos Espa Courier Marker',
    category: 'quest',
    description: 'Dispatch pass issued by Jek. Waives the 15 Cr City Gate Speeder Taxi fare.',
    value: 0,
    tradeable: false,
  },
  droid_shipment: {
    id: 'droid_shipment',
    name: 'Stolen Droid Shipment',
    category: 'quest',
    description: 'Encrypted droid core crates recovered from smugglers in Jundland Wastes. Deliver to Orrik.',
    value: 250,
    tradeable: false,
  },
  krayt_pearl: {
    id: 'krayt_pearl',
    name: 'Krayt Dragon Pearl',
    category: 'gear',
    description: 'Lustrous crystalline core harvested from an Apex Dune Krayt. Prized by black-market smiths.',
    value: 450,
    tradeable: true,
    keepMinQty: 0,
  },
  raider_scrap: {
    id: 'raider_scrap',
    name: 'Salvaged Beskar Alloy',
    category: 'gear',
    description: 'Tempered alloy plates recovered from patrol droids and dune captains.',
    value: 95,
    tradeable: true,
    keepMinQty: 0,
  },
};

export function isItemTradeable(itemId: string): boolean {
  const def = ITEMS[itemId];
  return Boolean(def && def.tradeable !== false);
}

export function getMaxTradeableQty(itemId: string, ownedQty: number): number {
  const def = ITEMS[itemId];
  if (!def || def.tradeable === false) return 0;
  const keepMin = def.keepMinQty ?? 0;
  return Math.max(0, Math.floor(ownedQty) - keepMin);
}
