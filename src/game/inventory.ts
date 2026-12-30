import type { CitySpotItem } from './citySpots';

export type ItemCategory = 'food' | 'drink' | 'supply';

export interface ItemDef {
  id: string;
  name: string;
  shortName: string;
  category: ItemCategory;
  desc: string;
  accent: string;
  maxStack: number;
  hungerRestore: number;
  thirstRestore: number;
  boostRestore: number; // 0..1
  ammoRestore: boolean;
  sprintBuffSec: number;
  fullRestore?: boolean;
  price: number;
}

export interface InventorySlot {
  itemId: string;
  qty: number;
  chilled?: boolean;
}

export const BAG_COLS = 5;
export const BAG_ROWS = 4;
export const BAG_SIZE = BAG_COLS * BAG_ROWS; // 20

export const FRIDGE_COLS = 4;
export const FRIDGE_ROWS = 4;
export const FRIDGE_SIZE = FRIDGE_COLS * FRIDGE_ROWS; // 16

export const ITEM_CATALOG: Record<string, ItemDef> = {
  cyber_water: {
    id: 'cyber_water',
    name: 'Glacier Cyber Water',
    shortName: 'Water',
    category: 'drink',
    desc: 'Crisp purified mineral water. Best served chilled from the fridge.',
    accent: '#38bdf8',
    maxStack: 10,
    hungerRestore: 0,
    thirstRestore: 38,
    boostRestore: 0.1,
    ammoRestore: false,
    sprintBuffSec: 0,
    price: 15,
  },
  turbo_drink: {
    id: 'turbo_drink',
    name: 'Volt Fizz Energy',
    shortName: 'Volt Fizz',
    category: 'drink',
    desc: 'Chilled electrolyte surge for thirst & instant thruster reserve.',
    accent: '#22d3ee',
    maxStack: 8,
    hungerRestore: 4,
    thirstRestore: 32,
    boostRestore: 1.0,
    ammoRestore: false,
    sprintBuffSec: 30,
    price: 45,
  },
  neon_espresso: {
    id: 'neon_espresso',
    name: 'Double Neon Espresso',
    shortName: 'Espresso',
    category: 'drink',
    desc: 'High-voltage roast for hydration focus and long sprint stamina.',
    accent: '#fb923c',
    maxStack: 6,
    hungerRestore: 2,
    thirstRestore: 24,
    boostRestore: 0.35,
    ammoRestore: false,
    sprintBuffSec: 90,
    price: 30,
  },
  matcha_tonic: {
    id: 'matcha_tonic',
    name: 'Skyline Matcha Tonic',
    shortName: 'Matcha',
    category: 'drink',
    desc: 'Smooth green tea tonic with overdrive capacitor pulse.',
    accent: '#34d399',
    maxStack: 6,
    hungerRestore: 8,
    thirstRestore: 42,
    boostRestore: 1.0,
    ammoRestore: false,
    sprintBuffSec: 120,
    price: 75,
  },
  synth_bento: {
    id: 'synth_bento',
    name: 'Neon Bento Box',
    shortName: 'Bento',
    category: 'food',
    desc: 'Balanced city meal restoring hunger and sharpening sprint pace.',
    accent: '#4ade80',
    maxStack: 6,
    hungerRestore: 48,
    thirstRestore: 8,
    boostRestore: 0.3,
    ammoRestore: false,
    sprintBuffSec: 90,
    price: 35,
  },
  cyber_ramen: {
    id: 'cyber_ramen',
    name: 'Kinetic Miso Ramen',
    shortName: 'Ramen',
    category: 'food',
    desc: 'Steaming broth bowl that fills hunger, thirst, and full boost.',
    accent: '#f59e0b',
    maxStack: 5,
    hungerRestore: 56,
    thirstRestore: 26,
    boostRestore: 1.0,
    ammoRestore: false,
    sprintBuffSec: 45,
    price: 55,
  },
  sky_snack: {
    id: 'sky_snack',
    name: 'Pilot Trail Pack',
    shortName: 'Trail Pack',
    category: 'food',
    desc: 'Compact protein snack with light boost recharge.',
    accent: '#a3e635',
    maxStack: 10,
    hungerRestore: 28,
    thirstRestore: 4,
    boostRestore: 0.45,
    ammoRestore: false,
    sprintBuffSec: 45,
    price: 25,
  },
  ammo_crate: {
    id: 'ammo_crate',
    name: 'Pulse Cell Pack',
    shortName: 'Ammo Cell',
    category: 'supply',
    desc: 'Fresh micro-capacitors compatible with all blasters.',
    accent: '#60a5fa',
    maxStack: 6,
    hungerRestore: 0,
    thirstRestore: 0,
    boostRestore: 0,
    ammoRestore: true,
    sprintBuffSec: 0,
    price: 60,
  },
  bio_recharge: {
    id: 'bio_recharge',
    name: 'Bio & Rig Medkit',
    shortName: 'Medkit',
    category: 'supply',
    desc: 'Full bio restore: fills hunger, thirst, boost, ammo & cooldowns.',
    accent: '#38bdf8',
    maxStack: 4,
    hungerRestore: 100,
    thirstRestore: 100,
    boostRestore: 1.0,
    ammoRestore: true,
    sprintBuffSec: 120,
    fullRestore: true,
    price: 90,
  },
  stim_shot: {
    id: 'stim_shot',
    name: 'Quick-Pulse Stim',
    shortName: 'Stim',
    category: 'supply',
    desc: 'Instant energy burst & extended sprint boost.',
    accent: '#f472b6',
    maxStack: 6,
    hungerRestore: 10,
    thirstRestore: 10,
    boostRestore: 0.5,
    ammoRestore: false,
    sprintBuffSec: 110,
    price: 40,
  },
  cell_service: {
    id: 'cell_service',
    name: 'Power Cell Pack',
    shortName: 'Cell Pack',
    category: 'supply',
    desc: 'Recharges sidearm ammo and thruster pack.',
    accent: '#818cf8',
    maxStack: 6,
    hungerRestore: 0,
    thirstRestore: 0,
    boostRestore: 0.4,
    ammoRestore: true,
    sprintBuffSec: 0,
    price: 50,
  },
};

export function getItemDef(itemId: string): ItemDef | null {
  return ITEM_CATALOG[itemId] ?? null;
}

export function spotItemToItemId(item: CitySpotItem): string {
  return ITEM_CATALOG[item.id] ? item.id : 'sky_snack';
}

export function createEmptyGrid(size: number): (InventorySlot | null)[] {
  return Array.from({ length: size }, () => null);
}

export function createDefaultBag(): (InventorySlot | null)[] {
  const slots = createEmptyGrid(BAG_SIZE);
  slots[0] = { itemId: 'turbo_drink', qty: 2 };
  slots[1] = { itemId: 'synth_bento', qty: 1 };
  slots[2] = { itemId: 'cyber_water', qty: 2 };
  return slots;
}

export function createDefaultFridge(): (InventorySlot | null)[] {
  const slots = createEmptyGrid(FRIDGE_SIZE);
  slots[0] = { itemId: 'cyber_water', qty: 4, chilled: true };
  slots[1] = { itemId: 'turbo_drink', qty: 2, chilled: true };
  slots[4] = { itemId: 'synth_bento', qty: 2, chilled: true };
  slots[5] = { itemId: 'cyber_ramen', qty: 2, chilled: true };
  slots[8] = { itemId: 'sky_snack', qty: 3, chilled: true };
  slots[9] = { itemId: 'matcha_tonic', qty: 1, chilled: true };
  return slots;
}

export function normalizeGrid(
  raw: unknown,
  size: number,
  markChilled = false
): (InventorySlot | null)[] {
  const out = createEmptyGrid(size);
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < Math.min(size, raw.length); i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const id = (entry as InventorySlot).itemId;
    const qty = Math.floor((entry as InventorySlot).qty);
    const def = getItemDef(id);
    if (!def || !Number.isFinite(qty) || qty <= 0) continue;
    out[i] = {
      itemId: def.id,
      qty: Math.min(def.maxStack, qty),
      chilled: markChilled ? true : Boolean((entry as InventorySlot).chilled),
    };
  }
  return out;
}

/**
 * Adds qty of itemId into grid, stacking first then filling empty slots.
 * Returns leftover quantity that could not fit.
 */
export function addItemToGrid(
  grid: (InventorySlot | null)[],
  itemId: string,
  qty: number,
  chilled = false
): number {
  const def = getItemDef(itemId);
  if (!def || qty <= 0) return qty;
  let remaining = Math.floor(qty);

  // Stack into matching slots first
  for (let i = 0; i < grid.length && remaining > 0; i++) {
    const slot = grid[i];
    if (slot && slot.itemId === def.id && slot.qty < def.maxStack) {
      const add = Math.min(remaining, def.maxStack - slot.qty);
      slot.qty += add;
      if (chilled) slot.chilled = true;
      remaining -= add;
    }
  }
  // Fill empty slots
  for (let i = 0; i < grid.length && remaining > 0; i++) {
    if (!grid[i]) {
      const add = Math.min(remaining, def.maxStack);
      grid[i] = { itemId: def.id, qty: add, chilled: chilled || undefined };
      remaining -= add;
    }
  }
  return remaining;
}

export function countGridItems(grid: (InventorySlot | null)[]): number {
  let count = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]) count += grid[i]!.qty;
  }
  return count;
}

export function isStorableInFridge(itemId: string): boolean {
  const def = getItemDef(itemId);
  return def ? def.category === 'food' || def.category === 'drink' : false;
}
