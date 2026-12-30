import type { GameRoom } from '../../types/gaming';

import {
  ROYALE_MAPS,
  ROYALE_ROUTES,
  TEAM_ALPHA_COLOR,
  TEAM_BRAVO_COLOR,
  resolveBotDifficulty,
  resolveRoyaleMap,
  resolveRoyaleRoute,
  resolveTeamFormat,
  resolveTeamId,
  type RoyaleBotDifficulty,
  type RoyaleMapId,
  type RoyaleRouteId,
  type RoyaleTeamFormat,
  type RoyaleTeamId,
} from '../anomahRoyale/maps';
import {
  getIndoorLootCandidates,
  getVehicleSpawnCandidates,
  worldToStateX,
  worldToStateY,
  type W3VehicleKind,
} from '../miniRoyale3d/types3d';

export const MR_MAP_W = 1280;
export const MR_MAP_H = 720;
export const MR_PLAYER_RADIUS = 15;
export const MR_PICKUP_RADIUS = 24;
export const MR_MATCH_ZONE_INITIAL_R = 760;
export const MR_MATCH_ZONE_MIN_R = 62;

export type MiniVehicleKind = W3VehicleKind;

export interface MiniVehicleSpec {
  id: MiniVehicleKind;
  labelEn: string;
  labelBn: string;
  maxSpeed: number;
  reverseSpeed: number;
  turnRate: number;
  maxHp: number;
  boostMult: number;
  radius: number;
  bodyColor: number;
}

export const MINI_VEHICLES: Record<MiniVehicleKind, MiniVehicleSpec> = {
  jeep: {
    id: 'jeep',
    labelEn: 'Tactical Jeep',
    labelBn: 'জীপ গাড়ি',
    maxSpeed: 31,
    reverseSpeed: 13,
    turnRate: 2.35,
    maxHp: 320,
    boostMult: 1.3,
    radius: 1.85,
    bodyColor: 0x3b5240,
  },
  buggy: {
    id: 'buggy',
    labelEn: 'Dune Buggy',
    labelBn: 'ব্যাগি গাড়ি',
    maxSpeed: 35,
    reverseSpeed: 14,
    turnRate: 2.85,
    maxHp: 210,
    boostMult: 1.38,
    radius: 1.65,
    bodyColor: 0xd97706,
  },
  coupe: {
    id: 'coupe',
    labelEn: 'Sport Coupe',
    labelBn: 'স্পোর্টস গাড়ি',
    maxSpeed: 40,
    reverseSpeed: 15,
    turnRate: 2.55,
    maxHp: 250,
    boostMult: 1.36,
    radius: 1.75,
    bodyColor: 0x0284c7,
  },
};

export interface MiniVehicleState {
  id: string;
  kind: MiniVehicleKind;
  x: number;
  y: number;
  angle: number;
  driverId?: string | null;
  hp: number;
  maxHp: number;
  updatedAt: number;
}

export type MiniWeaponId = 'pistol' | 'smg' | 'shotgun' | 'sniper';

export interface MiniWeaponSpec {
  id: MiniWeaponId;
  labelEn: string;
  labelBn: string;
  damage: number;
  fireRateMs: number;
  bulletSpeed: number;
  bulletLifeMs: number;
  pellets: number;
  spreadRad: number;
  range: number;
  magSize: number;
  reloadMs: number;
  color: string;
}

export const MINI_WEAPONS: Record<MiniWeaponId, MiniWeaponSpec> = {
  pistol: {
    id: 'pistol',
    labelEn: 'Pistol',
    labelBn: 'পিস্তল',
    damage: 18,
    fireRateMs: 280,
    bulletSpeed: 640,
    bulletLifeMs: 700,
    pellets: 1,
    spreadRad: 0.04,
    range: 340,
    magSize: 12,
    reloadMs: 950,
    color: '#cbd5e1',
  },
  smg: {
    id: 'smg',
    labelEn: 'SMG',
    labelBn: 'এসএমজি',
    damage: 12,
    fireRateMs: 120,
    bulletSpeed: 690,
    bulletLifeMs: 560,
    pellets: 1,
    spreadRad: 0.11,
    range: 310,
    magSize: 26,
    reloadMs: 1150,
    color: '#38bdf8',
  },
  shotgun: {
    id: 'shotgun',
    labelEn: 'Shotgun',
    labelBn: 'শটগান',
    damage: 11,
    fireRateMs: 650,
    bulletSpeed: 560,
    bulletLifeMs: 360,
    pellets: 5,
    spreadRad: 0.36,
    range: 210,
    magSize: 6,
    reloadMs: 1350,
    color: '#f59e0b',
  },
  sniper: {
    id: 'sniper',
    labelEn: 'Sniper',
    labelBn: 'স্নাইপার',
    damage: 46,
    fireRateMs: 880,
    bulletSpeed: 1020,
    bulletLifeMs: 760,
    pellets: 1,
    spreadRad: 0.008,
    range: 620,
    magSize: 4,
    reloadMs: 1500,
    color: '#a855f7',
  },
};

export interface MiniObstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'rock' | 'crate';
}

export interface MiniTree {
  x: number;
  y: number;
  r: number;
}

export type MiniLootKind = 'medkit' | 'shield' | 'smg' | 'shotgun' | 'sniper' | 'speed';

export interface MiniLootItem {
  id: string;
  x: number;
  y: number;
  kind: MiniLootKind;
  taken?: boolean;
}

export interface MiniFighter {
  id: string;
  name: string;
  color: string;
  team?: RoyaleTeamId;
  outfitId?: string;
  gunSkin?: string;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  pitch?: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  weapon: MiniWeaponId;
  kills: number;
  damageDealt: number;
  speedBoostUntil?: number;
  lastShotAt?: number;
  vehicleId?: string | null;
  updatedAt: number;
}

export interface MiniZoneState {
  cx: number;
  cy: number;
  radius: number;
  targetRadius: number;
  phase: number;
  nextShrinkAt: number;
}

export interface MiniKillEvent {
  id: string;
  text: string;
  ts: number;
}

export interface MiniRoyaleState {
  mode?: 'blitz';
  teamFormat?: RoyaleTeamFormat;
  mapId?: RoyaleMapId;
  routeId?: RoyaleRouteId;
  botDifficulty?: RoyaleBotDifficulty;
  seed: number;
  mapW: number;
  mapH: number;
  zone: MiniZoneState;
  players: Record<string, MiniFighter>;
  loot: MiniLootItem[];
  vehicles?: MiniVehicleState[];
  killFeed: MiniKillEvent[];
  startedAtMs: number;
  updatedAtMs: number;
  winnerId?: string;
  winnerName?: string;
}

const FIGHTER_COLORS = [
  '#10b981', // emerald
  '#38bdf8', // sky
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#a855f7', // purple
  '#fb923c', // orange
  '#22d3ee', // cyan
  '#84cc16', // lime
  '#f472b6', // pink
  '#e2e8f0', // silver
];

const BOT_NAMES = ['Nova', 'Kairo', 'Vex', 'Sora', 'Zed', 'Orion', 'Raze', 'Kira', 'Blaze'];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMiniRoyaleMap(
  seed: number,
  mapId: RoyaleMapId = 'valley'
): {
  obstacles: MiniObstacle[];
  trees: MiniTree[];
} {
  const theme = ROYALE_MAPS[mapId] || ROYALE_MAPS.valley;
  const rng = mulberry32(seed + mapId.charCodeAt(0) * 97);
  const obstacles: MiniObstacle[] = [];
  const trees: MiniTree[] = [];

  // Map-specific centerpiece architecture
  const cx = MR_MAP_W / 2;
  const cy = MR_MAP_H / 2;
  if (mapId === 'harbor') {
    obstacles.push(
      { id: 'c1', x: cx - 150, y: cy - 92, w: 96, h: 36, kind: 'crate' },
      { id: 'c2', x: cx + 54, y: cy + 56, w: 96, h: 36, kind: 'crate' },
      { id: 'c3', x: cx - 150, y: cy + 56, w: 36, h: 68, kind: 'crate' },
      { id: 'c4', x: cx + 114, y: cy - 124, w: 36, h: 68, kind: 'crate' }
    );
  } else if (mapId === 'dunes') {
    obstacles.push(
      { id: 'c1', x: cx - 110, y: cy - 18, w: 40, h: 36, kind: 'rock' },
      { id: 'c2', x: cx + 70, y: cy - 18, w: 40, h: 36, kind: 'rock' },
      { id: 'c3', x: cx - 26, y: cy - 96, w: 52, h: 28, kind: 'rock' },
      { id: 'c4', x: cx - 26, y: cy + 68, w: 52, h: 28, kind: 'rock' }
    );
  } else if (mapId === 'snow') {
    obstacles.push(
      { id: 'c1', x: cx - 128, y: cy - 72, w: 72, h: 30, kind: 'rock' },
      { id: 'c2', x: cx + 56, y: cy - 72, w: 72, h: 30, kind: 'rock' },
      { id: 'c3', x: cx - 128, y: cy + 42, w: 72, h: 30, kind: 'rock' },
      { id: 'c4', x: cx + 56, y: cy + 42, w: 72, h: 30, kind: 'rock' }
    );
  } else {
    obstacles.push(
      { id: 'c1', x: cx - 120, y: cy - 86, w: 72, h: 32, kind: 'crate' },
      { id: 'c2', x: cx + 48, y: cy + 54, w: 72, h: 32, kind: 'crate' },
      { id: 'c3', x: cx - 20, y: cy - 20, w: 40, h: 40, kind: 'rock' }
    );
  }

  // Scattered rocks & crates sized by map character
  for (let i = 0; i < theme.obstacleCount; i++) {
    const isCrate = mapId === 'harbor' ? rng() > 0.25 : mapId === 'dunes' ? rng() > 0.65 : rng() > 0.45;
    const w = isCrate ? 50 + Math.round(rng() * 34) : 48 + Math.round(rng() * 38);
    const h = isCrate ? 34 + Math.round(rng() * 20) : 42 + Math.round(rng() * 28);
    const x = 90 + rng() * (MR_MAP_W - 180 - w);
    const y = 78 + rng() * (MR_MAP_H - 156 - h);

    const pad = 42;
    const overlaps = obstacles.some(
      (o) =>
        x < o.x + o.w + pad &&
        x + w + pad > o.x &&
        y < o.y + o.h + pad &&
        y + h + pad > o.y
    );
    if (!overlaps) {
      obstacles.push({
        id: `ob_${i}`,
        x: Math.round(x),
        y: Math.round(y),
        w,
        h,
        kind: isCrate ? 'crate' : 'rock',
      });
    }
  }

  // Stylized canopy trees / palms / pines
  for (let i = 0; i < theme.treeCount; i++) {
    const r = mapId === 'dunes' ? 18 + rng() * 12 : 24 + rng() * 16;
    const x = 64 + rng() * (MR_MAP_W - 128);
    const y = 64 + rng() * (MR_MAP_H - 128);
    const nearObstacle = obstacles.some(
      (o) => x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r
    );
    if (!nearObstacle) {
      trees.push({ x: Math.round(x), y: Math.round(y), r: Math.round(r) });
    }
  }

  return { obstacles, trees };
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  cr: number,
  r: { x: number; y: number; w: number; h: number }
): boolean {
  const closestX = Math.max(r.x, Math.min(cx, r.x + r.w));
  const closestY = Math.max(r.y, Math.min(cy, r.y + r.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

export function resolveCircleObstacles(
  x: number,
  y: number,
  radius: number,
  obstacles: MiniObstacle[]
): { x: number; y: number } {
  let nx = Math.max(radius + 16, Math.min(MR_MAP_W - radius - 16, x));
  let ny = Math.max(radius + 16, Math.min(MR_MAP_H - radius - 16, y));

  for (const o of obstacles) {
    const closestX = Math.max(o.x, Math.min(nx, o.x + o.w));
    const closestY = Math.max(o.y, Math.min(ny, o.y + o.h));
    const dx = nx - closestX;
    const dy = ny - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq < radius * radius) {
      if (distSq === 0) {
        const left = nx - o.x;
        const right = o.x + o.w - nx;
        const top = ny - o.y;
        const bottom = o.y + o.h - ny;
        const m = Math.min(left, right, top, bottom);
        if (m === left) nx = o.x - radius;
        else if (m === right) nx = o.x + o.w + radius;
        else if (m === top) ny = o.y - radius;
        else ny = o.y + o.h + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        ny += (dy / dist) * push;
      }
    }
  }

  return { x: nx, y: ny };
}

export function pointHitsObstacle(x: number, y: number, obstacles: MiniObstacle[]): boolean {
  for (const o of obstacles) {
    if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return true;
  }
  return false;
}

export function createInitialMiniRoyaleState(
  room: Pick<GameRoom, 'playerIds' | 'playerProfiles' | 'settings'>
): Record<string, unknown> {
  const mapId = resolveRoyaleMap(room.settings?.mapId);
  const routeId = resolveRoyaleRoute(room.settings?.routeId);
  const teamFormat = resolveTeamFormat(room.settings?.teamFormat);
  const botDifficulty = resolveBotDifficulty(room.settings?.botDifficulty);
  const route = ROYALE_ROUTES[routeId];

  const seed = Math.floor(Math.random() * 900000) + 100000;
  const rng = mulberry32(seed + 7);
  const { obstacles } = generateMiniRoyaleMap(seed, mapId);

  const now = Date.now();
  const desiredBots =
    typeof room.settings?.botCount === 'number'
      ? Math.max(0, Math.min(9, Math.round(room.settings.botCount)))
      : teamFormat === 'team_vs_team'
      ? 0
      : Math.max(0, Math.max(4, room.playerIds.length) - room.playerIds.length);
  const maxTotalFighters = teamFormat === 'ffa' ? 10 : 12;
  const totalFighters = Math.min(
    maxTotalFighters,
    Math.max(room.playerIds.length, room.playerIds.length + desiredBots)
  );
  const players: Record<string, MiniFighter> = {};

  const cx = MR_MAP_W / 2;
  const cy = MR_MAP_H / 2;
  const dropX = route.anchor[0] * MR_MAP_W;
  const dropY = route.anchor[1] * MR_MAP_H;

  let alphaCount = 0;
  let bravoCount = 0;
  const humanTeams: Record<string, RoyaleTeamId> = {};
  if (teamFormat === 'squad_vs_bots') {
    for (const uid of room.playerIds) {
      humanTeams[uid] = 'alpha';
      alphaCount += 1;
    }
  } else if (teamFormat === 'team_vs_team') {
    room.playerIds.forEach((uid, idx) => {
      const chosen = resolveTeamId(room.playerProfiles[uid]?.team);
      const t: RoyaleTeamId = chosen || (idx % 2 === 0 ? 'alpha' : 'bravo');
      humanTeams[uid] = t;
      if (t === 'alpha') alphaCount += 1;
      else bravoCount += 1;
    });
  }

  for (let i = 0; i < totalFighters; i++) {
    const isHuman = i < room.playerIds.length;
    const id = isHuman ? room.playerIds[i] : `bot_${i + 1}`;
    let team: RoyaleTeamId | undefined;
    if (teamFormat === 'squad_vs_bots') {
      team = isHuman ? 'alpha' : 'bravo';
      if (!isHuman) bravoCount += 1;
    } else if (teamFormat === 'team_vs_team') {
      if (isHuman) {
        team = humanTeams[id];
      } else if (alphaCount <= bravoCount) {
        team = 'alpha';
        alphaCount += 1;
      } else {
        team = 'bravo';
        bravoCount += 1;
      }
    }

    let rawX: number;
    let rawY: number;

    if (teamFormat !== 'ffa' && team) {
      // Opposite side team spawns (Alpha on West flank, Bravo on East flank)
      const isAlpha = team === 'alpha';
      const baseX = isAlpha ? 185 : MR_MAP_W - 185;
      const sameTeamPlaced = Object.values(players).filter((p) => p.team === team).length;
      const colOffset = (sameTeamPlaced % 2) * (isAlpha ? 54 : -54);
      const rowSlots = [0.22, 0.36, 0.5, 0.64, 0.78, 0.29];
      const slotY = rowSlots[sameTeamPlaced % rowSlots.length] * MR_MAP_H;
      rawX = baseX + colOffset;
      rawY = slotY;
    } else if (isHuman && routeId !== 'random') {
      const spreadA = (i / Math.max(1, room.playerIds.length)) * Math.PI * 2;
      rawX = dropX + Math.cos(spreadA) * (room.playerIds.length > 1 ? 62 : 0);
      rawY = dropY + Math.sin(spreadA) * (room.playerIds.length > 1 ? 48 : 0);
    } else {
      const baseAngle = (i / totalFighters) * Math.PI * 2 + 0.35;
      const ringRx = routeId === 'center' ? 320 : 380;
      const ringRy = routeId === 'center' ? 215 : 245;
      rawX = cx + Math.cos(baseAngle) * ringRx;
      rawY = cy + Math.sin(baseAngle) * ringRy;
    }

    const pos = resolveCircleObstacles(rawX, rawY, MR_PLAYER_RADIUS + 6, obstacles);
    const name = isHuman
      ? room.playerProfiles[id]?.displayName || `Player ${i + 1}`
      : `${BOT_NAMES[(i - room.playerIds.length + BOT_NAMES.length) % BOT_NAMES.length]} (AI)`;
    const color =
      team === 'alpha'
        ? TEAM_ALPHA_COLOR
        : team === 'bravo'
        ? TEAM_BRAVO_COLOR
        : FIGHTER_COLORS[i % FIGHTER_COLORS.length];

    const seatOutfit = isHuman ? room.playerProfiles[id]?.outfitId : undefined;
    const seatGunSkin = isHuman ? room.playerProfiles[id]?.gunSkin : undefined;

    players[id] = {
      id,
      name: name.slice(0, 24),
      color,
      ...(team ? { team } : {}),
      ...(seatOutfit ? { outfitId: seatOutfit } : {}),
      ...(seatGunSkin ? { gunSkin: seatGunSkin } : {}),
      isBot: !isHuman,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      angle: Math.atan2(cy - pos.y, cx - pos.x),
      hp: 100,
      maxHp: 100,
      shield: 25,
      maxShield: 60,
      alive: true,
      weapon: 'pistol',
      kills: 0,
      damageDealt: 0,
      updatedAt: now,
    };
  }

  // Spawn generous loot items (32 total) inside houses, hangars, open containers, and drop zones!
  const lootKinds: MiniLootKind[] = [
    'smg',
    'shotgun',
    'sniper',
    'medkit',
    'shield',
    'speed',
    'smg',
    'shotgun',
    'medkit',
    'shield',
    'sniper',
    'smg',
    'medkit',
    'shield',
    'shotgun',
    'speed',
    'smg',
    'medkit',
    'shield',
    'sniper',
    'shotgun',
    'medkit',
    'shield',
    'speed',
    'smg',
    'shotgun',
    'medkit',
    'shield',
    'sniper',
    'speed',
    'medkit',
    'shield',
  ];
  const indoorCandidates = getIndoorLootCandidates(seed, mapId);
  for (let i = indoorCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indoorCandidates[i];
    indoorCandidates[i] = indoorCandidates[j];
    indoorCandidates[j] = tmp;
  }

  const loot: MiniLootItem[] = [];
  for (let i = 0; i < lootKinds.length; i++) {
    let lx = cx;
    let ly = cy;
    // Place first ~22 items directly inside houses, hangars & open shipping containers
    if (i < indoorCandidates.length && i < 22) {
      lx = worldToStateX(indoorCandidates[i].wx, MR_MAP_W);
      ly = worldToStateY(indoorCandidates[i].wz, MR_MAP_H);
    } else {
      const nearDrop = i >= 22 && i < 27 && routeId !== 'random';
      for (let attempt = 0; attempt < 25; attempt++) {
        const rx = nearDrop
          ? Math.max(95, Math.min(MR_MAP_W - 95, dropX + (rng() - 0.5) * 320))
          : 100 + rng() * (MR_MAP_W - 200);
        const ry = nearDrop
          ? Math.max(85, Math.min(MR_MAP_H - 85, dropY + (rng() - 0.5) * 240))
          : 85 + rng() * (MR_MAP_H - 170);
        const blocked = obstacles.some((o) => circleIntersectsRect(rx, ry, 24, o));
        if (!blocked) {
          lx = rx;
          ly = ry;
          break;
        }
      }
    }
    loot.push({
      id: `loot_${i}`,
      x: Math.round(lx),
      y: Math.round(ly),
      kind: lootKinds[i],
      taken: false,
    });
  }

  // Spawn 10 drivable vehicles along highways & compounds!
  const vehicleSpawns = getVehicleSpawnCandidates(seed, mapId);
  const vehicles: MiniVehicleState[] = vehicleSpawns.map((vs) => {
    const spec = MINI_VEHICLES[vs.kind];
    return {
      id: vs.id,
      kind: vs.kind,
      x: worldToStateX(vs.x, MR_MAP_W),
      y: worldToStateY(vs.z, MR_MAP_H),
      angle: vs.rotY,
      driverId: null,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      updatedAt: now,
    };
  });

  const state: MiniRoyaleState = {
    mode: 'blitz',
    teamFormat,
    mapId,
    routeId,
    botDifficulty,
    seed,
    mapW: MR_MAP_W,
    mapH: MR_MAP_H,
    zone: {
      cx,
      cy,
      radius: MR_MATCH_ZONE_INITIAL_R,
      targetRadius: 480,
      phase: 1,
      nextShrinkAt: now + 22000,
    },
    players,
    loot,
    vehicles,
    killFeed: [],
    startedAtMs: now,
    updatedAtMs: now,
  };

  return state as unknown as Record<string, unknown>;
}
