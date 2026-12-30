export type CitySpotKind = 'supermarket' | 'bank' | 'cafe' | 'clinic';

export interface CitySpotItem {
  id: string;
  name: string;
  desc: string;
  price: number;
  effectLabel: string;
  effect: 'boost_full' | 'ammo_full' | 'overdrive_boost' | 'sprint_buff' | 'heal_full' | 'combo_bonus';
}

export interface CitySpotInfo {
  id: string;
  kind: CitySpotKind;
  name: string;
  subtitle: string;
  accentCss: string;
  accentHex: number;
  position: { x: number; y: number; z: number };
  interactRadius: number;
  items: CitySpotItem[];
}

export const CITY_SPOT_ITEMS: Record<CitySpotKind, CitySpotItem[]> = {
  supermarket: [
    {
      id: 'cyber_water',
      name: 'Glacier Cyber Water',
      desc: 'Crisp purified water. Store in the fridge for a chilled bonus.',
      price: 15,
      effectLabel: 'Hydrate +38',
      effect: 'combo_bonus',
    },
    {
      id: 'turbo_drink',
      name: 'Volt Fizz Energy',
      desc: 'Chilled electrolyte surge for instant thruster reserve.',
      price: 45,
      effectLabel: '100% Boost',
      effect: 'boost_full',
    },
    {
      id: 'ammo_crate',
      name: 'Pulse Cell Pack',
      desc: 'Fresh micro-capacitors compatible with all blasters.',
      price: 60,
      effectLabel: 'Full Ammo',
      effect: 'ammo_full',
    },
    {
      id: 'synth_bento',
      name: 'Neon Bento Box',
      desc: 'Balanced city fuel that sharpens sprint pace.',
      price: 35,
      effectLabel: 'Sprint Surge',
      effect: 'sprint_buff',
    },
    {
      id: 'sky_snack',
      name: 'Pilot Trail Pack',
      desc: 'Light street snack + minor boost recharge.',
      price: 25,
      effectLabel: 'Boost + Bonus',
      effect: 'combo_bonus',
    },
  ],
  cafe: [
    {
      id: 'neon_espresso',
      name: 'Double Neon Espresso',
      desc: 'High-voltage roast for crisp focus and sprint stamina.',
      price: 30,
      effectLabel: 'Sprint Surge',
      effect: 'sprint_buff',
    },
    {
      id: 'cyber_ramen',
      name: 'Kinetic Miso Ramen',
      desc: 'Steaming broth bowl that tops up energy & boost.',
      price: 55,
      effectLabel: '100% Boost',
      effect: 'boost_full',
    },
    {
      id: 'matcha_tonic',
      name: 'Skyline Matcha Tonic',
      desc: 'Smooth recharge pack with overdrive capacitor pulse.',
      price: 75,
      effectLabel: 'Overcharge',
      effect: 'overdrive_boost',
    },
  ],
  clinic: [
    {
      id: 'bio_recharge',
      name: 'Full Bio & Rig Recharge',
      desc: 'Clears cooldowns, tops up boost, and refills cells.',
      price: 90,
      effectLabel: 'Full Restore',
      effect: 'heal_full',
    },
    {
      id: 'stim_shot',
      name: 'Quick-Pulse Stim',
      desc: 'Instant energy burst & extended sprint boost.',
      price: 40,
      effectLabel: 'Sprint Surge',
      effect: 'sprint_buff',
    },
    {
      id: 'cell_service',
      name: 'Power Cell Calibration',
      desc: 'Recharges sidearm ammo and thruster pack.',
      price: 50,
      effectLabel: 'Full Ammo',
      effect: 'ammo_full',
    },
  ],
  bank: [],
};

export function getCitySpotAccent(kind: CitySpotKind): { hex: number; css: string; label: string } {
  switch (kind) {
    case 'supermarket':
      return { hex: 0x34d399, css: '#34d399', label: 'MARKET' };
    case 'bank':
      return { hex: 0xfbbf24, css: '#fbbf24', label: 'BANK' };
    case 'cafe':
      return { hex: 0xfb923c, css: '#fb923c', label: 'CAFE' };
    case 'clinic':
      return { hex: 0x38bdf8, css: '#38bdf8', label: 'CLINIC' };
  }
}
