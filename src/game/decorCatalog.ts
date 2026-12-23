import { HOUSE_ITEMS, HouseItemDef } from './playerHousing';

export type RarityTier = 'common' | 'uncommon' | 'rare';

export interface StoreCatalogItem {
  itemId: string;
  rarity: RarityTier;
  storeId: 'spaceport' | 'jundland' | 'mos_espa';
}

export const STORE_CATALOGS: Record<string, StoreCatalogItem[]> = {
  spaceport: [
    { itemId: 'cantina_booth', rarity: 'uncommon', storeId: 'spaceport' },
    { itemId: 'stool_pair', rarity: 'common', storeId: 'spaceport' },
    { itemId: 'cantina_counter', rarity: 'rare', storeId: 'spaceport' },
    { itemId: 'lounge_table', rarity: 'common', storeId: 'spaceport' },
    { itemId: 'storage_locker', rarity: 'common', storeId: 'spaceport' },
    { itemId: 'bounty_banner', rarity: 'uncommon', storeId: 'spaceport' },
    { itemId: 'jukebox', rarity: 'rare', storeId: 'spaceport' },
  ],
  jundland: [
    { itemId: 'bunk_bed', rarity: 'common', storeId: 'jundland' },
    { itemId: 'rug_tatooine', rarity: 'common', storeId: 'jundland' },
    { itemId: 'lantern_stand', rarity: 'common', storeId: 'jundland' },
    { itemId: 'floor_brazier', rarity: 'uncommon', storeId: 'jundland' },
    { itemId: 'carbonite_slab', rarity: 'rare', storeId: 'jundland' },
    { itemId: 'krayt_skull', rarity: 'rare', storeId: 'jundland' },
    { itemId: 'stash_chest', rarity: 'uncommon', storeId: 'jundland' },
  ],
  mos_espa: [
    { itemId: 'holo_table', rarity: 'rare', storeId: 'mos_espa' },
    { itemId: 'sabacc_table', rarity: 'rare', storeId: 'mos_espa' },
    { itemId: 'trophy_pedestal', rarity: 'uncommon', storeId: 'mos_espa' },
    { itemId: 'potted_flora', rarity: 'common', storeId: 'mos_espa' },
    { itemId: 'aurebesh_sign', rarity: 'uncommon', storeId: 'mos_espa' },
    { itemId: 'moisture_lamp', rarity: 'common', storeId: 'mos_espa' },
    { itemId: 'droid_bay', rarity: 'rare', storeId: 'mos_espa' },
  ],
};

export const ITEM_RARITY_MAP: Record<string, RarityTier> = Object.fromEntries(
  Object.values(STORE_CATALOGS).flat().map((i) => [i.itemId, i.rarity])
);

export function getItemRarity(itemId: string): RarityTier {
  return ITEM_RARITY_MAP[itemId] || 'common';
}

export const RARITY_COLORS: Record<RarityTier, { label: string; text: string; bg: string; border: string; glow: string }> = {
  common: {
    label: 'Common',
    text: 'text-slate-300',
    bg: 'bg-slate-800/80',
    border: 'border-slate-700',
    glow: 'rgba(148, 163, 184, 0.4)',
  },
  uncommon: {
    label: 'Uncommon',
    text: 'text-emerald-400',
    bg: 'bg-emerald-950/80',
    border: 'border-emerald-700/60',
    glow: 'rgba(52, 211, 153, 0.5)',
  },
  rare: {
    label: 'Rare',
    text: 'text-cyan-400',
    bg: 'bg-cyan-950/80',
    border: 'border-cyan-600/60',
    glow: 'rgba(34, 211, 238, 0.6)',
  },
};

export function rollDecorLoot(source: 'boss' | 'chest' | 'bounty' | 'quest'): HouseItemDef | null {
  const allItems = HOUSE_ITEMS;
  const roll = Math.random();
  let candidateRarity: RarityTier = 'common';
  if (source === 'boss' || source === 'bounty') {
    if (roll < 0.35) candidateRarity = 'rare';
    else if (roll < 0.7) candidateRarity = 'uncommon';
    else candidateRarity = 'common';
  } else if (source === 'chest') {
    if (roll < 0.18) candidateRarity = 'rare';
    else if (roll < 0.5) candidateRarity = 'uncommon';
    else candidateRarity = 'common';
  } else {
    if (roll < 0.25) candidateRarity = 'rare';
    else if (roll < 0.6) candidateRarity = 'uncommon';
    else candidateRarity = 'common';
  }

  const matches = allItems.filter((i) => getItemRarity(i.id) === candidateRarity);
  if (matches.length === 0) return allItems[0];
  return matches[Math.floor(Math.random() * matches.length)];
}
