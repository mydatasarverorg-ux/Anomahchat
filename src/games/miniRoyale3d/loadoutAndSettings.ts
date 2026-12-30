import type { MiniWeaponId } from '../miniRoyale/types';

export type HelmetStyle = 'tactical' | 'hood' | 'cyber' | 'beret';

export interface RoyaleOutfitPreset {
  id: string;
  nameEn: string;
  nameBn: string;
  tagEn: string;
  tagBn: string;
  suitColor: string;
  vestColor: string;
  visorColor: string;
  accentColor: string;
  helmetStyle: HelmetStyle;
}

export const ROYALE_OUTFITS: RoyaleOutfitPreset[] = [
  {
    id: 'commando',
    nameEn: 'Vanguard Olive',
    nameBn: 'আর্মি কমান্ডো',
    tagEn: 'Tactical',
    tagBn: 'ট্যাকটিক্যাল',
    suitColor: '#4b6344',
    vestColor: '#292524',
    visorColor: '#f59e0b',
    accentColor: '#84cc16',
    helmetStyle: 'tactical',
  },
  {
    id: 'shadow',
    nameEn: 'Shadow Ops',
    nameBn: 'শ্যাডো নিনজা',
    tagEn: 'Stealth',
    tagBn: 'স্টেলথ',
    suitColor: '#1e2430',
    vestColor: '#0f172a',
    visorColor: '#f43f5e',
    accentColor: '#e11d48',
    helmetStyle: 'hood',
  },
  {
    id: 'crimson',
    nameEn: 'Crimson Striker',
    nameBn: 'রেড স্ট্রাইকার',
    tagEn: 'Assault',
    tagBn: 'অ্যাসল্ট',
    suitColor: '#991b1b',
    vestColor: '#18181b',
    visorColor: '#fde047',
    accentColor: '#fb7185',
    helmetStyle: 'beret',
  },
  {
    id: 'cyber',
    nameEn: 'Cyber Pulse',
    nameBn: 'সাইবার পালস',
    tagEn: 'Futuristic',
    tagBn: 'সাইবার',
    suitColor: '#172554',
    vestColor: '#0f172a',
    visorColor: '#22d3ee',
    accentColor: '#38bdf8',
    helmetStyle: 'cyber',
  },
  {
    id: 'arctic',
    nameEn: 'Arctic Ghost',
    nameBn: 'আর্কটিক স্নাইপার',
    tagEn: 'Winter',
    tagBn: 'স্নো',
    suitColor: '#cbd5e1',
    vestColor: '#334155',
    visorColor: '#38bdf8',
    accentColor: '#7dd3fc',
    helmetStyle: 'hood',
  },
  {
    id: 'golden',
    nameEn: 'Royale Champion',
    nameBn: 'গোল্ডেন চ্যাম্প',
    tagEn: 'Elite',
    tagBn: 'এলিট',
    suitColor: '#27272a',
    vestColor: '#b45309',
    visorColor: '#fef08a',
    accentColor: '#fbbf24',
    helmetStyle: 'cyber',
  },
];

export interface RoyaleGunSkin {
  id: string;
  nameEn: string;
  nameBn: string;
  color: string;
}

export const ROYALE_GUN_SKINS: RoyaleGunSkin[] = [
  { id: 'steel', nameEn: 'Obsidian Steel', nameBn: 'ডার্ক স্টিল', color: '#94a3b8' },
  { id: 'cobalt', nameEn: 'Cobalt Blue', nameBn: 'কোবাল্ট ব্লু', color: '#38bdf8' },
  { id: 'blaze', nameEn: 'Ember Blaze', nameBn: 'ফায়ার রেড', color: '#f97316' },
  { id: 'emerald', nameEn: 'Venom Green', nameBn: 'ভেনম গ্রিন', color: '#10b981' },
  { id: 'gold', nameEn: 'Royale Gold', nameBn: 'রয়্যাল গোল্ড', color: '#facc15' },
];

export interface RoyaleControlSettings {
  generalSens: number; // 25..200
  scopeSens: number; // 25..200
  fireDragSens: number; // 25..200
  aimAssist: boolean;
  leftFireBtn: boolean;
  autoPickup: boolean;
  invertY: boolean;
  graphics: 'low' | 'high';
}

export const DEFAULT_ROYALE_SETTINGS: RoyaleControlSettings = {
  generalSens: 105,
  scopeSens: 75,
  fireDragSens: 105,
  aimAssist: true,
  leftFireBtn: true,
  autoPickup: true,
  invertY: false,
  graphics: typeof window !== 'undefined' && window.innerWidth < 760 ? 'low' : 'high',
};

const SETTINGS_STORAGE_KEY = 'anomah_royale_controls_v1';
const LOADOUT_STORAGE_KEY = 'anomah_royale_loadout_v1';

export interface RoyalePlayerLoadout {
  outfitId: string;
  gunSkin: string;
  lobbyWeapon: MiniWeaponId;
}

export function resolveOutfitPreset(outfitId: unknown): RoyaleOutfitPreset {
  if (typeof outfitId === 'string') {
    const found = ROYALE_OUTFITS.find((o) => o.id === outfitId);
    if (found) return found;
  }
  return ROYALE_OUTFITS[0];
}

export function resolveGunSkin(skinId: unknown): RoyaleGunSkin {
  if (typeof skinId === 'string') {
    const found = ROYALE_GUN_SKINS.find((g) => g.id === skinId);
    if (found) return found;
  }
  return ROYALE_GUN_SKINS[0];
}

export function loadRoyaleControlSettings(): RoyaleControlSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_ROYALE_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ROYALE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RoyaleControlSettings>;
    return {
      generalSens: clampSens(parsed.generalSens, DEFAULT_ROYALE_SETTINGS.generalSens),
      scopeSens: clampSens(parsed.scopeSens, DEFAULT_ROYALE_SETTINGS.scopeSens),
      fireDragSens: clampSens(parsed.fireDragSens, DEFAULT_ROYALE_SETTINGS.fireDragSens),
      aimAssist: typeof parsed.aimAssist === 'boolean' ? parsed.aimAssist : true,
      leftFireBtn: typeof parsed.leftFireBtn === 'boolean' ? parsed.leftFireBtn : true,
      autoPickup: typeof parsed.autoPickup === 'boolean' ? parsed.autoPickup : true,
      invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : false,
      graphics: parsed.graphics === 'low' || parsed.graphics === 'high' ? parsed.graphics : DEFAULT_ROYALE_SETTINGS.graphics,
    };
  } catch {
    return { ...DEFAULT_ROYALE_SETTINGS };
  }
}

export function saveRoyaleControlSettings(next: RoyaleControlSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    window.localStorage.setItem('anomah_3d_quality', next.graphics);
  } catch {
    // ignore storage errors
  }
}

export function loadPlayerLoadout(): RoyalePlayerLoadout {
  if (typeof window === 'undefined') {
    return { outfitId: 'commando', gunSkin: 'cobalt', lobbyWeapon: 'smg' };
  }
  try {
    const raw = window.localStorage.getItem(LOADOUT_STORAGE_KEY);
    if (!raw) return { outfitId: 'commando', gunSkin: 'cobalt', lobbyWeapon: 'smg' };
    const parsed = JSON.parse(raw) as Partial<RoyalePlayerLoadout>;
    return {
      outfitId: resolveOutfitPreset(parsed.outfitId).id,
      gunSkin: resolveGunSkin(parsed.gunSkin).id,
      lobbyWeapon:
        parsed.lobbyWeapon === 'pistol' ||
        parsed.lobbyWeapon === 'smg' ||
        parsed.lobbyWeapon === 'shotgun' ||
        parsed.lobbyWeapon === 'sniper'
          ? parsed.lobbyWeapon
          : 'smg',
    };
  } catch {
    return { outfitId: 'commando', gunSkin: 'cobalt', lobbyWeapon: 'smg' };
  }
}

export function savePlayerLoadout(next: RoyalePlayerLoadout): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function clampSens(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(25, Math.min(200, Math.round(val)));
}
