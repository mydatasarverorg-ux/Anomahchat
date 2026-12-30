import * as THREE from 'three';
import type { MiniLootKind, MiniWeaponId } from '../miniRoyale/types';
import { MINI_WEAPONS } from '../miniRoyale/types';
import type {
  W3Bridge,
  W3Building,
  W3Container,
  W3Crate,
  W3Sandbag,
  W3VehicleKind,
  W3Watchtower,
} from './types3d';
import type { WorldMaterialLibrary } from './materials3d';
import {
  resolveGunSkin,
  resolveOutfitPreset,
  type RoyaleOutfitPreset,
} from './loadoutAndSettings';

export interface SoldierAppearance {
  outfitId?: string;
  gunSkin?: string;
}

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
  applyAppearance: (app: SoldierAppearance) => void;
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
  shadowTex: THREE.CanvasTexture,
  appearance?: SoldierAppearance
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

  const outfit: RoyaleOutfitPreset | null = appearance?.outfitId
    ? resolveOutfitPreset(appearance.outfitId)
    : null;
  const gSkin = appearance?.gunSkin ? resolveGunSkin(appearance.gunSkin) : null;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(outfit ? outfit.suitColor : suitColorHex),
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(outfit ? outfit.vestColor : '#1e2530'),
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
      color: new THREE.Color(
        outfit ? outfit.visorColor : isLocal ? '#38bdf8' : isAlly ? '#7dd3fc' : '#fb923c'
      ),
      emissive: new THREE.Color(
        outfit ? outfit.visorColor : isLocal ? '#0284c7' : isAlly ? '#0369a1' : '#9a3412'
      ),
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.85,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(outfit ? outfit.accentColor : suitColorHex),
      roughness: 0.42,
      metalness: 0.45,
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
      color: new THREE.Color(gSkin ? gSkin.color : MINI_WEAPONS[weaponId]?.color || '#cbd5e1'),
      roughness: 0.28,
      metalness: 0.72,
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

  // Smooth cylindrical/capsule legs pivoted at hip (y = 0.82)
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.115, 0.44, 6, 10));
  const kneeGeo = trackGeo(new THREE.SphereGeometry(0.125, 10, 8));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.17, 0.34));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, 0.82, 0);
  const lLegMesh = new THREE.Mesh(legGeo, suitMat);
  lLegMesh.position.y = -0.34;
  lLegMesh.castShadow = true;
  const lKnee = new THREE.Mesh(kneeGeo, vestMat);
  lKnee.position.set(0, -0.38, 0.04);
  const lBoot = new THREE.Mesh(bootGeo, vestMat);
  lBoot.position.set(0, -0.73, 0.04);
  leftLeg.add(lLegMesh, lKnee, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, 0.82, 0);
  const rLegMesh = new THREE.Mesh(legGeo, suitMat);
  rLegMesh.position.y = -0.34;
  rLegMesh.castShadow = true;
  const rKnee = new THREE.Mesh(kneeGeo, vestMat);
  rKnee.position.set(0, -0.38, 0.04);
  const rBoot = new THREE.Mesh(bootGeo, vestMat);
  rBoot.position.set(0, -0.73, 0.04);
  rightLeg.add(rLegMesh, rKnee, rBoot);

  bodyPivot.add(leftLeg, rightLeg);

  // Tapered Athletic Torso + Tactical Vest + Waist Belt + Backpack
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.27, 0.68, 12));
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 1.15;
  torso.scale.set(1, 1, 0.68);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vestGeo = trackGeo(new THREE.CylinderGeometry(0.345, 0.305, 0.46, 12));
  const vest = new THREE.Mesh(vestGeo, vestMat);
  vest.position.y = 1.2;
  vest.scale.set(1, 1, 0.74);
  vest.castShadow = true;
  bodyPivot.add(vest);

  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 12)), vestMat);
  belt.position.y = 0.86;
  belt.scale.set(1, 1, 0.72);
  bodyPivot.add(belt);

  const chestStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.1, 0.46)), accentMat);
  chestStripe.position.y = 1.25;
  bodyPivot.add(chestStripe);

  const backpack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.42, 0.2)), vestMat);
  backpack.position.set(0, 1.21, -0.27);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  // Rounded Arms + Tactical Shoulder Pauldrons
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.088, 0.38, 6, 10));
  const padGeo = trackGeo(new THREE.SphereGeometry(0.15, 10, 8));
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.4, 1.2, 0.14);
  leftArm.rotation.x = -0.7;
  leftArm.rotation.z = -0.22;
  leftArm.castShadow = true;
  const leftPad = new THREE.Mesh(padGeo, accentMat);
  leftPad.position.set(-0.41, 1.43, 0);
  leftPad.scale.set(1.05, 0.75, 1.15);
  bodyPivot.add(leftArm, leftPad);

  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.4, 1.2, 0.22);
  rightArm.rotation.x = -1.1;
  rightArm.castShadow = true;
  const rightPad = new THREE.Mesh(padGeo, accentMat);
  rightPad.position.set(0.41, 1.43, 0);
  rightPad.scale.set(1.05, 0.75, 1.15);
  bodyPivot.add(rightArm, rightPad);

  // Head + Outfit Helmet Styles + Glowing Tactical Visor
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

  const hoodCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.29, 0.34, 0.24, 12, 1, true)),
    suitMat
  );
  hoodCollar.position.y = 1.56;
  hoodCollar.visible = outfit?.helmetStyle === 'hood';
  bodyPivot.add(hoodCollar);

  const cyberCrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.38)), accentMat);
  cyberCrest.position.set(0, 1.98, -0.02);
  cyberCrest.visible = outfit?.helmetStyle === 'cyber';
  bodyPivot.add(cyberCrest);

  const beretCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.27, 0.25, 0.12, 14)), accentMat);
  beretCap.position.set(0.04, 1.92, 0);
  beretCap.rotation.z = -0.18;
  beretCap.visible = outfit?.helmetStyle === 'beret';
  bodyPivot.add(beretCap);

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

  const applyAppearance = (app: SoldierAppearance) => {
    if (app.outfitId) {
      const next = resolveOutfitPreset(app.outfitId);
      suitMat.color.set(next.suitColor);
      vestMat.color.set(next.vestColor);
      visorMat.color.set(next.visorColor);
      visorMat.emissive.set(next.visorColor);
      accentMat.color.set(next.accentColor);
      hoodCollar.visible = next.helmetStyle === 'hood';
      cyberCrest.visible = next.helmetStyle === 'cyber';
      beretCap.visible = next.helmetStyle === 'beret';
    }
    if (app.gunSkin) {
      weaponAccentMat.color.set(resolveGunSkin(app.gunSkin).color);
    }
  };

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
    applyAppearance,
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
    },
  };
}

export function updateSoldierWeaponVisual(
  rig: SoldierRig,
  weaponId: MiniWeaponId,
  gunSkinId?: string
): void {
  const mat = rig.weaponAccentMesh.material as THREE.MeshStandardMaterial;
  mat.color.set(
    gunSkinId ? resolveGunSkin(gunSkinId).color : MINI_WEAPONS[weaponId]?.color || '#cbd5e1'
  );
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
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const group = new THREE.Group();
  group.position.set(b.x, baseY, b.z);
  group.rotation.y = b.rotY;

  const wallMat = mats.buildingBaseMat.clone();
  wallMat.color.setHex(b.tint);
  disposables.push(wallMat);

  const wallT = 0.44;
  const doorHalf =
    b.w >= 20 ? Math.min(4.2, b.w * 0.22) : Math.min(1.45, Math.max(1.15, b.w * 0.16));
  const doorH = b.w >= 20 ? Math.min(b.h - 1.0, 4.4) : Math.min(b.h - 0.8, 2.85);
  const sideWingW = Math.max(0.6, b.w / 2 - doorHalf);

  // Foundation slab extending below ground so slopes never leave floating corners
  const foundGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.8, 1.6, b.d + 0.8));
  const found = new THREE.Mesh(foundGeo, mats.rockMat);
  found.position.y = -0.82;
  found.receiveShadow = true;
  group.add(found);

  // Clean Interior Walkable Floor Deck
  const floorGeo = trackGeo(new THREE.BoxGeometry(b.w - 0.12, 0.14, b.d - 0.12));
  const floor = new THREE.Mesh(floorGeo, mats.interiorFloorMat);
  floor.position.y = 0.01;
  floor.receiveShadow = true;
  group.add(floor);

  // Left & Right Side Walls (with recessed translucent glass windows!)
  const sideWallGeo = trackGeo(new THREE.BoxGeometry(wallT, b.h, b.d));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-b.w / 2 + wallT / 2, b.h / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(b.w / 2 - wallT / 2, b.h / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(leftWall, rightWall);

  // Helper to build a split wall with center open doorway + lintel + door frame
  const buildDoorWall = (zPos: number) => {
    const wingGeo = trackGeo(new THREE.BoxGeometry(sideWingW, b.h, wallT));
    const leftWing = new THREE.Mesh(wingGeo, wallMat);
    leftWing.position.set(-b.w / 2 + sideWingW / 2, b.h / 2, zPos);
    leftWing.castShadow = true;
    leftWing.receiveShadow = true;

    const rightWing = new THREE.Mesh(wingGeo, wallMat);
    rightWing.position.set(b.w / 2 - sideWingW / 2, b.h / 2, zPos);
    rightWing.castShadow = true;
    rightWing.receiveShadow = true;
    group.add(leftWing, rightWing);

    const lintelH = Math.max(0.5, b.h - doorH);
    const lintelGeo = trackGeo(new THREE.BoxGeometry(doorHalf * 2, lintelH, wallT));
    const lintel = new THREE.Mesh(lintelGeo, wallMat);
    lintel.position.set(0, doorH + lintelH / 2, zPos);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    group.add(lintel);

    // Metallic Door Frame Posts & Header
    const postGeo = trackGeo(new THREE.BoxGeometry(0.14, doorH, wallT + 0.08));
    const pL = new THREE.Mesh(postGeo, mats.metalDarkMat);
    pL.position.set(-doorHalf + 0.07, doorH / 2, zPos);
    const pR = new THREE.Mesh(postGeo, mats.metalDarkMat);
    pR.position.set(doorHalf - 0.07, doorH / 2, zPos);
    const hdrGeo = trackGeo(new THREE.BoxGeometry(doorHalf * 2, 0.14, wallT + 0.08));
    const hdr = new THREE.Mesh(hdrGeo, mats.metalDarkMat);
    hdr.position.set(0, doorH - 0.04, zPos);
    group.add(pL, pR, hdr);
  };

  // Front (+Z) always has open doorway
  buildDoorWall(b.d / 2 - wallT / 2);

  // Back (-Z) has open flank doorway if backDoor=true, else solid wall
  if (b.backDoor) {
    buildDoorWall(-b.d / 2 + wallT / 2);
  } else {
    const backWallGeo = trackGeo(new THREE.BoxGeometry(b.w, b.h, wallT));
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, b.h / 2, -b.d / 2 + wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);
  }

  // Translucent Windows with Dark Trim on Front Flanks & Side Walls
  const winGlassGeo = trackGeo(new THREE.BoxGeometry(1.25, 1.05, wallT + 0.06));
  const winSideGeo = trackGeo(new THREE.BoxGeometry(wallT + 0.06, 1.05, 1.35));
  const winY = Math.min(b.h - 1.3, 2.35);
  if (sideWingW > 1.8) {
    const wx = b.w / 2 - sideWingW / 2;
    for (const sx of [-wx, wx]) {
      const wf = new THREE.Mesh(winGlassGeo, mats.windowMat);
      wf.position.set(sx, winY, b.d / 2 - wallT / 2);
      group.add(wf);
      if (!b.backDoor) {
        const wb = new THREE.Mesh(winGlassGeo, mats.windowMat);
        wb.position.set(sx, winY, -b.d / 2 + wallT / 2);
        group.add(wb);
      }
    }
  }
  const sideWinL = new THREE.Mesh(winSideGeo, mats.windowMat);
  sideWinL.position.set(-b.w / 2 + wallT / 2, winY, 0);
  const sideWinR = new THREE.Mesh(winSideGeo, mats.windowMat);
  sideWinR.position.set(b.w / 2 - wallT / 2, winY, 0);
  group.add(sideWinL, sideWinR);

  // Interior Warm Ceiling Light Fixture & Tucked Corner Table (leaves center path open!)
  const lightGeo = trackGeo(new THREE.BoxGeometry(Math.min(2.6, b.w * 0.28), 0.09, 0.34));
  const lightBar = new THREE.Mesh(lightGeo, mats.interiorLightMat);
  lightBar.position.set(0, b.h - 0.12, 0);
  group.add(lightBar);

  const tableGeo = trackGeo(new THREE.BoxGeometry(1.35, 0.72, 0.75));
  const table = new THREE.Mesh(tableGeo, mats.interiorPropMat);
  table.position.set(-b.w / 2 + wallT + 0.8, 0.4, -b.d / 2 + wallT + 0.52);
  table.castShadow = true;
  table.receiveShadow = true;
  group.add(table);

  // Roof assembly
  if (b.roofStyle === 'arch') {
    const archGeo = trackGeo(
      new THREE.CylinderGeometry(b.w * 0.52, b.w * 0.52, b.d + 0.6, 16, 1, false, 0, Math.PI)
    );
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, mats.roofMat);
    arch.position.y = b.h - 0.2;
    arch.scale.set(1, 0.45, 1);
    arch.castShadow = true;
    arch.receiveShadow = true;
    group.add(arch);
  } else if (b.roofStyle === 'gable') {
    const overhang = 0.65;
    const roofGeo = trackGeo(new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.76, 2.25, 4));
    const roof = new THREE.Mesh(roofGeo, mats.roofMat);
    roof.position.y = b.h + 1.1;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(
      (b.w + overhang) / Math.max(b.w, b.d),
      1,
      (b.d + overhang) / Math.max(b.w, b.d)
    );
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
  } else {
    const slabGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.7, 0.42, b.d + 0.7));
    const slab = new THREE.Mesh(slabGeo, mats.roofMat);
    slab.position.y = b.h + 0.2;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    if (b.roofStyle === 'parapet') {
      const pGeoX = trackGeo(new THREE.BoxGeometry(b.w + 0.65, 0.65, 0.35));
      const pGeoZ = trackGeo(new THREE.BoxGeometry(0.35, 0.65, b.d + 0.65));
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

    const acGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.9, 1.3));
    const ac = new THREE.Mesh(acGeo, mats.metalDarkMat);
    ac.position.set(b.w * 0.22, b.h + 0.8, -b.d * 0.15);
    group.add(ac);

    const antGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6));
    const ant = new THREE.Mesh(antGeo, mats.metalDarkMat);
    ant.position.set(-b.w * 0.28, b.h + 1.9, b.d * 0.22);
    group.add(ant);
  }

  return { group, disposables };
}

export function buildContainerGroup(
  c: W3Container,
  baseY: number,
  mats: WorldMaterialLibrary
): { group: THREE.Group; disposables: (THREE.BufferGeometry | THREE.Material)[] } {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const mat = mats.containerMat.clone();
  mat.color.setHex(c.color);
  disposables.push(mat);

  const group = new THREE.Group();
  group.position.set(c.x, baseY, c.z);

  const baseGeo = trackGeo(new THREE.BoxGeometry(c.w + 0.2, 0.9, c.d + 0.2));
  const base = new THREE.Mesh(baseGeo, mats.metalDarkMat);
  base.position.y = -0.35;
  base.receiveShadow = true;
  group.add(base);

  if (c.openEnds === 'closed') {
    const bodyGeo = trackGeo(new THREE.BoxGeometry(c.w, c.h, c.d));
    const trimGeo = trackGeo(new THREE.BoxGeometry(c.w + 0.14, 0.24, c.d + 0.14));
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.y = c.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const topTrim = new THREE.Mesh(trimGeo, mats.metalDarkMat);
    topTrim.position.y = c.h - 0.08;
    group.add(body, topTrim);
    return { group, disposables };
  }

  // Hollow Walk-Through / Open-Front Shipping Container
  const wallT = 0.24;
  const deckGeo = trackGeo(new THREE.BoxGeometry(c.w - 0.04, 0.14, c.d - 0.04));
  const deck = new THREE.Mesh(deckGeo, mats.interiorFloorMat);
  deck.position.y = 0.07;
  deck.receiveShadow = true;
  group.add(deck);

  const roofGeo = trackGeo(new THREE.BoxGeometry(c.w, 0.2, c.d));
  const roof = new THREE.Mesh(roofGeo, mat);
  roof.position.y = c.h - 0.08;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  const trimGeo = trackGeo(new THREE.BoxGeometry(c.w + 0.12, 0.16, c.d + 0.12));
  const topTrim = new THREE.Mesh(trimGeo, mats.metalDarkMat);
  topTrim.position.y = c.h - 0.03;
  group.add(topTrim);

  if (c.rot90) {
    // Runs along Z (ends are -Z and +Z)
    const sideGeo = trackGeo(new THREE.BoxGeometry(wallT, c.h, c.d));
    const sL = new THREE.Mesh(sideGeo, mat);
    sL.position.set(-c.w / 2 + wallT / 2, c.h / 2, 0);
    sL.castShadow = true;
    sL.receiveShadow = true;
    const sR = new THREE.Mesh(sideGeo, mat);
    sR.position.set(c.w / 2 - wallT / 2, c.h / 2, 0);
    sR.castShadow = true;
    sR.receiveShadow = true;
    group.add(sL, sR);

    if (c.openEnds === 'front') {
      const backGeo = trackGeo(new THREE.BoxGeometry(c.w, c.h, wallT));
      const back = new THREE.Mesh(backGeo, mat);
      back.position.set(0, c.h / 2, -c.d / 2 + wallT / 2);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);
    }
  } else {
    // Runs along X (ends are -X and +X)
    const sideGeo = trackGeo(new THREE.BoxGeometry(c.w, c.h, wallT));
    const sT = new THREE.Mesh(sideGeo, mat);
    sT.position.set(0, c.h / 2, -c.d / 2 + wallT / 2);
    sT.castShadow = true;
    sT.receiveShadow = true;
    const sB = new THREE.Mesh(sideGeo, mat);
    sB.position.set(0, c.h / 2, c.d / 2 - wallT / 2);
    sB.castShadow = true;
    sB.receiveShadow = true;
    group.add(sT, sB);

    if (c.openEnds === 'front') {
      const backGeo = trackGeo(new THREE.BoxGeometry(wallT, c.h, c.d));
      const back = new THREE.Mesh(backGeo, mat);
      back.position.set(-c.w / 2 + wallT / 2, c.h / 2, 0);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);
    }
  }

  // Subtle corner steel beams
  const beamGeo = trackGeo(new THREE.BoxGeometry(0.18, c.h, 0.18));
  const corners: Array<[number, number]> = [
    [-c.w / 2 + 0.09, -c.d / 2 + 0.09],
    [c.w / 2 - 0.09, -c.d / 2 + 0.09],
    [-c.w / 2 + 0.09, c.d / 2 - 0.09],
    [c.w / 2 - 0.09, c.d / 2 - 0.09],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(beamGeo, mats.metalDarkMat);
    post.position.set(cx, c.h / 2, cz);
    group.add(post);
  }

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

export interface VehicleRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelPivots: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  boostFlame: THREE.Group;
  taillightMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * High-detail 3D procedural drivable vehicle assembly (12+ distinct parts per chassis)
 * Facing +Z forward so `root.rotation.y = yaw` matches soldier/camera yaw conventions.
 */
export function createVehicleRig(
  kind: W3VehicleKind,
  shadowTex: THREE.CanvasTexture
): VehicleRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const paintColor =
    kind === 'jeep' ? 0x3b593f : kind === 'buggy' ? 0xea8c1e : 0x0284c7;
  const paintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: paintColor,
      roughness: kind === 'coupe' ? 0.22 : 0.38,
      metalness: kind === 'coupe' ? 0.65 : 0.42,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.72,
    })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14171c,
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.85,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.62,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    })
  );

  // Soft Ground Contact Shadow under chassis
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.4, 5.4)),
    shadowMat
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.05;
  root.add(shadowDisc);

  // Chassis + Bodywork + Cabin customized per vehicle class
  if (kind === 'jeep') {
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.36, 4.4)), darkMetalMat);
    base.position.y = 0.62;
    base.castShadow = true;
    chassisGroup.add(base);

    const lowerBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.72, 4.25)), paintMat);
    lowerBody.position.y = 1.08;
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    chassisGroup.add(lowerBody);

    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.84, 2.25)), paintMat);
    cabin.position.set(0, 1.78, -0.35);
    cabin.castShadow = true;
    chassisGroup.add(cabin);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.02, 0.14, 2.38)), darkMetalMat);
    roof.position.set(0, 2.23, -0.35);
    chassisGroup.add(roof);

    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.62, 0.12)), glassMat);
    windshield.position.set(0, 1.78, 0.78);
    windshield.rotation.x = -0.22;
    chassisGroup.add(windshield);

    const bullbar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.95, 0.32, 0.24)), darkMetalMat);
    bullbar.position.set(0, 0.9, 2.22);
    chassisGroup.add(bullbar);

    const spareTire = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12)),
      tireMat
    );
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.25, -2.26);
    chassisGroup.add(spareTire);
  } else if (kind === 'buggy') {
    const tub = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.48, 3.65)), darkMetalMat);
    tub.position.y = 0.65;
    tub.castShadow = true;
    chassisGroup.add(tub);

    const hood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.38, 1.65)), paintMat);
    hood.position.set(0, 0.95, 0.95);
    hood.rotation.x = 0.14;
    hood.castShadow = true;
    chassisGroup.add(hood);

    const engineBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 0.54, 1.1)), paintMat);
    engineBlock.position.set(0, 1.04, -1.22);
    engineBlock.castShadow = true;
    chassisGroup.add(engineBlock);

    // Tubular roll cage bars
    const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8));
    [
      [-0.74, -0.35],
      [0.74, -0.35],
      [-0.74, 0.45],
      [0.74, 0.45],
    ].forEach(([px, pz]) => {
      const bar = new THREE.Mesh(pillarGeo, darkMetalMat);
      bar.position.set(px, 1.32, pz);
      chassisGroup.add(bar);
    });
    const cageRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.58, 0.1, 1.15)), paintMat);
    cageRoof.position.set(0, 1.84, 0.05);
    chassisGroup.add(cageRoof);
  } else {
    // Sleek Sport Coupe
    const underbody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 0.3, 4.35)), darkMetalMat);
    underbody.position.y = 0.48;
    chassisGroup.add(underbody);

    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.04, 0.56, 4.3)), paintMat);
    hull.position.y = 0.85;
    hull.castShadow = true;
    hull.receiveShadow = true;
    chassisGroup.add(hull);

    const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 0.56, 2.05)), glassMat);
    cabin.position.set(0, 1.34, -0.22);
    chassisGroup.add(cabin);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.12, 1.6)), paintMat);
    roof.position.set(0, 1.63, -0.3);
    roof.castShadow = true;
    chassisGroup.add(roof);

    const spoilerWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 0.09, 0.34)), darkMetalMat);
    spoilerWing.position.set(0, 1.34, -2.02);
    chassisGroup.add(spoilerWing);
  }

  // Headlights (+Z front) & Taillights (-Z rear)
  const frontZ = kind === 'buggy' ? 1.85 : 2.18;
  const rearZ = kind === 'buggy' ? -1.85 : -2.18;
  const hlGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.12));
  [-0.68, 0.68].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, 0.96, frontZ);
    chassisGroup.add(hl);
    const tl = new THREE.Mesh(hlGeo, taillightMat);
    tl.position.set(hx, 0.98, rearZ);
    chassisGroup.add(tl);
  });

  // 4 Wheels (Front pair pivot on Y for visual steering + all 4 spin around X!)
  const wheelR = kind === 'jeep' ? 0.52 : kind === 'buggy' ? 0.48 : 0.42;
  const wheelW = kind === 'buggy' ? 0.36 : 0.3;
  const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(wheelR * 0.54, wheelR * 0.54, wheelW + 0.04, 10));
  rimGeo.rotateZ(Math.PI / 2);

  const trackHalfW = kind === 'buggy' ? 0.98 : 1.06;
  const frontAxleZ = kind === 'buggy' ? 1.32 : 1.44;
  const rearAxleZ = kind === 'buggy' ? -1.32 : -1.42;

  const wheelCoords: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -trackHalfW, z: frontAxleZ, isFront: true },
    { x: trackHalfW, z: frontAxleZ, isFront: true },
    { x: -trackHalfW, z: rearAxleZ, isFront: false },
    { x: trackHalfW, z: rearAxleZ, isFront: false },
  ];

  const wheelPivots: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  for (const wc of wheelCoords) {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(wc.x, wheelR, wc.z);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);
    steerGroup.add(spinGroup);
    root.add(steerGroup);
    wheelPivots.push(spinGroup);
    if (wc.isFront) frontSteerPivots.push(steerGroup);
  }

  // Turbo / Nitro Exhaust Boost Flame
  const boostFlame = new THREE.Group();
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.85, 8));
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    })
  );
  [-0.38, 0.38].forEach((ex) => {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(ex, 0.56, rearZ - 0.38);
    boostFlame.add(f);
  });
  boostFlame.visible = false;
  chassisGroup.add(boostFlame);

  return {
    root,
    chassisGroup,
    wheelPivots,
    frontSteerPivots,
    boostFlame,
    taillightMat,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
