import type { RoyaleMapId } from '../anomahRoyale/maps';
import { ROYALE_MAPS } from '../anomahRoyale/maps';
import { mulberry32 } from '../miniRoyale/types';

/** Playable 3D island dimensions (centered at X=0, Z=0 spanning [-160, +160]). */
export const W3_SIZE = 320;
export const W3_HALF = W3_SIZE / 2;
/** Extended terrain skirt / ocean extends out to horizon so there is never an empty void. */
export const W3_OCEAN_SIZE = 1100;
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
  style: 'depot' | 'house' | 'bunker' | 'ruin' | 'warehouse';
  roofStyle: 'flat' | 'gable' | 'parapet';
  tint: number;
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
  return (sx / safeW - 0.5) * (W3_SIZE - 26);
}

export function stateToWorldZ(sy: number, mapH: number): number {
  const safeH = mapH > 0 ? mapH : 720;
  return (sy / safeH - 0.5) * (W3_SIZE - 26);
}

export function worldToStateX(wx: number, mapW: number): number {
  const safeW = mapW > 0 ? mapW : 1280;
  const n = wx / (W3_SIZE - 26) + 0.5;
  return Math.max(0, Math.min(safeW, Math.round(n * safeW * 10) / 10));
}

export function worldToStateY(wz: number, mapH: number): number {
  const safeH = mapH > 0 ? mapH : 720;
  const n = wz / (W3_SIZE - 26) + 0.5;
  return Math.max(0, Math.min(safeH, Math.round(n * safeH * 10) / 10));
}

export function stateRadiusToWorld(r: number, mapW: number): number {
  const safeW = mapW > 0 ? mapW : 1280;
  return (r / safeW) * (W3_SIZE - 26);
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
  return Math.sin(x * 0.022 + phase) * 24 + 14;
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
    x: (l.nx - 0.5) * (W3_SIZE - 56),
    z: (l.ny - 0.5) * (W3_SIZE - 56),
  }));
  const roads: W3RoadSegment[] = [];
  // Main highway cross through center landmark
  roads.push({ x1: -W3_HALF + 8, z1: 0, x2: W3_HALF - 8, z2: 0, width: 9.5 });
  roads.push({ x1: 0, z1: -W3_HALF + 8, x2: 0, z2: W3_HALF - 8, width: 9.5 });
  // Ring road connecting outer landmarks
  for (let i = 1; i < pts.length; i++) {
    const next = i === pts.length - 1 ? 1 : i + 1;
    roads.push({
      x1: pts[i].x,
      z1: pts[i].z,
      x2: pts[next].x,
      z2: pts[next].z,
      width: 7.2,
    });
  }
  return roads;
}

export function mapHasRiver(mapId: RoyaleMapId): boolean {
  return mapId === 'valley' || mapId === 'snow';
}

/**
 * Deterministic ground elevation used identically by the 3D terrain mesh,
 * props, buildings, players, bots, and projectiles so nothing floats or clips.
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

  // Smooth natural island base terrain
  let h: number;
  if (mapId === 'harbor') {
    // Mostly flat concrete dockyard with outer elevated perimeter
    h = 0.25 + fbm(x * 0.011, z * 0.011, seed) * 0.7;
  } else if (mapId === 'dunes') {
    // Sweeping desert sand dunes
    const dune = Math.sin(x * 0.032 + z * 0.02 + seed * 0.01) * 2.4;
    h = dune + fbm(x * 0.012, z * 0.012, seed) * 4.8 + 1.4;
  } else if (mapId === 'snow') {
    // Glacial rolling ridges
    h = fbm(x * 0.013, z * 0.013, seed) * 7.8 + 2.1;
  } else {
    // Lush green valley rolling hills
    h = fbm(x * 0.0125, z * 0.0125, seed) * 6.4 + 1.5;
  }

  // Gently flatten landmark compound pads so buildings sit solidly flush
  for (let i = 0; i < theme.landmarks.length; i++) {
    const lm = theme.landmarks[i];
    const lx = (lm.nx - 0.5) * (W3_SIZE - 56);
    const lz = (lm.ny - 0.5) * (W3_SIZE - 56);
    const d = Math.hypot(x - lx, z - lz);
    const padR = i === 0 ? 28 : 22;
    if (d < padR + 18) {
      const t = Math.max(0, Math.min(1, (d - padR) / 18));
      const smooth = t * t * (3 - 2 * t);
      const target = mapId === 'harbor' ? 0.3 : i === 0 ? 1.4 : 1.0;
      h = target + (h - target) * smooth;
    }
  }

  // Smooth river channel cutting across Valley & Snow maps
  if (mapHasRiver(mapId)) {
    const rz = riverCenterZ(x, seed);
    const dRiver = Math.abs(z - rz);
    if (dRiver < 16) {
      const t = Math.max(0, Math.min(1, (dRiver - 6.5) / 9.5));
      const smooth = t * t * (3 - 2 * t);
      const riverBed = W3_WATER_LEVEL - 2.1;
      h = riverBed + (h - riverBed) * smooth;
    }
    // Bridge deck over the river on main N-S road (x near 0) & E-W crossings
    if (includeBridge && dRiver < 14 && (Math.abs(x) < 5.6 || Math.abs(x + 86) < 4.5 || Math.abs(x - 86) < 4.5)) {
      return 1.25;
    }
  }

  // Desert Oasis depression
  if (mapId === 'dunes') {
    const ox = -68;
    const oz = -66;
    const dOasis = Math.hypot(x - ox, z - oz);
    if (dOasis < 26) {
      const t = Math.max(0, Math.min(1, (dOasis - 11) / 15));
      const smooth = t * t * (3 - 2 * t);
      h = W3_WATER_LEVEL - 1.2 + (h - (W3_WATER_LEVEL - 1.2)) * smooth;
    }
  }

  // Keep playable island nicely above water, sloping gracefully into sea outside 156 units
  if (rEdge > W3_HALF - 6) {
    const out = Math.min(1, (rEdge - (W3_HALF - 6)) / 32);
    const smooth = out * out * (3 - 2 * out);
    h = h * (1 - smooth) + (W3_WATER_LEVEL - 3.6) * smooth;
  } else if (radial < 140 && mapId !== 'dunes' && !mapHasRiver(mapId)) {
    h = Math.max(0.1, h);
  }

  return h;
}

// ---------- Deterministic Expansive 3D Layout Generator ----------

export function generate3DWorldLayout(seed: number, mapId: RoyaleMapId): W3WorldLayout {
  const theme = ROYALE_MAPS[mapId] || ROYALE_MAPS.valley;
  const rng = mulberry32(seed + mapId.charCodeAt(0) * 137 + 19);
  const roads = getMapRoads(mapId);
  const hasRiver = mapHasRiver(mapId);

  const landmarks: W3Landmark[] = theme.landmarks.map((l) => ({
    x: (l.nx - 0.5) * (W3_SIZE - 56),
    z: (l.ny - 0.5) * (W3_SIZE - 56),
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

  const pushCollider = (c: W3Collider) => {
    colliders.push(c);
  };

  const overlapsCollider = (x: number, z: number, hw: number, hd: number, pad = 2.6): boolean => {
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
    if (Math.abs(x) > W3_HALF - 12 || Math.abs(z) > W3_HALF - 12) return true;
    const h = groundHeightAt(x, z, mapId, seed, false);
    return h < W3_WATER_LEVEL + 0.45;
  };

  // Bridges across river
  if (hasRiver) {
    const bridgeXs = [0, -86, 86];
    for (const bx of bridgeXs) {
      bridges.push({
        x: bx,
        z: riverCenterZ(bx, seed),
        w: bx === 0 ? 11.4 : 8.6,
        d: 26,
        deckY: 1.25,
      });
    }
  }

  // Color palette per biome for architecture
  const buildingTints =
    mapId === 'harbor'
      ? [0x334155, 0x1e293b, 0x3f4e63, 0x2c3b4f]
      : mapId === 'dunes'
      ? [0xc29563, 0xb0804f, 0xd4ab78, 0x9c6e42]
      : mapId === 'snow'
      ? [0x8b9db0, 0x6c7f94, 0x9fb2c5, 0x56697d]
      : [0xb9afa0, 0x8f998c, 0xc9b99e, 0x7c8679];

  const containerColors =
    mapId === 'harbor'
      ? [0x0284c7, 0xea580c, 0x059669, 0x475569, 0xb91c1c, 0xd97706]
      : [0x334155, 0x0f766e, 0x9a3412, 0x3f6212];

  // 1. Place rich Landmark Compounds (buildings + containers + watchtowers + crates + sandbags)
  landmarks.forEach((lm, idx) => {
    const isCenter = idx === 0;
    const baseY = groundHeightAt(lm.x, lm.z, mapId, seed, false);

    // Center signature structure
    if (isCenter) {
      if (mapId === 'harbor') {
        const w = 18;
        const d = 10;
        const h = 6.2;
        buildings.push({
          id: `lm_main_${idx}`,
          x: lm.x,
          z: lm.z - 12,
          w,
          d,
          h,
          rotY: 0,
          style: 'warehouse',
          roofStyle: 'flat',
          tint: buildingTints[0],
        });
        pushCollider({
          id: `lm_main_${idx}`,
          minX: lm.x - w / 2,
          maxX: lm.x + w / 2,
          minZ: lm.z - 12 - d / 2,
          maxZ: lm.z - 12 + d / 2,
          baseY,
          topY: baseY + h,
          kind: 'building',
        });
      } else {
        const w = 14;
        const d = 10;
        const h = mapId === 'snow' ? 6.5 : 5.8;
        buildings.push({
          id: `lm_main_${idx}`,
          x: lm.x,
          z: lm.z - 11,
          w,
          d,
          h,
          rotY: 0,
          style: mapId === 'dunes' ? 'ruin' : mapId === 'snow' ? 'bunker' : 'depot',
          roofStyle: mapId === 'valley' ? 'gable' : 'parapet',
          tint: buildingTints[0],
        });
        pushCollider({
          id: `lm_main_${idx}`,
          minX: lm.x - w / 2,
          maxX: lm.x + w / 2,
          minZ: lm.z - 11 - d / 2,
          maxZ: lm.z - 11 + d / 2,
          baseY,
          topY: baseY + h,
          kind: 'building',
        });
      }

      // Guard watchtower on center plaza corner
      const tx = lm.x + 17;
      const tz = lm.z + 11;
      towers.push({ id: `tower_c`, x: tx, z: tz, h: 9.2 });
      pushCollider({
        id: 'tower_c',
        minX: tx - 2.1,
        maxX: tx + 2.1,
        minZ: tz - 2.1,
        maxZ: tz + 2.1,
        baseY: groundHeightAt(tx, tz, mapId, seed, false),
        topY: groundHeightAt(tx, tz, mapId, seed, false) + 9.2,
        kind: 'tower',
      });

      // Flanking cover sandbags & crates
      sandbags.push(
        { x: lm.x - 11, z: lm.z + 7, len: 6.5, rotY: 0.25 },
        { x: lm.x + 9, z: lm.z + 14, len: 6.5, rotY: -0.2 }
      );
    } else {
      // Outer compound buildings (2 per landmark!)
      const bCount = 2;
      for (let b = 0; b < bCount; b++) {
        const ang = (b * Math.PI) + rng() * 0.6;
        const dist = 12 + rng() * 6;
        const bx = lm.x + Math.cos(ang) * dist;
        const bz = lm.z + Math.sin(ang) * dist;
        if (isInWater(bx, bz)) continue;
        const w = 9 + rng() * 5;
        const d = 7 + rng() * 4;
        const h = 4.6 + rng() * 2.2;
        if (overlapsCollider(bx, bz, w / 2, d / 2, 3.5)) continue;
        const by = groundHeightAt(bx, bz, mapId, seed, false);
        buildings.push({
          id: `lm_${idx}_b_${b}`,
          x: bx,
          z: bz,
          w,
          d,
          h,
          rotY: 0,
          style:
            mapId === 'dunes'
              ? 'ruin'
              : mapId === 'snow'
              ? 'bunker'
              : mapId === 'harbor'
              ? 'warehouse'
              : 'house',
          roofStyle: mapId === 'valley' ? (b === 0 ? 'gable' : 'flat') : 'parapet',
          tint: buildingTints[(idx + b) % buildingTints.length],
        });
        pushCollider({
          id: `lm_${idx}_b_${b}`,
          minX: bx - w / 2,
          maxX: bx + w / 2,
          minZ: bz - d / 2,
          maxZ: bz + d / 2,
          baseY: by,
          topY: by + h,
          kind: 'building',
        });
      }

      // Watchtower on 2 of the outer landmarks
      if (idx === 1 || idx === 3) {
        const tx = lm.x + (idx === 1 ? -15 : 15);
        const tz = lm.z + (idx === 1 ? 14 : -13);
        if (!isInWater(tx, tz) && !overlapsCollider(tx, tz, 2.5, 2.5, 2)) {
          const ty = groundHeightAt(tx, tz, mapId, seed, false);
          towers.push({ id: `tower_${idx}`, x: tx, z: tz, h: 8.6 });
          pushCollider({
            id: `tower_${idx}`,
            minX: tx - 2.0,
            maxX: tx + 2.0,
            minZ: tz - 2.0,
            maxZ: tz + 2.0,
            baseY: ty,
            topY: ty + 8.6,
            kind: 'tower',
          });
        }
      }
    }

    // Nearby supply crates around each compound
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      const dist = 7 + rng() * 14;
      const cx = lm.x + Math.cos(a) * dist;
      const cz = lm.z + Math.sin(a) * dist;
      if (isInWater(cx, cz) || overlapsCollider(cx, cz, 1.5, 1.5, 1.8)) continue;
      const s = 1.6 + rng() * 0.8;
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

  // 2. Shipping Containers (dense in Harbor, tactical clusters in other maps)
  const containerTarget = mapId === 'harbor' ? 28 : 10;
  for (let i = 0; i < containerTarget * 2 && containers.length < containerTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 54);
    const z = (rng() - 0.5) * (W3_SIZE - 54);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 3.5) continue;
    const rot90 = rng() > 0.5;
    const w = rot90 ? 3.2 : 8.2;
    const d = rot90 ? 8.2 : 3.2;
    const h = 3.1;
    if (overlapsCollider(x, z, w / 2, d / 2, 3.0)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    containers.push({
      id: `ct_${i}`,
      x,
      z,
      w,
      d,
      h,
      rot90,
      color: containerColors[Math.floor(rng() * containerColors.length)],
    });
    pushCollider({
      id: `ct_${i}`,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      baseY: y,
      topY: y + h,
      kind: 'container',
    });
  }

  // 3. Extra wilderness outposts / bunkers across the huge island
  const extraBuildings = mapId === 'harbor' ? 6 : 8;
  for (let i = 0; i < 40 && buildings.length < 9 + extraBuildings; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 68);
    const z = (rng() - 0.5) * (W3_SIZE - 68);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 4.5) continue;
    const w = 7.5 + rng() * 5;
    const d = 6.5 + rng() * 4;
    const h = 4.2 + rng() * 2.1;
    if (overlapsCollider(x, z, w / 2, d / 2, 7.0)) continue;
    const y = groundHeightAt(x, z, mapId, seed, false);
    buildings.push({
      id: `outpost_${i}`,
      x,
      z,
      w,
      d,
      h,
      rotY: 0,
      style: mapId === 'dunes' ? 'ruin' : mapId === 'snow' ? 'bunker' : 'house',
      roofStyle: mapId === 'valley' ? 'gable' : 'parapet',
      tint: buildingTints[Math.floor(rng() * buildingTints.length)],
    });
    pushCollider({
      id: `outpost_${i}`,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      baseY: y,
      topY: y + h,
      kind: 'building',
    });
  }

  // 4. Scattered Cover Crates & Sandbags along roads
  for (let i = 0; i < 45 && crates.length < 34; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 46);
    const z = (rng() - 0.5) * (W3_SIZE - 46);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 1.8) continue;
    const s = 1.6 + rng() * 1.1;
    const h = 1.4 + rng() * 1.0;
    if (overlapsCollider(x, z, s / 2, s / 2, 2.8)) continue;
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
  const rockTarget = mapId === 'dunes' ? 48 : mapId === 'harbor' ? 20 : 42;
  for (let i = 0; i < rockTarget * 3 && rocks.length < rockTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 34);
    const z = (rng() - 0.5) * (W3_SIZE - 34);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 2.2) continue;
    const rx = 1.8 + rng() * 2.8;
    const rz = 1.8 + rng() * 2.6;
    const ry = 1.4 + rng() * 2.5;
    if (overlapsCollider(x, z, rx * 0.85, rz * 0.85, 2.4)) continue;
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

  // 6. Dense Forest / Palms / Pine Trees (instanced for high FPS!)
  const treeTarget =
    mapId === 'valley' ? 190 : mapId === 'snow' ? 160 : mapId === 'dunes' ? 52 : 42;
  for (let i = 0; i < treeTarget * 3 && trees.length < treeTarget; i++) {
    const x = (rng() - 0.5) * (W3_SIZE - 26);
    const z = (rng() - 0.5) * (W3_SIZE - 26);
    if (isInWater(x, z) || distToRoad(x, z, roads) < 2.8) continue;
    if (overlapsCollider(x, z, 1.3, 1.3, 1.6)) continue;
    // Keep oasis rim lush with palms in dunes map
    if (mapId === 'dunes' && Math.hypot(x + 68, z + 66) > 48 && rng() > 0.25) continue;
    trees.push({
      x,
      z,
      scale: 0.78 + rng() * 0.55,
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

/** Smooth circle vs AABB resolution on X/Z plane with height awareness so players can jump onto crates! */
export function resolvePlayerColliders(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: W3Collider[]
): { x: number; z: number; floorY: number } {
  let nx = Math.max(-W3_HALF + 8, Math.min(W3_HALF - 8, x));
  let nz = Math.max(-W3_HALF + 8, Math.min(W3_HALF - 8, z));
  let floorY = -999;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    // If feet are above (or just stepping onto) the top of the collider, treat it as walkable floor
    if (y >= c.topY - 0.65) {
      if (nx > c.minX - radius * 0.45 && nx < c.maxX + radius * 0.45 && nz > c.minZ - radius * 0.45 && nz < c.maxZ + radius * 0.45) {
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
      y >= c.baseY - 0.5 &&
      y <= c.topY
    ) {
      return true;
    }
  }
  return false;
}
