export type RoyaleMode = 'blitz' | 'tactics';

export type RoyaleMapId =
  | 'valley'
  | 'dunes'
  | 'harbor'
  | 'snow'
  | 'airfield'
  | 'caldera'
  | 'jungle';

export type RoyaleRouteId = 'random' | 'north' | 'center' | 'east' | 'west';

export type RoyaleBotDifficulty = 'easy' | 'normal' | 'pro';

export interface RoyaleMapTheme {
  id: RoyaleMapId;
  nameEn: string;
  nameBn: string;
  descEn: string;
  descBn: string;
  accent: string;
  previewGradient: string;
  // Canvas colors (Blitz mode)
  oceanBg: string;
  groundBg: string;
  gridLine: string;
  borderColor: string;
  rockFill: string;
  rockStroke: string;
  rockInner: string;
  crateFill: string;
  crateStroke: string;
  crateDetail: string;
  treeOuter: string;
  treeInner: string;
  stormTint: string;
  stormRing: string;
  // Tactics tile classes
  tacticsGrassClass: string;
  tacticsCoverClass: string;
  tacticsRockClass: string;
  tacticsSupplyClass: string;
  // Landmark POIs [normalized x, normalized y, labelEn, labelBn]
  landmarks: Array<{ nx: number; ny: number; en: string; bn: string }>;
  // Extra tactical character
  obstacleCount: number;
  treeCount: number;
}

export const ROYALE_MAPS: Record<RoyaleMapId, RoyaleMapTheme> = {
  valley: {
    id: 'valley',
    nameEn: 'Green Valley',
    nameBn: 'সবুজ উপত্যকা',
    descEn: 'Balanced forest cover & crates',
    descBn: 'ভারসাম্যপূর্ণ জঙ্গল ও কভার',
    accent: '#10b981',
    previewGradient: 'linear-gradient(135deg, #064e3b 0%, #14532d 55%, #0f766e 100%)',
    oceanBg: '#0b1420',
    groundBg: '#143026',
    gridLine: 'rgba(148, 163, 184, 0.08)',
    borderColor: '#0f766e',
    rockFill: '#475569',
    rockStroke: '#64748b',
    rockInner: '#334155',
    crateFill: '#78502b',
    crateStroke: '#d97706',
    crateDetail: '#451a03',
    treeOuter: '#166534',
    treeInner: '#15803d',
    stormTint: 'rgba(14, 165, 233, 0.22)',
    stormRing: '#38bdf8',
    tacticsGrassClass: 'bg-emerald-950/45 border-emerald-900/60',
    tacticsCoverClass: 'bg-emerald-900/80 border-emerald-600/70',
    tacticsRockClass: 'bg-slate-700/90 border-slate-500/80',
    tacticsSupplyClass: 'bg-amber-950/60 border-amber-500/60',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Central Depot', bn: 'কেন্দ্রীয় ডিপো' },
      { nx: 0.2, ny: 0.22, en: 'North Woods', bn: 'উত্তর বন' },
      { nx: 0.8, ny: 0.24, en: 'East Mill', bn: 'পূর্ব মিল' },
      { nx: 0.22, ny: 0.78, en: 'West Camp', bn: 'পশ্চিম ক্যাম্প' },
      { nx: 0.78, ny: 0.78, en: 'South Creek', bn: 'দক্ষিণ খাল' },
      { nx: 0.5, ny: 0.16, en: 'Ridge Town', bn: 'রিজ টাউন' },
      { nx: 0.5, ny: 0.84, en: 'River Village', bn: 'নদী গ্রাম' },
    ],
    obstacleCount: 22,
    treeCount: 24,
  },
  dunes: {
    id: 'dunes',
    nameEn: 'Sand Dunes',
    nameBn: 'মরুভূমি ডুনস',
    descEn: 'Open sniper lanes & ruins',
    descBn: 'খোলা স্নাইপার এরিয়া ও ধ্বংসাবশেষ',
    accent: '#f59e0b',
    previewGradient: 'linear-gradient(135deg, #78350f 0%, #b45309 55%, #d97706 100%)',
    oceanBg: '#1c120a',
    groundBg: '#5c4022',
    gridLine: 'rgba(253, 230, 138, 0.09)',
    borderColor: '#b45309',
    rockFill: '#8c6239',
    rockStroke: '#d6a46c',
    rockInner: '#6b4423',
    crateFill: '#7c2d12',
    crateStroke: '#fbbf24',
    crateDetail: '#431407',
    treeOuter: '#3f6212',
    treeInner: '#65a30d',
    stormTint: 'rgba(234, 88, 12, 0.24)',
    stormRing: '#fb923c',
    tacticsGrassClass: 'bg-amber-950/50 border-amber-900/60',
    tacticsCoverClass: 'bg-lime-950/75 border-lime-700/60',
    tacticsRockClass: 'bg-orange-900/80 border-amber-600/60',
    tacticsSupplyClass: 'bg-yellow-950/60 border-yellow-400/60',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Sun Ruins', bn: 'সূর্য ধ্বংসাবশেষ' },
      { nx: 0.22, ny: 0.2, en: 'Oasis', bn: 'মরূদ্যান' },
      { nx: 0.82, ny: 0.22, en: 'Dune Watch', bn: 'ডুন ওয়াচ' },
      { nx: 0.18, ny: 0.78, en: 'Sand Gate', bn: 'বালি গেট' },
      { nx: 0.78, ny: 0.8, en: 'Canyon', bn: 'গিরিখাত' },
      { nx: 0.5, ny: 0.17, en: 'Mesa Outpost', bn: 'মেসা ঘাঁটি' },
      { nx: 0.5, ny: 0.84, en: 'Dust Bazaar', bn: 'ডাস্ট বাজার' },
    ],
    obstacleCount: 18,
    treeCount: 10,
  },
  harbor: {
    id: 'harbor',
    nameEn: 'Cyber Harbor',
    nameBn: 'সাইবার বন্দর',
    descEn: 'Tight containers & SMG fights',
    descBn: 'কন্টেইনার গলি ও দ্রুত লড়াই',
    accent: '#38bdf8',
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0284c7 100%)',
    oceanBg: '#060c18',
    groundBg: '#1b2434',
    gridLine: 'rgba(56, 189, 248, 0.1)',
    borderColor: '#0284c7',
    rockFill: '#334155',
    rockStroke: '#38bdf8',
    rockInner: '#1e293b',
    crateFill: '#1e3a5f',
    crateStroke: '#22d3ee',
    crateDetail: '#0f172a',
    treeOuter: '#0e7490',
    treeInner: '#06b6d4',
    stormTint: 'rgba(168, 85, 247, 0.24)',
    stormRing: '#c084fc',
    tacticsGrassClass: 'bg-slate-800/75 border-slate-700/80',
    tacticsCoverClass: 'bg-sky-950/80 border-sky-500/60',
    tacticsRockClass: 'bg-indigo-950/90 border-cyan-500/50',
    tacticsSupplyClass: 'bg-cyan-950/60 border-cyan-400/70',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Dock Yard', bn: 'ডক ইয়ার্ড' },
      { nx: 0.2, ny: 0.22, en: 'Crane A', bn: 'ক্রেন এ' },
      { nx: 0.8, ny: 0.22, en: 'Neon Pier', bn: 'নিয়ন পিয়ার' },
      { nx: 0.22, ny: 0.78, en: 'Cargo West', bn: 'কার্গো পশ্চিম' },
      { nx: 0.8, ny: 0.76, en: 'Fuel Bay', bn: 'ফুয়েল বে' },
      { nx: 0.5, ny: 0.16, en: 'Radar Tower', bn: 'রাডার টাওয়ার' },
      { nx: 0.5, ny: 0.84, en: 'South Drydock', bn: 'দক্ষিণ ড্রাইডক' },
    ],
    obstacleCount: 24,
    treeCount: 8,
  },
  snow: {
    id: 'snow',
    nameEn: 'Snow Outpost',
    nameBn: 'বরফের ঘাঁটি',
    descEn: 'High-contrast frozen bunkers',
    descBn: 'বরফের বাংকার ও পাইন বন',
    accent: '#93c5fd',
    previewGradient: 'linear-gradient(135deg, #1e3a5f 0%, #3b5978 55%, #60a5fa 100%)',
    oceanBg: '#091526',
    groundBg: '#273a4f',
    gridLine: 'rgba(226, 232, 240, 0.11)',
    borderColor: '#60a5fa',
    rockFill: '#64748b',
    rockStroke: '#e2e8f0',
    rockInner: '#475569',
    crateFill: '#3b4a62',
    crateStroke: '#93c5fd',
    crateDetail: '#1e293b',
    treeOuter: '#1e4652',
    treeInner: '#2e6f73',
    stormTint: 'rgba(59, 130, 246, 0.26)',
    stormRing: '#93c5fd',
    tacticsGrassClass: 'bg-sky-900/40 border-slate-600/60',
    tacticsCoverClass: 'bg-teal-950/80 border-teal-500/60',
    tacticsRockClass: 'bg-slate-600/90 border-slate-300/70',
    tacticsSupplyClass: 'bg-blue-950/70 border-sky-300/70',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Frost Core', bn: 'ফ্রস্ট কোর' },
      { nx: 0.22, ny: 0.22, en: 'Pine Base', bn: 'পাইন বেস' },
      { nx: 0.8, ny: 0.24, en: 'Ice Tower', bn: 'আইস টাওয়ার' },
      { nx: 0.22, ny: 0.78, en: 'South Lab', bn: 'সাউথ ল্যাব' },
      { nx: 0.78, ny: 0.78, en: 'Frozen Bay', bn: 'জমাট বে' },
      { nx: 0.5, ny: 0.16, en: 'Glacier Peak', bn: 'হিমবাহ চূড়া' },
      { nx: 0.5, ny: 0.84, en: 'Tundra Depot', bn: 'তুন্দ্রা ডিপো' },
    ],
    obstacleCount: 20,
    treeCount: 18,
  },
  airfield: {
    id: 'airfield',
    nameEn: 'Military Airfield',
    nameBn: 'মিলিটারি এয়ারবেস',
    descEn: 'Giant runway, hangars & vehicles',
    descBn: 'বড় রানওয়ে, হ্যাঙ্গার ও গাড়ি',
    accent: '#94a3b8',
    previewGradient: 'linear-gradient(135deg, #1e293b 0%, #334155 55%, #475569 100%)',
    oceanBg: '#09101a',
    groundBg: '#2b3440',
    gridLine: 'rgba(226, 232, 240, 0.08)',
    borderColor: '#64748b',
    rockFill: '#475569',
    rockStroke: '#cbd5e1',
    rockInner: '#334155',
    crateFill: '#5c5346',
    crateStroke: '#eab308',
    crateDetail: '#292524',
    treeOuter: '#365314',
    treeInner: '#4d7c0f',
    stormTint: 'rgba(234, 179, 8, 0.2)',
    stormRing: '#facc15',
    tacticsGrassClass: 'bg-slate-800/70 border-slate-600/60',
    tacticsCoverClass: 'bg-stone-800/80 border-amber-600/50',
    tacticsRockClass: 'bg-slate-700/90 border-slate-400/70',
    tacticsSupplyClass: 'bg-amber-950/60 border-yellow-500/60',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Main Runway', bn: 'মূল রানওয়ে' },
      { nx: 0.22, ny: 0.24, en: 'Hangar Alpha', bn: 'হ্যাঙ্গার এ' },
      { nx: 0.8, ny: 0.24, en: 'Control Tower', bn: 'কন্ট্রোল টাওয়ার' },
      { nx: 0.22, ny: 0.78, en: 'Barracks', bn: 'সৈন্য ব্যারাক' },
      { nx: 0.8, ny: 0.78, en: 'Ammo Depot', bn: 'গোলাবারুদ ডিপো' },
      { nx: 0.5, ny: 0.16, en: 'North Helipad', bn: 'হেলিপ্যাড' },
      { nx: 0.5, ny: 0.84, en: 'Motor Pool', bn: 'মোটর গ্যারেজ' },
    ],
    obstacleCount: 22,
    treeCount: 12,
  },
  caldera: {
    id: 'caldera',
    nameEn: 'Volcanic Caldera',
    nameBn: 'আগ্নেয়গিরি দ্বীপ',
    descEn: 'Basalt cliffs & lava river',
    descBn: 'কালো পাথর ও লাভা নদী',
    accent: '#f97316',
    previewGradient: 'linear-gradient(135deg, #27120b 0%, #7c2d12 55%, #ea580c 100%)',
    oceanBg: '#1c0a04',
    groundBg: '#2e1f1c',
    gridLine: 'rgba(251, 146, 60, 0.1)',
    borderColor: '#ea580c',
    rockFill: '#3b3333',
    rockStroke: '#f97316',
    rockInner: '#211c1c',
    crateFill: '#451a03',
    crateStroke: '#fb923c',
    crateDetail: '#1c1917',
    treeOuter: '#44403c',
    treeInner: '#78716c',
    stormTint: 'rgba(249, 115, 22, 0.26)',
    stormRing: '#fb923c',
    tacticsGrassClass: 'bg-stone-900/75 border-orange-900/50',
    tacticsCoverClass: 'bg-orange-950/75 border-orange-600/60',
    tacticsRockClass: 'bg-zinc-800/90 border-amber-600/60',
    tacticsSupplyClass: 'bg-red-950/70 border-orange-400/70',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Magma Core', bn: 'ম্যাগমা কোর' },
      { nx: 0.2, ny: 0.22, en: 'Ash Ridge', bn: 'ছাই পাহাড়' },
      { nx: 0.8, ny: 0.24, en: 'Obsidian Fort', bn: 'অবসিডিয়ান দুর্গ' },
      { nx: 0.22, ny: 0.78, en: 'Sulfur Camp', bn: 'সালফার ক্যাম্প' },
      { nx: 0.78, ny: 0.78, en: 'Lava Bridge', bn: 'লাভা সেতু' },
      { nx: 0.5, ny: 0.16, en: 'Crater Rim', bn: 'ক্রেটার রিম' },
      { nx: 0.5, ny: 0.84, en: 'Thermal Plant', bn: 'থার্মাল প্ল্যান্ট' },
    ],
    obstacleCount: 20,
    treeCount: 8,
  },
  jungle: {
    id: 'jungle',
    nameEn: 'Swamp Jungle',
    nameBn: 'ঘন জলাভূমি',
    descEn: 'Dense canopy, ruins & riverbeds',
    descBn: 'ঘন অরণ্য, মন্দির ও জলপথ',
    accent: '#22c55e',
    previewGradient: 'linear-gradient(135deg, #052e16 0%, #166534 55%, #15803d 100%)',
    oceanBg: '#061812',
    groundBg: '#163322',
    gridLine: 'rgba(74, 222, 128, 0.09)',
    borderColor: '#16a34a',
    rockFill: '#4d5c4e',
    rockStroke: '#86efac',
    rockInner: '#2e3b30',
    crateFill: '#524024',
    crateStroke: '#4ade80',
    crateDetail: '#292012',
    treeOuter: '#14532d',
    treeInner: '#22c55e',
    stormTint: 'rgba(34, 197, 94, 0.22)',
    stormRing: '#4ade80',
    tacticsGrassClass: 'bg-green-950/60 border-green-800/60',
    tacticsCoverClass: 'bg-emerald-950/85 border-emerald-600/60',
    tacticsRockClass: 'bg-stone-700/90 border-lime-500/60',
    tacticsSupplyClass: 'bg-teal-950/65 border-emerald-400/70',
    landmarks: [
      { nx: 0.5, ny: 0.5, en: 'Ancient Temple', bn: 'প্রাচীন মন্দির' },
      { nx: 0.22, ny: 0.22, en: 'Mangrove Bay', bn: 'ম্যানগ্রোভ বে' },
      { nx: 0.8, ny: 0.22, en: 'Canopy Fort', bn: 'ক্যানোপি ঘাঁটি' },
      { nx: 0.22, ny: 0.78, en: 'Marsh Huts', bn: 'জলাভূমি গ্রাম' },
      { nx: 0.78, ny: 0.78, en: 'Lagoon Dock', bn: 'লেগুন ঘাট' },
      { nx: 0.5, ny: 0.16, en: 'Vine Bridge', bn: 'ভাইন সেতু' },
      { nx: 0.5, ny: 0.84, en: 'Bamboo Mill', bn: 'বাঁশ মিল' },
    ],
    obstacleCount: 18,
    treeCount: 28,
  },
};

export const ROYALE_MAP_LIST: RoyaleMapTheme[] = [
  ROYALE_MAPS.valley,
  ROYALE_MAPS.airfield,
  ROYALE_MAPS.dunes,
  ROYALE_MAPS.harbor,
  ROYALE_MAPS.snow,
  ROYALE_MAPS.caldera,
  ROYALE_MAPS.jungle,
];

export interface RoyaleRouteDef {
  id: RoyaleRouteId;
  nameEn: string;
  nameBn: string;
  hintEn: string;
  hintBn: string;
  // Normalized flight line start -> end for Blitz
  line: [number, number, number, number];
  // Normalized preferred player drop anchor for Blitz
  anchor: [number, number];
}

export const ROYALE_ROUTES: Record<RoyaleRouteId, RoyaleRouteDef> = {
  random: {
    id: 'random',
    nameEn: 'Auto Route',
    nameBn: 'অটো রুট',
    hintEn: 'Surprise flight line',
    hintBn: 'যেকোনো জায়গা থেকে ড্রপ',
    line: [0.08, 0.22, 0.92, 0.78],
    anchor: [0.3, 0.35],
  },
  north: {
    id: 'north',
    nameEn: 'North Ridge',
    nameBn: 'উত্তর রুট',
    hintEn: 'Safe loot & sniper view',
    hintBn: 'নিরাপদ লুট ও স্নাইপার জোন',
    line: [0.06, 0.18, 0.94, 0.22],
    anchor: [0.5, 0.2],
  },
  center: {
    id: 'center',
    nameEn: 'Hot-Drop Center',
    nameBn: 'সেন্টার হট-ড্রপ',
    hintEn: 'Instant action & best gear',
    hintBn: 'সরাসরি লড়াই ও সেরা অস্ত্র',
    line: [0.1, 0.85, 0.9, 0.15],
    anchor: [0.5, 0.5],
  },
  east: {
    id: 'east',
    nameEn: 'East Flank',
    nameBn: 'পূর্ব রুট',
    hintEn: 'Fast flank & supply run',
    hintBn: 'পাশ দিয়ে দ্রুত অ্যাটাক',
    line: [0.78, 0.06, 0.82, 0.94],
    anchor: [0.8, 0.5],
  },
  west: {
    id: 'west',
    nameEn: 'West Ruins',
    nameBn: 'পশ্চিম রুট',
    hintEn: 'Cover-heavy stealth path',
    hintBn: 'কভার ধরে কৌশলগত পথ',
    line: [0.22, 0.94, 0.18, 0.06],
    anchor: [0.2, 0.5],
  },
};

export const ROYALE_ROUTE_LIST: RoyaleRouteDef[] = [
  ROYALE_ROUTES.center,
  ROYALE_ROUTES.north,
  ROYALE_ROUTES.east,
  ROYALE_ROUTES.west,
  ROYALE_ROUTES.random,
];

export const ROYALE_BOT_DIFFICULTIES: Array<{
  id: RoyaleBotDifficulty;
  en: string;
  bn: string;
  speedMult: number;
  fireDelayMult: number;
  aimSpreadRad: number;
}> = [
  { id: 'easy', en: 'Easy', bn: 'সহজ', speedMult: 0.78, fireDelayMult: 1.5, aimSpreadRad: 0.22 },
  { id: 'normal', en: 'Normal', bn: 'মাঝারি', speedMult: 0.96, fireDelayMult: 1.05, aimSpreadRad: 0.11 },
  { id: 'pro', en: 'Pro', bn: 'প্রো', speedMult: 1.15, fireDelayMult: 0.78, aimSpreadRad: 0.045 },
];

export function resolveRoyaleMap(val: unknown): RoyaleMapId {
  if (
    val === 'valley' ||
    val === 'dunes' ||
    val === 'harbor' ||
    val === 'snow' ||
    val === 'airfield' ||
    val === 'caldera' ||
    val === 'jungle'
  ) {
    return val;
  }
  return 'valley';
}

export function resolveRoyaleRoute(val: unknown): RoyaleRouteId {
  if (val === 'random' || val === 'north' || val === 'center' || val === 'east' || val === 'west') {
    return val;
  }
  return 'center';
}

export function resolveRoyaleMode(val: unknown): RoyaleMode {
  return val === 'tactics' ? 'tactics' : 'blitz';
}

export function resolveBotDifficulty(val: unknown): RoyaleBotDifficulty {
  if (val === 'easy' || val === 'normal' || val === 'pro') return val;
  return 'normal';
}

export function getBotDifficultySpec(diff: RoyaleBotDifficulty) {
  return ROYALE_BOT_DIFFICULTIES.find((d) => d.id === diff) || ROYALE_BOT_DIFFICULTIES[1];
}

export type RoyaleTeamFormat = 'ffa' | 'squad_vs_bots' | 'team_vs_team';
export type RoyaleTeamId = 'alpha' | 'bravo';

export const TEAM_ALPHA_COLOR = '#38bdf8'; // sky blue
export const TEAM_BRAVO_COLOR = '#f43f5e'; // rose red

export const ROYALE_TEAM_META: Record<
  RoyaleTeamId,
  { id: RoyaleTeamId; nameEn: string; nameBn: string; shortEn: string; shortBn: string; color: string }
> = {
  alpha: {
    id: 'alpha',
    nameEn: 'Team Alpha',
    nameBn: 'নীল দল (Alpha)',
    shortEn: 'Alpha',
    shortBn: 'নীল',
    color: TEAM_ALPHA_COLOR,
  },
  bravo: {
    id: 'bravo',
    nameEn: 'Team Bravo',
    nameBn: 'লাল দল (Bravo)',
    shortEn: 'Bravo',
    shortBn: 'লাল',
    color: TEAM_BRAVO_COLOR,
  },
};

export const ROYALE_TEAM_FORMATS: Array<{
  id: RoyaleTeamFormat;
  en: string;
  bn: string;
  hintEn: string;
  hintBn: string;
}> = [
  {
    id: 'team_vs_team',
    en: 'Team Battle',
    bn: '২ দল লড়াই',
    hintEn: 'Alpha vs Bravo (up to 5v5)',
    hintBn: 'নীল বনাম লাল (৫ বনাম ৫ পর্যন্ত)',
  },
  {
    id: 'squad_vs_bots',
    en: 'Squad vs Bots',
    bn: 'স্কোয়াড বনাম বট',
    hintEn: 'All friends vs AI army',
    hintBn: 'সব বন্ধু ১ দলে AI-এর বিপক্ষে',
  },
  {
    id: 'ffa',
    en: 'Free-For-All',
    bn: 'সবাই একা',
    hintEn: 'Everyone fights solo',
    hintBn: 'প্রত্যেকে সবার বিপক্ষে',
  },
];

export function resolveTeamFormat(val: unknown): RoyaleTeamFormat {
  if (val === 'squad_vs_bots' || val === 'team_vs_team' || val === 'ffa') return val;
  return 'ffa';
}

export function resolveTeamId(val: unknown): RoyaleTeamId | undefined {
  if (val === 'alpha' || val === 'bravo') return val;
  return undefined;
}

export function isSameTeam(
  aTeam: RoyaleTeamId | undefined,
  bTeam: RoyaleTeamId | undefined,
  teamFormat: RoyaleTeamFormat
): boolean {
  if (teamFormat === 'ffa') return false;
  return Boolean(aTeam && bTeam && aTeam === bTeam);
}

