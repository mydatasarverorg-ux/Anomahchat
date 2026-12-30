import type { RoyaleMapId } from '../anomahRoyale/maps';
import { ROYALE_MAPS } from '../anomahRoyale/maps';

function mulberry32Local(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Playable 3D island dimensions (centered at X=0, Z=0 spanning [-320, +320] = 4x larger!). */
export const W3_SIZE = 640;
export const W3_HALF = W3_SIZE / 2;
/** Extended terrain skirt / ocean extends out to horizon so there is never an empty void. */
export const W3_OCEAN_SIZE = 1800;
export const W3_WATER_LEVEL = -1.6;

export const W3_PLAYER_RADIUS = 0.72;
export const W3_PLAYER_HEIGHT = 2.05;
export const W3_PICKUP_RADIUS = 2.3;
export const W3_GRAVITY = 28;
export const W3_JUMP_SPEED = 11.2;
export const W3_MOVE_SPEED = 16.5;
export const W3_SPRINT_MULT = 1.38;
export const W3_DASH_SPEED = 39;

export type W3GraphicsQuality = 'low' | 'high';
export type W3VehicleKind = 'jeep' | 'buggy' | 'coupe';

export interface W3Collider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** World Y top surface (for bullets, camera pull-in, and standing on crates/roofs). */
  topY: number;
  /** World Y base surface. */
  baseY: number;
  kind: 'building' | 'container' | 'crate' | 'rock' | 'tower' | 'wall';
}

export interface W3Building {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  style: 'depot' | 'house' | 'bunker' | 'ruin' | 'warehouse' | 'hangar';
  roofStyle: 'flat' | 'gable' | 'parapet' | 'arch';
  tint: number;
  /** Open back doorway as well for flank routes in larger buildings */
  backDoor: boolean;
}

export interface W3Container {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
  rot90: boolean;
  openEnds: 'both' | 'front' | 'closed';
}

export interface W3Watchtower {
  id: string;
  x: number;
  z: number;
  h: number;
}

export interface W3Crate {
  id: string;
  x: number;
  z: number;
  s: number;
  h: number;
}

export interface W3Rock {
  id: string;
  x: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  rotY: number;
}

export interface W3Tree {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  tintShift: number;
}

export interface W3Sandbag {
  x: number;
  z: number;
  len: number;
  rotY: number;
}

export interface W3RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface W3Landmark {
  x: number;
  z: number;
  en: string;
  bn: string;
}

export interface W3Bridge {
  x: number;
  z: number;
  w: number;
  d: number;
  deckY: number;
}

export interface W3VehicleSpawn {
  id: string;
  kind: W3VehicleKind;
  x: number;
  z: number;
  rotY: number;
}

export interface W3WorldLayout {
  mapId: RoyaleMapId;
  seed: number;
  landmarks: W3Landmark[];
  roads: W3RoadSegment[];
  bridges: W3Bridge[];
  buildings: W3Building[];
  containers: W3Container[];
  towers: W3Watchtower[];
  crates: W3Crate[];
  rocks: W3Rock[];
  trees: W3Tree[];
  sandbags: W3Sandbag[];
  colliders: W3Collider[];
  hasRiver: boolean;
}

// ---------- Deterministic Coordinate Conversion (2D state <-> 3D world) ----------

export function stateToWorldX(sx: number, mapW: number): number {
  const safeW = mapW > 0 ? mapW : 1280;
  return (sx / safeW - 0.5) * (W3_SIZE - 36);
}

export function stateToWorldZ(sy: number, mapH: number): number {
  const safeH = mapH > 0 ? mapH : 720;
  return (sy / safeH - 0.5) * (W3_SIZE - 36);
}

export function worldToStateX(wx: number, mapW: number): number {
  const safeW = mapW > 0 ? mapW : 1280;
  const n = wx / (W3_SIZE - 36) + 0.5;
  return Math.max(0, Math.min(safeW, Math.round(n * safeW * 10) / 10));
}

export function worldToStateY(wz: number, mapH: number): number {
  const safeH = mapH > 0 ? mapH : 720;
  const n = wz / (W3_SIZE - 36) + 0.5;
  return Math.max(0, Math.min(safeH, Math.round(n * safeH * 10) / 10));
}

export function stateRadiusToWorld(r: number, mapW: number): number {
  const safeW = mapW > 0 ? mapW : 1280;
  return (r / safeW) * (W3_SIZE - 36);
}

// ---------- Shared Smooth Heightfield (Rendering + Physics + Props) ----------

function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    val += amp * (smoothNoise(x * freq, z * freq, seed + i * 31) * 2 - 1);
    freq *= 2.05;
    amp *= 0.48;
  }
  return val;
}

export function riverCenterZ(x: number, seed: number): number {
  const phase = (seed % 97) * 0.1;
  return Math.sin(x * 0.013 + phase) * 44 + 22;
}

/** Distance from point (x,z) to nearest horizontal/vertical road segment. */
export function distToRoad(x: number, z: number, roads: W3RoadSegment[]): number {
  let best = 9999;
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const lenSq = dx * dx + dz * dz;
    let t = lenSq > 0 ? ((x - r.x1) * dx + (z - r.z1) * dz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = r.x1 + dx * t;
    const pz = r.z1 + dz * t;
    const d = Math.hypot(x - px, z - pz) - r.width * 0.5;
    if (d < best) best = d;
  }
  return best;
}

export function getMapRoads(mapId: RoyaleMapId): W3RoadSegment[] {
  const theme = ROYALE_MAPS[mapId] || ROYALE_MAPS.valley;
  const pts = theme.landmarks.map((l) => ({
    x: (l.nx - 0.5) * (W3_SIZE - 84),
    z: (l.ny - 0.5) * (W3_SIZE - 84),
  }));
  const roads: W3RoadSegment[] = [];
  // Main highway cross through center of giant 640x640 island
  roads.push({ x1: -W3_HALF + 20, z1: 0, x2: W3_HALF - 20, z2: 0, width: 11.5 });
  roads.push({ x1: 0, z1: -W3_HALF + 20, x2: 0, z2: W3_HALF - 20, width: 11.5 });
  // Ring highway connecting outer 6 landmarks
  for (let i = 1; i < pts.length; i++) {
    const next = i === pts.length - 1 ? 1 : i + 1;
    roads.push({
      x1: pts[i].x,
      z1: pts[i].z,
      x2: pts[next].x,
      z2: pts[next].z,
      width: 9.2,
    });
  }
  // Radial connector spokes so drivers can cut rapidly from center to compounds
  for (let i = 1; i < pts.length; i += 2) {
    roads.push({
      x1: pts[0].x,
      z1: pts[0].z,
      x2: pts[i].x,
      z2: pts[i].z,
      width: 8.2,
    });
  }
  return roads;
}

export function mapHasRiver(mapId: RoyaleMapId): boolean {
  return (
    mapId === 'valley' ||
    mapId === 'snow' ||
    mapId === 'caldera' ||
    mapId === 'jungle'
  );
}

/**
 * Deterministic ground elevation used identically by the 3D terrain mesh,
 * props, buildings, vehicles, players, bots, and projectiles so nothing floats or clips.
 */
export function groundHeightAt(
  x: number,
  z: number,
  mapId: RoyaleMapId,
  seed: number,
  includeBridge = true
): number {
  const theme = ROYALE_MAPS[mapId] || ROYALE_MAPS.valley;
  const rEdge = Math.max(Math.abs(x), Math.abs(z));
  const radial = Math.hypot(x, z);

  // Smooth natural island base terrain per biome
  let h: number;
  if (mapId === 'harbor') {
    h = 0.35 + fbm(x * 0.0085, z * 0.0085, seed) * 0.9;
  } else if (mapId === 'airfield') {
    // Broad flat concrete runway apron near center + gentle grassy hills around perimeter
    h = fbm(x * 0.009, z * 0.009, seed) * 4.5 + 1.3;
    const onMainStrip = Math.abs(z) < 34 && Math.abs(x) < 238;
    const onCrossStrip = Math.abs(x) < 26 && Math.abs(z) < 170;
    if (onMainStrip || onCrossStrip) {
      const dx = onMainStrip ? Math.max(0, Math.abs(z) - 22) / 12 : Math.max(0, Math.abs(x) - 16) / 10;
      const smooth = Math.min(1, dx);
      h = 1.1 + (h - 1.1) * smooth * smooth;
    }
  } else if (mapId === 'caldera') {
    // Dramatic obsidian basalt highlands + raised outer caldera rim
    const rimLift = Math.max(0, (radial - 185) / 115) * 9.5;
    h = fbm(x * 0.0095, z * 0.0095, seed) * 8.2 + 2.2 + rimLift;
  } else if (mapId === 'jungle') {
    // Lush rolling delta with mossy ancient ruins plateaus
    h = fbm(x * 0.011, z * 0.011, seed) * 5.2 + 1.25;
  } else if (mapId === 'dunes') {
    const dune = Math.sin(x * 0.022 + z * 0.015 + seed * 0.01) * 3.2;
    h = dune + fbm(x * 0.0095, z * 0.0095, seed) * 5.4 + 1.6;
  } else if (mapId === 'snow') {
    h = fbm(x * 0.01, z * 0.01, seed) * 8.8 + 2.3;
  } else {
    h = fbm(x * 0.0095, z * 0.0095, seed) * 7.2 + 1.6;
  }

  // Gently flatten landmark compound pads so buildings sit solidly flush
  for (let i = 0; i < theme.landmarks.length; i++) {
    const lm = theme.landmarks[i];
    const lx = (lm.nx - 0.5) * (W3_SIZE - 84);
    const lz = (lm.ny - 0.5) * (W3_SIZE - 84);
    const d = Math.hypot(x - lx, z - lz);
    const padR = i === 0 ? 44 : 34;
    if (d < padR + 24) {
      const t = Math.max(0, Math.min(1, (d - padR) / 24));
      const smooth = t * t * (3 - 2 * t);
      const target =
        mapId === 'harbor'
          ? 0.35
          : mapId === 'airfield'
          ? 1.1
          : mapId === 'caldera'
          ? 2.1
          : i === 0
          ? 1.5
          : 1.1;
      h = target + (h - target) * smooth;
    }
  }

  // Smooth river / lava channel cutting across Valley, Snow, Caldera & Jungle maps
  if (mapHasRiver(mapId)) {
    const rz = riverCenterZ(x, seed);
    const dRiver = Math.abs(z - rz);
    if (dRiver < 19) {
      const t = Math.max(0, Math.min(1, (dRiver - 8.0) / 11.0));
      const smooth = t * t * (3 - 2 * t);
      const riverBed = W3_WATER_LEVEL - 2.3;
      h = riverBed + (h - riverBed) * smooth;
    }
    // Wide reinforced bridges for infantry & vehicles across main crossings
    if (
      includeBridge &&
      dRiver < 16 &&
      (Math.abs(x) < 6.8 || Math.abs(x + 170) < 5.5 || Math.abs(x - 170) < 5.5)
    ) {
      return 1.35;
    }
  }

  // Desert Oasis depression on Dunes
  if (mapId === 'dunes') {
    const ox = -138;
    const oz = -132;
    const dOasis = Math.hypot(x - ox, z - oz);
    if (dOasis < 36) {
      const t = Math.max(0, Math.min(1, (dOasis - 15) / 21));
      const smooth = t * t * (3 - 2 * t);
      h = W3_WATER_LEVEL - 1.3 + (h - (W3_WATER_LEVEL - 1.3)) * smooth;
    }
  }

  // Keep playable 640x640 island nicely above water, sloping into sea outside ±308 units
  if (rEdge > W3_HALF - 12) {
    const out = Math.min(1, (rEdge - (W3_HALF - 12)) / 42);
    const smooth = out * out * (3 - 2 * out);
    h = h * (1 - smooth) + (W3_WATER_LEVEL - 3.8) * smooth;
  } else if (radial < 290 && mapId !== 'dunes' && !mapHasRiver(mapId)) {
    h = Math.max(0.15, h);
  }

  return h;
}

// ---------- Deterministic Expansive 3D Layout Generator ----------

export function generate3DWorldLayout(seed: number, mapId: RoyaleMapId): W3WorldLayout {
  const theme = ROYALE_MAPS[mapId] || ROYALE_MAPS.valley;
  const rng = mulberry32Local(seed + mapId.charCodeAt(0) * 137 + 19);
  const roads = getMapRoads(mapId);
  const hasRiver = mapHasRiver(mapId);

  const landmarks: W3Landmark[] = theme.landmarks.map((l) => ({
    x: (l.nx - 0.5) * (W3_SIZE - 84),
    z: (l.ny - 0.5) * (W3_SIZE - 84),
    en: l.en,
    bn: l.bn,
  }));

  const buildings: W3Building[] = [];
  const containers: W3Container[] = [];
  const towers: W3Watchtower[] = [];
  const crates: W3Crate[] = [];
  const rocks: W3Rock[] = [];
  const trees: W3Tree[] = [];
  const sandbags: W3Sandbag[] = [];
  const colliders: W3Collider[] = [];
  const bridges: W3Bridge[] = [];

  const footprints: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];

  const pushCollider = (c: W3Collider) => {
    colliders.push(c);
  };

  const pushFootprint = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    footprints.push({ minX, maxX, minZ, maxZ });
  };

  /** Emit hollow walk-in (or drive-through for wide hangars!) building colliders. */
  const addBuildingColliders = (b: W3Building, baseY: number) => {
    const wallT = 0.46;
    const doorHalf =
      b.w >= 20 ? Math.min(4.2, b.w * 0.22) : Math.min(1.45, Math.max(1.15, b.w * 0.16));
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;
    const wallTop = baseY + b.h;
    const floorTop = baseY + 0.08;

    pushFootprint(minX, maxX, minZ, maxZ);

    pushCollider({
      id: `${b.id}_floor`,
      minX,
      maxX,
      minZ,
      maxZ,
      baseY: baseY - 1.2,
      topY: floorTop,
      kind: 'building',
    });

    pushCollider({
      id: `${b.id}_wL`,
      minX,
      maxX: minX + wallT,
      minZ,
      maxZ,
      baseY,
      topY: wallTop,
      kind: 'building',
    });
    pushCollider({
      id: `${b.id}_wR`,
      minX: maxX - wallT,
      maxX,
      minZ,
      maxZ,
      baseY,
      topY: wallTop,
      kind: 'building',
    });

    pushCollider({
      id: `${b.id}_wFL`,
      minX,
      maxX: b.x - doorHalf,
      minZ: maxZ - wallT,
      maxZ,
      baseY,
      topY: wallTop,
      kind: 'building',
    });
    pushCollider({
      id: `${b.id}_wFR`,
      minX: b.x + doorHalf,
      maxX,
      minZ: maxZ - wallT,
      maxZ,
      baseY,
      topY: wallTop,
      kind: 'building',
    });

    if (b.backDoor) {
      pushCollider({
        id: `${b.id}_wBL`,
        minX,
        maxX: b.x - doorHalf,
        minZ,
        maxZ: minZ + wallT,
        baseY,
        topY: wallTop,
        kind: 'building',
      });
      pushCollider({
        id: `${b.id}_wBR`,
        minX: b.x + doorHalf,
        maxX,
        minZ,
        maxZ: minZ + wallT,
        baseY,
        topY: wallTop,
        kind: 'building',
      });
    } else {
      pushCollider({
        id: `${b.id}_wB`,
        minX,
        maxX,
        minZ,
        maxZ: minZ + wallT,
        baseY,
        topY: wallTop,
        kind: 'building',
      });
    }

    pushCollider({
      id: `${b.id}_roof`,
      minX: minX - 0.2,
      maxX: maxX + 0.2,
      minZ: minZ - 0.2,
      maxZ: maxZ + 0.2,
      baseY: wallTop - 0.15,
      topY: wallTop + 0.45,
      kind: 'building',
    });
  };

  /** Emit walk-through shipping container colliders (open tunnel or one-end open). */
  const addContainerColliders = (ct: W3Container, baseY: number) => {
    const wallT = 0.28;
    const minX = ct.x - ct.w / 2;
    const maxX = ct.x + ct.w / 2;
    const minZ = ct.z - ct.d / 2;
    const maxZ = ct.z + ct.d / 2;
    const topY = baseY + ct.h;

    pushFootprint(minX, maxX, minZ, maxZ);

    if (ct.openEnds === 'closed') {
      pushCollider({
        id: ct.id,
        minX,
        maxX,
        minZ,
        maxZ,
        baseY,
        topY,
        kind: 'container',
      });
      return;
    }

    pushCollider({
      id: `${ct.id}_floor`,
      minX,
      maxX,
      minZ,
      maxZ,
      baseY: baseY - 0.8,
      topY: baseY + 0.14,
      kind: 'container',
    });

    if (ct.rot90) {
      pushCollider({
        id: `${ct.id}_sL`,
        minX,
        maxX: minX + wallT,
        minZ,
        maxZ,
        baseY,
        topY,
        kind: 'container',
      });
      pushCollider({
        id: `${ct.id}_sR`,
        minX: maxX - wallT,
        maxX,
        minZ,
        maxZ,
        baseY,
        topY,
        kind: 'container',
      });
      if (ct.openEnds === 'front') {
        pushCollider({
          id: `${ct.id}_back`,
          minX,
          maxX,
          minZ,
          maxZ: minZ + wallT,
          baseY,
          topY,
          kind: 'container',
        });
      }
    } else {
      pushCollider({
        id: `${ct.id}_sT`,
        minX,
        maxX,
        minZ,
        maxZ: minZ + wallT,
        baseY,
        topY,
        kind: 'container',
      });
      pushCollider({
        id: `${ct.id}_sB`,
        minX,
        maxX,
        minZ: maxZ - wallT,
        maxZ,
        baseY,
        topY,
        kind: 'container',
      });
      if (ct.openEnds === 'front') {
        pushCollider({
          id: `${ct.id}_back`,
          minX,
          maxX: minX + wallT,
          minZ,
          maxZ,
          baseY,
          topY,
          kind: 'container',
        });
      }
    }

    pushCollider({
      id: `${ct.id}_roof`,
      minX,
      maxX,
      minZ,
      maxZ,
      baseY: topY - 0.14,
      topY: topY + 0.1,
      kind: 'container',
    });
  };

  const overlapsCollider = (x: number, z: number, hw: number, hd: number, pad = 2.8): boolean => {
    for (let i = 0; i < footprints.length; i++) {
      const f = footprints[i];
      if (
        x - hw - pad < f.maxX &&
        x + hw + pad > f.minX &&
        z - hd - pad < f.maxZ &&
        z + hd + pad > f.minZ
      ) {
        return true;
      }
    }
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        x - hw - pad < c.maxX &&
        x + hw + pad > c.minX &&
        z - hd - pad < c.maxZ &&
        z + hd + pad > c.minZ
      ) {
        return true;
      }
    }
    return false;
  };

  const isInWater = (x: number, z: number): boolean => {
    if (Math.abs(x) > W3_HALF - 18 || Math.abs(z) > W3_HALF - 18) return true;
    const h = groundHeightAt(x, z, mapId, seed, false);
    return h < W3_WATER_LEVEL + 0.55;
  };

  // Bridges across river
  if (hasRiver) {
    const bridgeXs = [0, -170, 170];
    for (const bx of bridgeXs) {
      bridges.push({
        x: bx,
        z: riverCenterZ(bx, seed),
        w: bx === 0 ? 13.6 : 11.0,
        d: 32,
        deckY: 1.35,
      });
    }
  }

  // Architecture color palette per biome
  const buildingTints =
    mapId === 'harbor'
      ? [0x334155, 0x1e293b, 0x3f4e63, 0x2c3b4f]
      : mapId === 'airfield'
      ? [0x4b5563, 0x374151, 0x64748b, 0x52525b]
      : mapId === 'caldera'
      ? [0x3a2e2c, 0x4b3832, 0x292524, 0x573b30]
      : mapId === 'jungle'
      ? [0x78716c, 0x6b705c, 0x847a68, 0x5c6b54]
      : mapId === 'dunes'
      ? [0xc29563, 0xb0804f, 0xd4ab78, 0x9c6e42]
      : mapId === 'snow'
      ? [0x8b9db0, 0x6c7f94, 0x9fb2c5, 0x56697d]
      : [0xb9afa0, 0x8f998c, 0xc9b99e, 0x7c8679];

  const containerColors =
    mapId === 'harbor'
      ? [0x0284c7, 0xea580c, 0x059669, 0x475569, 0xb91c1c, 0xd97706]
      : mapId === 'airfield'
      ? [0x3f6212, 0x475569, 0xb45309, 0x1e293b]
      : mapId === 'caldera'
      ? [0x44403c, 0x9a3412, 0x57534e, 0xb91c1c]
      : [0x334155, 0x0f766e, 0x9a3412, 0x3f6212];

  // 1. Place rich Landmark Compounds (2-3 enterable buildings + watchtowers + sandbags + crates)
  landmarks.forEach((lm, idx) => {
    const isCenter = idx === 0;
    const baseY = groundHeightAt(lm.x, lm.z, mapId, seed, false);

    if (isCenter) {
      if (mapId === 'airfield') {
        // Massive Central Drive-Through Military Hangar!
        const hangar: W3Building = {
          id: `lm_main_${idx}`,
          x: lm.x,
          z: lm.z - 22,
          w: 24,
          d: 15,
          h: 8.2,
          rotY: 0,
          style: 'hangar',
          roofStyle: 'arch',
          tint: buildingTints[0],
          backDoor: true,
        };
        buildings.push(hangar);
        addBuildingColliders(hangar, groundHeightAt(hangar.x, hangar.z, mapId, seed, false));
      } else if (mapId === 'harbor') {
        const bObj: W3Building = {
          id: `lm_main_${idx}`,
          x: lm.x,
          z: lm.z - 16,
          w: 20,
          d: 12.5,
          h: 6.8,
          rotY: 0,
          style: 'warehouse',
          roofStyle: 'flat',
          tint: buildingTints[0],
          backDoor: true,
        };
        buildings.push(bObj);
        addBuildingColliders(bObj, baseY);
      } else {
        const bObj: W3Building = {
          id: `lm_main_${idx}`,
          x: lm.x,
          z: lm.z - 15,
          w: 16,
          d: 11.5,
          h: mapId === 'snow' || mapId === 'caldera' ? 6.8 : 6.0,
          rotY: 0,
          style:
            mapId === 'dunes' || mapId === 'jungle'
              ? 'ruin'
              : mapId === 'snow' || mapId === 'caldera'
              ? 'bunker'
              : 'depot',
          roofStyle: mapId === 'valley' || mapId === 'jungle' ? 'gable' : 'parapet',
          tint: buildingTints[0],
          backDoor: true,
        };
        buildings.push(bObj);
        addBuildingColliders(bObj, baseY);
      }

      // Guard watchtower on center plaza corner
      const tx = lm.x + 24;
      const tz = lm.z + 18;
      const ty = groundHeightAt(tx, tz, mapId, seed, false);
      towers.push({ id: `tower_c`, x: tx, z: tz, h: 9.6 });
      pushCollider({
        id: 'tower_c',
        minX: tx - 2.1,
        maxX: tx + 2.1,
        minZ: tz - 2.1,
        maxZ: tz + 2.1,
        baseY: ty,
        topY: ty + 9.6,
        kind: 'tower',
      });

      sandbags.push(
        { x: lm.x - 16, z: lm.z + 12, len: 7.5, rotY: 0.25 },
        { x: lm.x + 14, z: lm.z + 21, len: 7.5, rotY: -0.2 }
      );
    } else {
      // Outer compounds (2 buildings each across 6 outer landmarks!)
      const bCount = 2;
      for (let b = 0; b < bCount; b++) {
        const ang = b * Math.PI + rng() * 0.7;
        const dist = 16 + rng() * 10;
        const bx = lm.x + Math.cos(ang) * dist;
        const bz = lm.z + Math.sin(ang) * dist;
        if (isInWater(bx, bz) || distToRoad(bx, bz, roads) < 3.5) continue;
        const isHangar = mapId === 'airfield' && b === 0 && idx % 2 === 1;
        const w = isHangar ? 21 : 10 + rng() * 5;
        const d = isHangar ? 13 : 8 + rng() * 4.2;
        const h = isHangar ? 7.6 : 5.0 + rng() * 2.0;
        if (overlapsCollider(bx, bz, w / 2, d / 2, 4.0)) continue;
        const by = groundHeightAt(bx, bz, mapId, seed, false);
        const bObj: W3Building = {
          id: `lm_${idx}_b_${b}`,
          x: bx,
          z: bz,
          w,
          d,
          h,
          rotY: 0,
          style: isHangar
            ? 'hangar'
            : mapId === 'dunes' || mapId === 'jungle'
            ? 'ruin'
            : mapId === 'snow' || mapId === 'caldera'
            ? 'bunker'
            : mapId === 'harbor' || mapId === 'airfield'
            ? 'warehouse'
            : 'house',
          roofStyle: isHangar
            ? 'arch'
            : mapId === 'valley' || mapId === 'jungle'
            ? b === 0
              ? 'gable'
              : 'flat'
            : 'parapet',
          tint: buildingTints[(idx + b) % buildingTints.length],
          backDoor: w > 11,
        };
        buildings.push(bObj);
        addBuildingColliders(bObj, by);
      }

      // Watchtower on 4 of the outer landmarks
      if (idx === 1 || idx === 2 || idx === 4 || idx === 5) {
        const tx = lm.x + (idx % 2 === 0 ? 22 : -22);
        const tz = lm.z + (idx < 3 ? 20 : -19);
        if (!isInWater(tx, tz) && !overlapsCollider(tx, tz, 2.5, 2.5, 2.5)) {
          const ty = groundHeightAt(tx, tz, mapId, seed, false);
          towers.push({ id: `tower_${idx}`, x: tx, z: tz, h: 9.0 });
          pushCollider({
            id: `tower_${idx}`,
            minX: tx - 2.0,
            maxX: tx + 2.0,
            minZ: tz - 2.0,
            maxZ: tz + 2.0,
            baseY: ty,
            topY: ty + 9.0,
            kind: 'tower',
          });
        }
      }
    }

    // Supply crates around each compound
    for (let k = 0; k < 4; k++) {
      const a = rng() * Math.PI * 2;
      const dist = 10 + rng() * 18;
      const cx = lm.x + Math.cos(a) * dist;
      const cz = lm.z + Math.sin(a) * dist;
      if (isInWater(cx, cz) || overlapsCollider(cx, cz, 1.5, 1.5, 2.0)) continue;
      const s = 1.65 + rng() * 0.85;
      const h = 1.5 + rng() * 0.7;
      const cy = groundHeightAt(cx, cz, mapId, seed, false);
      crates.push({ id: `crate_lm_${idx}_${k}`, x: cx, z: cz, s, h });
      pushCollider({
        id: `crate_lm_${idx}_${k}`,
        minX: cx - s / 2,
        maxX: cx + s / 2,
        minZ: cz - s / 2,
        maxZ: cz + s / 2,
        baseY: cy,
        topY: cy + h,
        kind: 'crate',
      });
    }
  });

  // 2. Shipping Containers across harbors, airfields & roadsides
  const containerTarget = mapId === 'harbor' ? 36 : mapId === 'airfield' ? 22 : 16;
  for (let i = 0; i < containerTarget * 3 && containers.length < containerTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 70);
    const z = (rng() - 0.5) * (W3_SIZE - 70);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 4.5) continue;
    const rot90 = rng() > 0.5;
    const w = rot90 ? 3.5 : 8.8;
    const d = rot90 ? 8.8 : 3.5;
    const h = 3.4;
    if (overlapsCollider(x, z, w / 2, d / 2, 3.2)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    const roll = rng();
    const openEnds: W3Container['openEnds'] =
      roll < 0.55 ? 'both' : roll < 0.85 ? 'front' : 'closed';
    const ctObj: W3Container = {
      id: `ct_${i}`,
      x,
      z,
      w,
      d,
      h,
      rot90,
      openEnds,
      color: containerColors[Math.floor(rng() * containerColors.length)],
    };
    containers.push(ctObj);
    addContainerColliders(ctObj, y);
  }

  // 3. Extra Wilderness Outpost Houses across the 640x640 island (all enterable!)
  const extraBuildings = mapId === 'harbor' ? 8 : 11;
  for (let i = 0; i < 65 && buildings.length < 13 + extraBuildings; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 90);
    const z = (rng() - 0.5) * (W3_SIZE - 90);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 6.0) continue;
    const w = 8.8 + rng() * 4.8;
    const d = 7.4 + rng() * 4.0;
    const h = 4.9 + rng() * 1.9;
    if (overlapsCollider(x, z, w / 2, d / 2, 9.0)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    const bObj: W3Building = {
      id: `outpost_${i}`,
      x,
      z,
      w,
      d,
      h,
      rotY: 0,
      style:
        mapId === 'dunes' || mapId === 'jungle'
          ? 'ruin'
          : mapId === 'snow' || mapId === 'caldera'
          ? 'bunker'
          : 'house',
      roofStyle: mapId === 'valley' || mapId === 'jungle' ? 'gable' : 'parapet',
      tint: buildingTints[Math.floor(rng() * buildingTints.length)],
      backDoor: w > 10.5,
    };
    buildings.push(bObj);
    addBuildingColliders(bObj, y);
  }

  // 4. Scattered Cover Crates
  for (let i = 0; i < 75 && crates.length < 52; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 64);
    const z = (rng() - 0.5) * (W3_SIZE - 64);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 2.4) continue;
    const s = 1.65 + rng() * 1.1;
    const h = 1.45 + rng() * 1.0;
    if (overlapsCollider(x, z, s / 2, s / 2, 3.0)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    crates.push({ id: `crate_${i}`, x, z, s, h });
    pushCollider({
      id: `crate_${i}`,
      minX: x - s / 2,
      maxX: x + s / 2,
      minZ: z - s / 2,
      maxZ: z + s / 2,
      baseY: y,
      topY: y + h,
      kind: 'crate',
    });
  }

  // 5. Large Natural Boulders / Cover Rocks
  const rockTarget =
    mapId === 'caldera' ? 78 : mapId === 'dunes' ? 68 : mapId === 'harbor' || mapId === 'airfield' ? 32 : 58;
  for (let i = 0; i < rockTarget * 3 && rocks.length < rockTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 48);
    const z = (rng() - 0.5) * (W3_SIZE - 48);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 3.0) continue;
    const rx = 2.0 + rng() * 3.1;
    const rz = 2.0 + rng() * 2.9;
    const ry = 1.5 + rng() * 2.8;
    if (overlapsCollider(x, z, rx * 0.85, rz * 0.85, 2.8)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    rocks.push({ id: `rk_${i}`, x, z, rx, ry, rz, rotY: rng() * Math.PI * 2 });
    pushCollider({
      id: `rk_${i}`,
      minX: x - rx * 0.78,
      maxX: x + rx * 0.78,
      minZ: z - rz * 0.78,
      maxZ: z + rz * 0.78,
      baseY: y,
      topY: y + ry * 0.9,
      kind: 'rock',
    });
  }

  // 6. Dense Forests / Palms / Pines / Deadwood across the giant island (instanced = 3 draw calls!)
  const treeTarget =
    mapId === 'valley' || mapId === 'jungle'
      ? 310
      : mapId === 'snow'
      ? 240
      : mapId === 'dunes' || mapId === 'caldera' || mapId === 'airfield'
      ? 88
      : 60;
  for (let i = 0; i < treeTarget * 3 && trees.length < treeTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 36);
    const z = (rng() - 0.5) * (W3_SIZE - 36);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 3.4) continue;
    if (overlapsCollider(x, z, 1.4, 1.4, 2.0)) continue;
    if (mapId === 'airfield' && Math.abs(z) < 42 && Math.abs(x) < 245) continue;
    if (mapId === 'dunes' && Math.hypot(x + 138, z + 132) > 76 && rng() > 0.25) continue;
    trees.push({
      x,
      z,
      scale: 0.8 + rng() * 0.62,
      rotY: rng() * Math.PI * 2,
      tintShift: rng(),
    });
  }

  return {
    mapId,
    seed,
    landmarks,
    roads,
    bridges,
    buildings,
    containers,
    towers,
    crates,
    rocks,
    trees,
    sandbags,
    colliders,
    hasRiver,
  };
}

/** Deterministic roadside & compound vehicle spawns across the 640x640 island (clear of buildings & water). */
export function getVehicleSpawnCandidates(seed: number, mapId: RoyaleMapId): W3VehicleSpawn[] {
  const layout = generate3DWorldLayout(seed, mapId);
  const rng = mulberry32Local(seed + 881);
  const kinds: W3VehicleKind[] = [
    'jeep',
    'coupe',
    'buggy',
    'jeep',
    'buggy',
    'coupe',
    'jeep',
    'buggy',
    'coupe',
    'jeep',
  ];
  const spawns: W3VehicleSpawn[] = [];

  // Place vehicles cleanly near highways and outside landmark compounds
  for (let i = 0; i < kinds.length; i++) {
    let vx = 0;
    let vz = 0;
    let rotY = 0;
    for (let attempt = 0; attempt < 40; attempt++) {
      const road = layout.roads[(i + attempt) % layout.roads.length];
      const t = 0.22 + rng() * 0.56;
      const side = attempt % 2 === 0 ? 1 : -1;
      const rx = road.x1 + (road.x2 - road.x1) * t;
      const rz = road.z1 + (road.z2 - road.z1) * t;
      const ang = Math.atan2(road.x2 - road.x1, road.z2 - road.z1);
      // Offset onto shoulder so vehicle sits cleanly along roadside
      const candX = rx + Math.cos(ang) * side * 3.8;
      const candZ = rz - Math.sin(ang) * side * 3.8;
      if (Math.abs(candX) > W3_HALF - 28 || Math.abs(candZ) > W3_HALF - 28) continue;
      const h = groundHeightAt(candX, candZ, mapId, seed, true);
      if (h < W3_WATER_LEVEL + 0.65) continue;

      let blocked = false;
      for (const c of layout.colliders) {
        if (c.kind === 'building' && c.id.endsWith('_floor')) continue;
        if (c.id.endsWith('_roof')) continue;
        if (
          candX > c.minX - 3.6 &&
          candX < c.maxX + 3.6 &&
          candZ > c.minZ - 3.6 &&
          candZ < c.maxZ + 3.6
        ) {
          blocked = true;
          break;
        }
      }
      if (!blocked && spawns.some((s) => Math.hypot(s.x - candX, s.z - candZ) < 28)) {
        blocked = true;
      }
      if (!blocked) {
        vx = candX;
        vz = candZ;
        rotY = ang + (attempt % 2 === 0 ? 0 : Math.PI);
        break;
      }
    }
    spawns.push({
      id: `veh_${i + 1}`,
      kind: kinds[i],
      x: vx,
      z: vz,
      rotY,
    });
  }
  return spawns;
}

/** Smooth circle vs AABB resolution on X/Z plane with height awareness so players can jump onto crates! */
export function resolvePlayerColliders(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: W3Collider[]
): { x: number; z: number; floorY: number } {
  let nx = Math.max(-W3_HALF + 12, Math.min(W3_HALF - 12, x));
  let nz = Math.max(-W3_HALF + 12, Math.min(W3_HALF - 12, z));
  let floorY = -999;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (y >= c.topY - 0.65) {
      if (
        nx > c.minX - radius * 0.45 &&
        nx < c.maxX + radius * 0.45 &&
        nz > c.minZ - radius * 0.45 &&
        nz < c.maxZ + radius * 0.45
      ) {
        if (c.topY > floorY) floorY = c.topY;
      }
      continue;
    }
    if (y + W3_PLAYER_HEIGHT < c.baseY) continue;

    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq === 0) {
        const left = nx - c.minX;
        const right = c.maxX - nx;
        const top = nz - c.minZ;
        const bottom = c.maxZ - nz;
        const m = Math.min(left, right, top, bottom);
        if (m === left) nx = c.minX - radius;
        else if (m === right) nx = c.maxX + radius;
        else if (m === top) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }
  }

  return { x: nx, z: nz, floorY };
}

export function pointHitsCollider3D(
  x: number,
  y: number,
  z: number,
  colliders: W3Collider[]
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x >= c.minX &&
      x <= c.maxX &&
      z >= c.minZ &&
      z <= c.maxZ &&
      y >= c.baseY - 0.35 &&
      y <= c.topY
    ) {
      return true;
    }
  }
  return false;
}

/** Returns ceiling world Y if player is inside an enterable building or open container (for smooth indoor camera). */
export function getIndoorCeilingY(
  x: number,
  y: number,
  z: number,
  layout: W3WorldLayout
): number | null {
  for (let i = 0; i < layout.buildings.length; i++) {
    const b = layout.buildings[i];
    if (Math.abs(x - b.x) < b.w * 0.5 && Math.abs(z - b.z) < b.d * 0.5) {
      const by = groundHeightAt(b.x, b.z, layout.mapId, layout.seed, false);
      if (y >= by - 0.5 && y < by + b.h - 0.25) {
        return by + b.h - 0.35;
      }
    }
  }
  for (let i = 0; i < layout.containers.length; i++) {
    const ct = layout.containers[i];
    if (ct.openEnds === 'closed') continue;
    if (Math.abs(x - ct.x) < ct.w * 0.5 && Math.abs(z - ct.z) < ct.d * 0.5) {
      const cy = groundHeightAt(ct.x, ct.z, layout.mapId, layout.seed, false);
      if (y >= cy - 0.5 && y < cy + ct.h - 0.2) {
        return cy + ct.h - 0.28;
      }
    }
  }
  return null;
}

/** Deterministic indoor building & open container loot coordinates in 3D world space. */
export function getIndoorLootCandidates(
  seed: number,
  mapId: RoyaleMapId
): Array<{ wx: number; wz: number; source: 'building' | 'container' }> {
  const layout = generate3DWorldLayout(seed, mapId);
  const spots: Array<{ wx: number; wz: number; source: 'building' | 'container' }> = [];

  for (let i = 0; i < layout.buildings.length; i++) {
    const b = layout.buildings[i];
    spots.push({ wx: b.x - b.w * 0.14, wz: b.z + b.d * 0.05, source: 'building' });
    if (b.w >= 11) {
      spots.push({ wx: b.x + b.w * 0.18, wz: b.z - b.d * 0.1, source: 'building' });
    }
  }

  for (let i = 0; i < layout.containers.length; i++) {
    const ct = layout.containers[i];
    if (ct.openEnds === 'closed') continue;
    spots.push({ wx: ct.x, wz: ct.z, source: 'container' });
  }

  return spots;
}
