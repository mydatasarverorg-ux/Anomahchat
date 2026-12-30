import type { GameRoom } from '../../types/gaming';
import {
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

export const ZT_GRID = 8; // 8x8 island = 64 flat tiles (Firestore forbids nested arrays)

export type ZTTileKind = 'grass' | 'forest' | 'rock' | 'supply';
export type ZTWeaponId = 'carbine' | 'shotgun' | 'sniper';

export interface ZTWeaponSpec {
  id: ZTWeaponId;
  labelEn: string;
  labelBn: string;
  range: number;
  damage: number;
  color: string;
}

export const ZT_WEAPONS: Record<ZTWeaponId, ZTWeaponSpec> = {
  carbine: {
    id: 'carbine',
    labelEn: 'Carbine',
    labelBn: 'কার্বাইন',
    range: 3,
    damage: 24,
    color: '#38bdf8',
  },
  shotgun: {
    id: 'shotgun',
    labelEn: 'Shotgun',
    labelBn: 'শটগান',
    range: 2,
    damage: 36,
    color: '#f59e0b',
  },
  sniper: {
    id: 'sniper',
    labelEn: 'Sniper',
    labelBn: 'স্নাইপার',
    range: 5,
    damage: 42,
    color: '#a855f7',
  },
};

export interface ZTFighter {
  id: string;
  name: string;
  color: string;
  team?: RoyaleTeamId;
  isBot: boolean;
  r: number;
  c: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  ap: number;
  maxAp: number;
  alive: boolean;
  weapon: ZTWeaponId;
  medkits: number;
  bracing: boolean;
  kills: number;
  damageDealt: number;
}

export interface ZTLastAction {
  id: string;
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  kind: 'move' | 'attack' | 'heal' | 'shield' | 'brace' | 'storm' | 'loot';
  text: string;
  dmg?: number;
}

export interface ZoneTacticsState {
  mode?: 'tactics';
  teamFormat?: RoyaleTeamFormat;
  mapId?: RoyaleMapId;
  routeId?: RoyaleRouteId;
  botDifficulty?: RoyaleBotDifficulty;
  seed: number;
  gridSize: number;
  tiles: ZTTileKind[]; // flat 64 items
  safeMin: number; // safe box inclusive bounds [safeMin .. safeMax]
  safeMax: number;
  roundsUntilShrink: number;
  round: number;
  fighters: Record<string, ZTFighter>;
  turnOrder: string[];
  activeFighterId: string;
  log: string[];
  lastAction?: ZTLastAction;
}

const COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#f43f5e', '#a855f7', '#fb923c'];
const BOT_NAMES = ['Rook', 'Echo', 'Viper', 'Kite', 'Bram', 'Nyx'];

function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tileIndex(r: number, c: number): number {
  return r * ZT_GRID + c;
}

export function manhattan(r1: number, c1: number, r2: number, c2: number): number {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

export function isInSafeZone(r: number, c: number, safeMin: number, safeMax: number): boolean {
  return r >= safeMin && r <= safeMax && c >= safeMin && c <= safeMax;
}

export function hasLineOfSight(
  tiles: ZTTileKind[],
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
  const steps = Math.max(Math.abs(r2 - r1), Math.abs(c2 - c1)) * 3;
  if (steps <= 1) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const rr = Math.round(r1 + (r2 - r1) * t);
    const cc = Math.round(c1 + (c2 - c1) * t);
    if ((rr === r1 && cc === c1) || (rr === r2 && cc === c2)) continue;
    if (tiles[tileIndex(rr, cc)] === 'rock') return false;
  }
  return true;
}

export function computeShotDamage(
  attacker: ZTFighter,
  defender: ZTFighter,
  tiles: ZTTileKind[]
): { damage: number; inCover: boolean } {
  const base = ZT_WEAPONS[attacker.weapon]?.damage ?? 24;
  const inCover = tiles[tileIndex(defender.r, defender.c)] === 'forest';
  let mult = 1;
  if (inCover) mult *= 0.65;
  if (defender.bracing) mult *= 0.7;
  return { damage: Math.max(8, Math.round(base * mult)), inCover };
}

export function createInitialZoneTacticsState(
  room: Pick<GameRoom, 'playerIds' | 'playerProfiles' | 'settings'>
): Record<string, unknown> {
  const mapId = resolveRoyaleMap(room.settings?.mapId);
  const routeId = resolveRoyaleRoute(room.settings?.routeId);
  const teamFormat = resolveTeamFormat(room.settings?.teamFormat);
  const botDifficulty = resolveBotDifficulty(room.settings?.botDifficulty);

  const seed = Math.floor(Math.random() * 900000) + 100000;
  const rng = seededRng(seed + mapId.charCodeAt(0) * 131);

  const tiles: ZTTileKind[] = new Array(ZT_GRID * ZT_GRID).fill('grass');

  // Terrain density varies by selected map theme
  const rockChance = mapId === 'harbor' ? 0.19 : mapId === 'dunes' ? 0.1 : mapId === 'snow' ? 0.15 : 0.14;
  const coverChance = mapId === 'valley' ? 0.36 : mapId === 'dunes' ? 0.2 : mapId === 'harbor' ? 0.3 : 0.32;

  for (let r = 0; r < ZT_GRID; r++) {
    for (let c = 0; c < ZT_GRID; c++) {
      const isCorner = (r <= 1 || r >= ZT_GRID - 2) && (c <= 1 || c >= ZT_GRID - 2);
      if (isCorner) continue;
      const roll = rng();
      if (roll < rockChance) tiles[tileIndex(r, c)] = 'rock';
      else if (roll < coverChance) tiles[tileIndex(r, c)] = 'forest';
    }
  }

  // Supply crate corridor shifts with selected route
  const supplySpots: Array<[number, number]> =
    routeId === 'north'
      ? [
          [1, 3],
          [1, 4],
          [2, 2],
          [2, 5],
          [4, 4],
        ]
      : routeId === 'east'
      ? [
          [2, 6],
          [4, 6],
          [5, 5],
          [3, 4],
          [2, 3],
        ]
      : routeId === 'west'
      ? [
          [2, 1],
          [4, 1],
          [5, 2],
          [3, 3],
          [2, 4],
        ]
      : [
          [2, 2],
          [2, 5],
          [5, 2],
          [5, 5],
          [3, 3],
        ];
  for (const [sr, sc] of supplySpots) {
    tiles[tileIndex(sr, sc)] = 'supply';
  }

  // Route-ordered spawns so player starts along chosen lane
  const spawns: Array<[number, number]> =
    routeId === 'north'
      ? [
          [0, 3],
          [7, 4],
          [0, 0],
          [7, 7],
          [0, 7],
          [7, 0],
        ]
      : routeId === 'east'
      ? [
          [3, 7],
          [4, 0],
          [0, 7],
          [7, 0],
          [7, 7],
          [0, 0],
        ]
      : routeId === 'west'
      ? [
          [3, 0],
          [4, 7],
          [0, 0],
          [7, 7],
          [7, 0],
          [0, 7],
        ]
      : routeId === 'center'
      ? [
          [3, 4],
          [0, 0],
          [7, 7],
          [0, 7],
          [7, 0],
          [6, 3],
        ]
      : [
          [0, 0],
          [7, 7],
          [0, 7],
          [7, 0],
          [0, 3],
          [7, 4],
        ];

  const desiredBots =
    typeof room.settings?.botCount === 'number'
      ? Math.max(0, Math.min(6, Math.round(room.settings.botCount)))
      : teamFormat === 'team_vs_team'
      ? 0
      : Math.max(0, Math.max(4, room.playerIds.length) - room.playerIds.length);
  const maxTotal = teamFormat === 'ffa' ? 6 : 10;
  const total = Math.min(maxTotal, Math.max(room.playerIds.length, room.playerIds.length + desiredBots));
  const fighters: Record<string, ZTFighter> = {};
  const turnOrder: string[] = [];

  const alphaSpawns: Array<[number, number]> = [
    [1, 0],
    [3, 0],
    [5, 0],
    [2, 1],
    [4, 1],
    [6, 1],
  ];
  const bravoSpawns: Array<[number, number]> = [
    [1, 7],
    [3, 7],
    [5, 7],
    [2, 6],
    [4, 6],
    [6, 6],
  ];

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

  let alphaPlaced = 0;
  let bravoPlaced = 0;

  for (let i = 0; i < total; i++) {
    const isHuman = i < room.playerIds.length;
    const id = isHuman ? room.playerIds[i] : `bot_${i + 1}`;
    let team: RoyaleTeamId | undefined;
    if (teamFormat === 'squad_vs_bots') {
      team = isHuman ? 'alpha' : 'bravo';
      if (!isHuman) bravoCount += 1;
    } else if (teamFormat === 'team_vs_team') {
      if (isHuman) team = humanTeams[id];
      else if (alphaCount <= bravoCount) {
        team = 'alpha';
        alphaCount += 1;
      } else {
        team = 'bravo';
        bravoCount += 1;
      }
    }

    let r: number;
    let c: number;
    if (teamFormat !== 'ffa' && team) {
      if (team === 'alpha') {
        [r, c] = alphaSpawns[alphaPlaced % alphaSpawns.length];
        alphaPlaced += 1;
      } else {
        [r, c] = bravoSpawns[bravoPlaced % bravoSpawns.length];
        bravoPlaced += 1;
      }
    } else {
      [r, c] = spawns[i % spawns.length];
    }

    tiles[tileIndex(r, c)] = 'grass';
    const name = isHuman
      ? room.playerProfiles[id]?.displayName || `Player ${i + 1}`
      : `${BOT_NAMES[(i - room.playerIds.length + BOT_NAMES.length) % BOT_NAMES.length]} (AI)`;
    const color =
      team === 'alpha'
        ? TEAM_ALPHA_COLOR
        : team === 'bravo'
        ? TEAM_BRAVO_COLOR
        : COLORS[i % COLORS.length];

    fighters[id] = {
      id,
      name: name.slice(0, 22),
      color,
      ...(team ? { team } : {}),
      isBot: !isHuman,
      r,
      c,
      hp: 100,
      maxHp: 100,
      shield: 15,
      maxShield: 50,
      ap: 2,
      maxAp: 2,
      alive: true,
      weapon: 'carbine',
      medkits: 1,
      bracing: false,
      kills: 0,
      damageDealt: 0,
    };
    turnOrder.push(id);
  }

  const state: ZoneTacticsState = {
    mode: 'tactics',
    teamFormat,
    mapId,
    routeId,
    botDifficulty,
    seed,
    gridSize: ZT_GRID,
    tiles,
    safeMin: 0,
    safeMax: ZT_GRID - 1,
    roundsUntilShrink: 2,
    round: 1,
    fighters,
    turnOrder,
    activeFighterId: turnOrder[0],
    log: ['Battle started · Survive the shrinking zone!'],
  };

  return state as unknown as Record<string, unknown>;
}
