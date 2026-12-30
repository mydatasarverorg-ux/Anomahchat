import * as THREE from 'three';
import type { MiniLootKind, MiniWeaponId } from '../miniRoyale/types';
import { MINI_WEAPONS } from '../miniRoyale/types';
import type {
  W3Bridge,
  W3Building,
  W3Container,
  W3Crate,
  W3Sandbag,
  W3Watchtower,
} from './types3d';
import type { WorldMaterialLibrary } from './materials3d';

export interface SoldierRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponPivot: THREE.Group;
  weaponBarrelMesh: THREE.Mesh;
  weaponAccentMesh: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  shieldDome: THREE.Mesh;
  teamRing: THREE.Mesh;
  dispose: () => void;
}

const _contactShadowTexCache = new WeakMap<object, THREE.CanvasTexture>();

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 10+ part tactical soldier model pivoted at bottom-center (feet on y = 0).
 * Faces +Z by default in local space so rotating `root.rotation.y = yaw` points cleanly along facing vector.
 */
export function createSoldierRig(
  suitColorHex: string,
  weaponId: MiniWeaponId,
  isLocal: boolean,
  isAlly: boolean,
  shadowTex: THREE.CanvasTexture
): SoldierRig {
  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposablesGeo.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposablesMat.push(m);
    return m;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(suitColorHex),
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.56,
      metalness: 0.35,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a784,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const visorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isLocal ? 0x38bdf8 : isAlly ? 0x7dd3fc : 0xfb923c,
      emissive: isLocal ? 0x0284c7 : isAlly ? 0x0369a1 : 0x9a3412,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.85,
    })
  );
  const gunMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.38,
      metalness: 0.78,
    })
  );
  const weaponAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(MINI_WEAPONS[weaponId]?.color || '#cbd5e1'),
      roughness: 0.32,
      metalness: 0.7,
    })
  );

  // Soft ground contact shadow disc
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    })
  );
  const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.7, 1.7)), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.04;
  root.add(shadowDisc);

  // Feet team indicator ring
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isLocal ? 0xffffff : isAlly ? 0x38bdf8 : 0xf43f5e,
      transparent: true,
      opacity: isLocal ? 0.45 : isAlly ? 0.55 : 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const teamRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.68, 0.82, 24)), ringMat);
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.06;
  root.add(teamRing);

  // Legs pivoted at hip (y = 0.82)
  const legGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.66, 0.26));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.18, 0.34));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.82, 0);
  const lLegMesh = new THREE.Mesh(legGeo, suitMat);
  lLegMesh.position.y = -0.33;
  lLegMesh.castShadow = true;
  const lBoot = new THREE.Mesh(bootGeo, vestMat);
  lBoot.position.set(0, -0.73, 0.04);
  leftLeg.add(lLegMesh, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.82, 0);
  const rLegMesh = new THREE.Mesh(legGeo, suitMat);
  rLegMesh.position.y = -0.33;
  rLegMesh.castShadow = true;
  const rBoot = new THREE.Mesh(bootGeo, vestMat);
  rBoot.position.set(0, -0.73, 0.04);
  rightLeg.add(rLegMesh, rBoot);

  bodyPivot.add(leftLeg, rightLeg);

  // Torso + Tactical Vest + Backpack
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.66, 0.36)), suitMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.66, 0.46, 0.42)), vestMat);
  vest.position.y = 1.18;
  vest.castShadow = true;
  bodyPivot.add(vest);

  const backpack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.44, 0.22)), vestMat);
  backpack.position.set(0, 1.2, -0.28);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  // Shoulders / Arms
  const armGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.56, 0.2));
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.42, 1.2, 0.14);
  leftArm.rotation.x = -0.7;
  leftArm.rotation.z = -0.22;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.42, 1.2, 0.22);
  rightArm.rotation.x = -1.1;
  bodyPivot.add(rightArm);

  // Head + Helmet + Glowing Tactical Visor
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 14, 12)), skinMat);
  head.position.y = 1.7;
  head.castShadow = true;
  bodyPivot.add(head);

  const helmet = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.275, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    vestMat
  );
  helmet.position.y = 1.72;
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.1, 0.12)), visorMat);
  visor.position.set(0, 1.72, 0.22);
  bodyPivot.add(visor);

  // Composite Weapon Pivot (aimed forward along +Z)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.34, 1.22, 0.36);

  const receiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.16, 0.44)), gunMat);
  receiver.position.z = 0.16;
  weaponPivot.add(receiver);

  const weaponBarrelMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.62, 8)),
    gunMat
  );
  weaponBarrelMesh.rotation.x = Math.PI / 2;
  weaponBarrelMesh.position.set(0, 0.03, 0.52);
  weaponPivot.add(weaponBarrelMesh);

  const weaponAccentMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.13, 0.07, 0.34)),
    weaponAccentMat
  );
  weaponAccentMesh.position.set(0, 0.08, 0.26);
  weaponPivot.add(weaponAccentMesh);

  const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.2, 0.09)), gunMat);
  mag.position.set(0, -0.14, 0.24);
  mag.rotation.x = 0.18;
  weaponPivot.add(mag);

  const muzzleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  const muzzleFlash = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), muzzleMat);
  muzzleFlash.position.set(0, 0.03, 0.92);
  muzzleFlash.visible = false;
  weaponPivot.add(muzzleFlash);

  bodyPivot.add(weaponPivot);

  // Subtle translucent shield energy dome when player has shield > 0
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.1,
      wireframe: false,
      depthWrite: false,
    })
  );
  const shieldDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.15, 14, 12)), shieldMat);
  shieldDome.position.y = 1.05;
  shieldDome.visible = false;
  root.add(shieldDome);

  // Avoid unused cache warning
  void _contactShadowTexCache;

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    weaponPivot,
    weaponBarrelMesh,
    weaponAccentMesh,
    muzzleFlash,
    shieldDome,
    teamRing,
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
    },
  };
}

export function updateSoldierWeaponVisual(rig: SoldierRig, weaponId: MiniWeaponId): void {
  const mat = rig.weaponAccentMesh.material as THREE.MeshStandardMaterial;
  mat.color.set(MINI_WEAPONS[weaponId]?.color || '#cbd5e1');
  if (weaponId === 'sniper') {
    rig.weaponBarrelMesh.scale.set(0.9, 1.55, 0.9);
    rig.muzzleFlash.position.z = 1.15;
  } else if (weaponId === 'shotgun') {
    rig.weaponBarrelMesh.scale.set(1.45, 0.92, 1.45);
    rig.muzzleFlash.position.z = 0.85;
  } else if (weaponId === 'smg') {
    rig.weaponBarrelMesh.scale.set(1.05, 0.82, 1.05);
    rig.muzzleFlash.position.z = 0.82;
  } else {
    rig.weaponBarrelMesh.scale.set(0.85, 0.65, 0.85);
    rig.muzzleFlash.position.z = 0.72;
  }
}

export function buildBuildingGroup(
  b: W3Building,
  baseY: number,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: (THREE.BufferGeometry | THREE.Material)[] } {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const group = new THREE.Group();
  group.position.set(b.x, baseY, b.z);
  group.rotation.y = b.rotY;

  const wallMat = mats.buildingBaseMat.clone();
  wallMat.color.setHex(b.tint);
  disposables.push(wallMat);

  // Foundation slab extending slightly below ground so slopes never leave floating corners
  const foundGeo = new THREE.BoxGeometry(b.w + 0.8, 2.2, b.d + 0.8);
  disposables.push(foundGeo);
  const found = new THREE.Mesh(foundGeo, mats.rockMat);
  found.position.y = -0.8;
  found.receiveShadow = true;
  group.add(found);

  // Main structure body
  const bodyGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
  disposables.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = b.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Roof assembly
  if (b.roofStyle === 'gable') {
    const overhang = 0.55;
    const roofGeo = new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.76, 2.2, 4);
    disposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, mats.roofMat);
    roof.position.y = b.h + 1.05;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((b.w + overhang) / Math.max(b.w, b.d), 1, (b.d + overhang) / Math.max(b.w, b.d));
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
  } else {
    const slabGeo = new THREE.BoxGeometry(b.w + 0.7, 0.42, b.d + 0.7);
    disposables.push(slabGeo);
    const slab = new THREE.Mesh(slabGeo, mats.roofMat);
    slab.position.y = b.h + 0.2;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    if (b.roofStyle === 'parapet') {
      const pGeoX = new THREE.BoxGeometry(b.w + 0.65, 0.65, 0.35);
      const pGeoZ = new THREE.BoxGeometry(0.35, 0.65, b.d + 0.65);
      disposables.push(pGeoX, pGeoZ);
      const p1 = new THREE.Mesh(pGeoX, wallMat);
      p1.position.set(0, b.h + 0.65, b.d / 2 + 0.15);
      const p2 = new THREE.Mesh(pGeoX, wallMat);
      p2.position.set(0, b.h + 0.65, -b.d / 2 - 0.15);
      const p3 = new THREE.Mesh(pGeoZ, wallMat);
      p3.position.set(b.w / 2 + 0.15, b.h + 0.65, 0);
      const p4 = new THREE.Mesh(pGeoZ, wallMat);
      p4.position.set(-b.w / 2 - 0.15, b.h + 0.65, 0);
      group.add(p1, p2, p3, p4);
    }

    // Rooftop AC unit & antenna detail
    const acGeo = new THREE.BoxGeometry(1.5, 0.9, 1.3);
    disposables.push(acGeo);
    const ac = new THREE.Mesh(acGeo, mats.metalDarkMat);
    ac.position.set(b.w * 0.22, b.h + 0.8, -b.d * 0.15);
    group.add(ac);

    const antGeo = new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6);
    disposables.push(antGeo);
    const ant = new THREE.Mesh(antGeo, mats.metalDarkMat);
    ant.position.set(-b.w * 0.28, b.h + 1.9, b.d * 0.22);
    group.add(ant);
  }

  // Front doorway recess
  const doorGeo = new THREE.BoxGeometry(1.8, 2.5, 0.28);
  disposables.push(doorGeo);
  const door = new THREE.Mesh(doorGeo, mats.metalDarkMat);
  door.position.set(0, 1.25, b.d / 2 + 0.04);
  group.add(door);

  // Side recessed windows on front & back faces
  const winCount = Math.max(2, Math.floor(b.w / 4.2));
  const winGeo = new THREE.BoxGeometry(1.25, 1.05, 0.18);
  disposables.push(winGeo);
  for (let i = 0; i < winCount; i++) {
    const wx = -b.w * 0.34 + (winCount > 1 ? (i / (winCount - 1)) * (b.w * 0.68) : 0);
    if (Math.abs(wx) < 1.3 && b.h < 5.5) continue;
    const wf = new THREE.Mesh(winGeo, mats.windowMat);
    wf.position.set(wx, Math.min(b.h - 1.3, 2.9), b.d / 2 + 0.06);
    const wb = new THREE.Mesh(winGeo, mats.windowMat);
    wb.position.set(wx, Math.min(b.h - 1.3, 2.9), -b.d / 2 - 0.06);
    group.add(wf, wb);
  }

  return { group, disposables };
}

export function buildContainerGroup(
  c: W3Container,
  baseY: number,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: (THREE.BufferGeometry | THREE.Material)[] } {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const mat = mats.containerMat.clone();
  mat.color.setHex(c.color);
  disposables.push(mat);

  const group = new THREE.Group();
  group.position.set(c.x, baseY, c.z);

  const baseGeo = new THREE.BoxGeometry(c.w + 0.2, 1.0, c.d + 0.2);
  const bodyGeo = new THREE.BoxGeometry(c.w, c.h, c.d);
  const trimGeo = new THREE.BoxGeometry(c.w + 0.14, 0.24, c.d + 0.14);
  disposables.push(baseGeo, bodyGeo, trimGeo);

  const base = new THREE.Mesh(baseGeo, mats.metalDarkMat);
  base.position.y = -0.3;
  group.add(base);

  const body = new THREE.Mesh(bodyGeo, mat);
  body.position.y = c.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const topTrim = new THREE.Mesh(trimGeo, mats.metalDarkMat);
  topTrim.position.y = c.h - 0.08;
  group.add(topTrim);

  return { group, disposables };
}

export function buildWatchtowerGroup(
  t: W3Watchtower,
  baseY: number,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: (THREE.BufferGeometry | THREE.Material)[] } {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const group = new THREE.Group();
  group.position.set(t.x, baseY, t.z);

  const legH = t.h - 2.6;
  const legGeo = new THREE.BoxGeometry(0.32, legH + 1.2, 0.32);
  const deckGeo = new THREE.BoxGeometry(4.4, 0.34, 4.4);
  const railGeoX = new THREE.BoxGeometry(4.4, 0.9, 0.18);
  const railGeoZ = new THREE.BoxGeometry(0.18, 0.9, 4.4);
  const roofGeo = new THREE.BoxGeometry(5.0, 0.28, 5.0);
  const postGeo = new THREE.BoxGeometry(0.22, 2.5, 0.22);
  disposables.push(legGeo, deckGeo, railGeoX, railGeoZ, roofGeo, postGeo);

  const corners: Array<[number, number]> = [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ];
  for (const [cx, cz] of corners) {
    const leg = new THREE.Mesh(legGeo, mats.metalDarkMat);
    leg.position.set(cx, (legH - 1.2) / 2, cz);
    leg.castShadow = true;
    group.add(leg);

    const post = new THREE.Mesh(postGeo, mats.metalDarkMat);
    post.position.set(cx, legH + 1.25, cz);
    group.add(post);
  }

  const deck = new THREE.Mesh(deckGeo, mats.bridgeMat);
  deck.position.y = legH;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const r1 = new THREE.Mesh(railGeoX, mats.metalDarkMat);
  r1.position.set(0, legH + 0.6, 2.1);
  const r2 = new THREE.Mesh(railGeoX, mats.metalDarkMat);
  r2.position.set(0, legH + 0.6, -2.1);
  const r3 = new THREE.Mesh(railGeoZ, mats.metalDarkMat);
  r3.position.set(2.1, legH + 0.6, 0);
  const r4 = new THREE.Mesh(railGeoZ, mats.metalDarkMat);
  r4.position.set(-2.1, legH + 0.6, 0);
  group.add(r1, r2, r3, r4);

  const roof = new THREE.Mesh(roofGeo, mats.roofMat);
  roof.position.y = legH + 2.55;
  roof.castShadow = true;
  group.add(roof);

  // Subtle amber warning beacon on top
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const beaconGeo = new THREE.SphereGeometry(0.24, 8, 8);
  disposables.push(beaconMat, beaconGeo);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.y = legH + 2.95;
  group.add(beacon);

  return { group, disposables };
}

export function buildCrateMesh(
  c: W3Crate,
  baseY: number,
  geo: THREE.BoxGeometry,
  mats: WorldMaterialLibrary
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mats.crateMat);
  m.scale.set(c.s, c.h, c.s);
  m.position.set(c.x, baseY + c.h / 2 - 0.08, c.z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildSandbagWall(
  s: W3Sandbag,
  baseY: number,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  group.position.set(s.x, baseY, s.z);
  group.rotation.y = s.rotY;
  const g1 = new THREE.BoxGeometry(s.len, 0.56, 0.72);
  const g2 = new THREE.BoxGeometry(s.len * 0.88, 0.52, 0.56);
  const lower = new THREE.Mesh(g1, mats.sandbagMat);
  lower.position.y = 0.25;
  lower.castShadow = true;
  lower.receiveShadow = true;
  const upper = new THREE.Mesh(g2, mats.sandbagMat);
  upper.position.y = 0.72;
  upper.castShadow = true;
  group.add(lower, upper);
  return { group, disposables: [g1, g2] };
}

export function buildBridgeGroup(
  br: W3Bridge,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  group.position.set(br.x, br.deckY, br.z);

  const deckGeo = new THREE.BoxGeometry(br.w, 0.65, br.d);
  const railGeo = new THREE.BoxGeometry(0.42, 1.05, br.d);
  const pillarGeo = new THREE.BoxGeometry(1.1, 6.5, 1.1);

  const deck = new THREE.Mesh(deckGeo, mats.bridgeMat);
  deck.position.y = -0.32;
  deck.receiveShadow = true;
  group.add(deck);

  const leftRail = new THREE.Mesh(railGeo, mats.metalDarkMat);
  leftRail.position.set(-br.w / 2 + 0.25, 0.48, 0);
  const rightRail = new THREE.Mesh(railGeo, mats.metalDarkMat);
  rightRail.position.set(br.w / 2 - 0.25, 0.48, 0);
  group.add(leftRail, rightRail);

  const pOffsets = [
    [-br.w / 2 + 0.8, -br.d * 0.3],
    [br.w / 2 - 0.8, -br.d * 0.3],
    [-br.w / 2 + 0.8, br.d * 0.3],
    [br.w / 2 - 0.8, br.d * 0.3],
  ];
  for (const [px, pz] of pOffsets) {
    const p = new THREE.Mesh(pillarGeo, mats.rockMat);
    p.position.set(px, -3.5, pz);
    group.add(p);
  }

  return { group, disposables: [deckGeo, railGeo, pillarGeo] };
}

const LOOT_HEX: Record<MiniLootKind, number> = {
  medkit: 0x22c55e,
  shield: 0x38bdf8,
  speed: 0xfacc15,
  smg: 0x38bdf8,
  shotgun: 0xf59e0b,
  sniper: 0xa855f7,
};

export interface LootMeshBundle {
  root: THREE.Group;
  spinner: THREE.Group;
  dispose: () => void;
}

export function createLootPickup3D(kind: MiniLootKind): LootMeshBundle {
  const color = LOOT_HEX[kind];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const root = new THREE.Group();
  const spinner = new THREE.Group();
  spinner.position.y = 0.85;
  root.add(spinner);

  // Glowing ground ring
  const ringGeo = new THREE.RingGeometry(0.65, 0.92, 20);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geos.push(ringGeo);
  mats.push(ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  root.add(ring);

  const mainMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.38,
    roughness: 0.3,
    metalness: 0.45,
  });
  mats.push(mainMat);

  if (kind === 'medkit') {
    const boxGeo = new THREE.BoxGeometry(0.85, 0.56, 0.68);
    const barGeo = new THREE.BoxGeometry(0.42, 0.12, 0.72);
    const bar2Geo = new THREE.BoxGeometry(0.12, 0.42, 0.72);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    geos.push(boxGeo, barGeo, bar2Geo);
    mats.push(whiteMat);
    spinner.add(
      new THREE.Mesh(boxGeo, mainMat),
      new THREE.Mesh(barGeo, whiteMat),
      new THREE.Mesh(bar2Geo, whiteMat)
    );
  } else if (kind === 'shield') {
    const octGeo = new THREE.OctahedronGeometry(0.48, 0);
    geos.push(octGeo);
    const oct = new THREE.Mesh(octGeo, mainMat);
    oct.scale.set(0.95, 1.2, 0.55);
    spinner.add(oct);
  } else if (kind === 'speed') {
    const cylGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.8, 10);
    geos.push(cylGeo);
    const cyl = new THREE.Mesh(cylGeo, mainMat);
    cyl.rotation.z = 0.45;
    spinner.add(cyl);
  } else {
    // Weapon crate + stylized silhouette rifle
    const caseGeo = new THREE.BoxGeometry(1.1, 0.26, 0.44);
    const barrelGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8);
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 });
    geos.push(caseGeo, barrelGeo);
    mats.push(darkMat);
    const barrel = new THREE.Mesh(barrelGeo, mainMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.y = 0.26;
    spinner.add(new THREE.Mesh(caseGeo, darkMat), barrel);
  }

  return {
    root,
    spinner,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
