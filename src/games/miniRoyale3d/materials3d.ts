import * as THREE from 'three';
import type { RoyaleMapId } from '../anomahRoyale/maps';

export interface BiomeVisualSpec {
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  waterColor: number;
  groundBaseHex: string;
  groundAltHex: string;
  groundHillHex: string;
  shoreHex: string;
  roadHex: string;
  rockColor: number;
  trunkColor: number;
  foliageBase: number;
  foliageTip: number;
  stormColor: number;
  mountainColor: number;
}

export const BIOME_SPECS: Record<RoyaleMapId, BiomeVisualSpec> = {
  valley: {
    skyTop: 0x1d4e89,
    skyMid: 0x5aa3d6,
    skyHorizon: 0xbde0f2,
    fogColor: 0xaad2e6,
    fogDensity: 0.0038,
    sunColor: 0xfff2d6,
    sunIntensity: 2.35,
    hemiSky: 0x99d1ff,
    hemiGround: 0x455a34,
    hemiIntensity: 1.05,
    waterColor: 0x146c8e,
    groundBaseHex: '#3f6a3c',
    groundAltHex: '#4f7d42',
    groundHillHex: '#6c7c52',
    shoreHex: '#c2aa7e',
    roadHex: '#494e56',
    rockColor: 0x6c7580,
    trunkColor: 0x5c3e26,
    foliageBase: 0x266134,
    foliageTip: 0x3b8a42,
    stormColor: 0x38bdf8,
    mountainColor: 0x587182,
  },
  dunes: {
    skyTop: 0x2d4b8c,
    skyMid: 0xbd7d54,
    skyHorizon: 0xf4c892,
    fogColor: 0xe6be8a,
    fogDensity: 0.004,
    sunColor: 0xffd79c,
    sunIntensity: 2.6,
    hemiSky: 0xffd9b0,
    hemiGround: 0x8a5b32,
    hemiIntensity: 1.0,
    waterColor: 0x1f828a,
    groundBaseHex: '#c7975c',
    groundAltHex: '#b8844c',
    groundHillHex: '#d9b17b',
    shoreHex: '#deb882',
    roadHex: '#7d6245',
    rockColor: 0x9b6e44,
    trunkColor: 0x6b4b2d,
    foliageBase: 0x3f6e29,
    foliageTip: 0x659938,
    stormColor: 0xfb923c,
    mountainColor: 0xa47451,
  },
  harbor: {
    skyTop: 0x0b152a,
    skyMid: 0x1b375c,
    skyHorizon: 0x3c6a8f,
    fogColor: 0x2b4b69,
    fogDensity: 0.0044,
    sunColor: 0xd9ebff,
    sunIntensity: 1.9,
    hemiSky: 0x69b8f5,
    hemiGround: 0x232f40,
    hemiIntensity: 1.05,
    waterColor: 0x0c3c5c,
    groundBaseHex: '#333f4f',
    groundAltHex: '#2c3745',
    groundHillHex: '#465466',
    shoreHex: '#4d5b6e',
    roadHex: '#222833',
    rockColor: 0x526072,
    trunkColor: 0x454e59,
    foliageBase: 0x1b5e63,
    foliageTip: 0x2a888c,
    stormColor: 0xc084fc,
    mountainColor: 0x223248,
  },
  snow: {
    skyTop: 0x335c88,
    skyMid: 0x8db2d6,
    skyHorizon: 0xdcebf7,
    fogColor: 0xcde0f0,
    fogDensity: 0.0041,
    sunColor: 0xf7fbff,
    sunIntensity: 2.2,
    hemiSky: 0xd8ecff,
    hemiGround: 0x6b7f96,
    hemiIntensity: 1.25,
    waterColor: 0x1d4f73,
    groundBaseHex: '#d9e5f0',
    groundAltHex: '#c6d6e6',
    groundHillHex: '#eef4fa',
    shoreHex: '#9cb0c4',
    roadHex: '#526070',
    rockColor: 0x6a788a,
    trunkColor: 0x4d3a2d,
    foliageBase: 0x1e4c4a,
    foliageTip: 0x8cb8bf,
    stormColor: 0x60a5fa,
    mountainColor: 0x8ea6bf,
  },
};

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export interface WorldMaterialLibrary {
  terrainMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  bridgeMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial;
  crateMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  trunkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  buildingBaseMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
  sandbagMat: THREE.MeshStandardMaterial;
  containerMat: THREE.MeshStandardMaterial;
  mountainMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  materials: THREE.Material[];
  dispose: () => void;
}

export function createWorldMaterials(
  mapId: RoyaleMapId,
  maxAniso: number
): WorldMaterialLibrary {
  const spec = BIOME_SPECS[mapId];
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Subtle neutral ground detail texture (multiplied by rich terrain vertex colors!)
  const [gCanvas, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#e6e6e6';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 200 + Math.floor(Math.random() * 55);
    gCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    gCtx.fillRect(x, y, mapId === 'harbor' ? 3 : 2, mapId === 'harbor' ? 3 : 4);
  }
  if (mapId === 'harbor') {
    gCtx.strokeStyle = 'rgba(0,0,0,0.16)';
    gCtx.lineWidth = 2;
    for (let p = 0; p < 256; p += 64) {
      gCtx.beginPath();
      gCtx.moveTo(p, 0);
      gCtx.lineTo(p, 256);
      gCtx.moveTo(0, p);
      gCtx.lineTo(256, p);
      gCtx.stroke();
    }
  }
  const terrainTex = trackTex(configureColorTex(gCanvas, 28, 28, maxAniso));

  // 2. Crate wood texture with diagonal brace & corner frame
  const [cCanvas, cCtx] = makeCanvas(128);
  cCtx.fillStyle = mapId === 'harbor' ? '#36587a' : mapId === 'snow' ? '#586d84' : '#8a5d32';
  cCtx.fillRect(0, 0, 128, 128);
  cCtx.strokeStyle = 'rgba(0,0,0,0.22)';
  cCtx.lineWidth = 3;
  for (let y = 16; y < 128; y += 22) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(128, y);
    cCtx.stroke();
  }
  cCtx.strokeStyle = mapId === 'harbor' ? '#1c2f42' : '#4a2e14';
  cCtx.lineWidth = 14;
  cCtx.strokeRect(4, 4, 120, 120);
  cCtx.lineWidth = 8;
  cCtx.beginPath();
  cCtx.moveTo(12, 12);
  cCtx.lineTo(116, 116);
  cCtx.moveTo(116, 12);
  cCtx.lineTo(12, 116);
  cCtx.stroke();
  const crateTex = trackTex(configureColorTex(cCanvas, 1, 1, maxAniso));

  // 3. Corrugated shipping container texture (multiplied by container instance color)
  const [ctCanvas, ctCtx] = makeCanvas(128);
  ctCtx.fillStyle = '#ffffff';
  ctCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 12) {
    ctCtx.fillStyle = 'rgba(0,0,0,0.16)';
    ctCtx.fillRect(x, 0, 5, 128);
    ctCtx.fillStyle = 'rgba(255,255,255,0.14)';
    ctCtx.fillRect(x + 5, 0, 3, 128);
  }
  ctCtx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctCtx.lineWidth = 6;
  ctCtx.strokeRect(3, 3, 122, 122);
  const containerTex = trackTex(configureColorTex(ctCanvas, 2, 1, maxAniso));

  // 4. Stucco/concrete wall texture for buildings
  const [bCanvas, bCtx] = makeCanvas(128);
  bCtx.fillStyle = '#efefef';
  bCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const v = 215 + Math.floor(Math.random() * 35);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  bCtx.fillStyle = 'rgba(0,0,0,0.08)';
  bCtx.fillRect(0, 108, 128, 20);
  const wallTex = trackTex(configureColorTex(bCanvas, 2, 1, maxAniso));

  // 5. Road texture
  const [rCanvas, rCtx] = makeCanvas(128);
  rCtx.fillStyle = spec.roadHex;
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    rCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const roadTex = trackTex(configureColorTex(rCanvas, 1, 1, maxAniso));

  // 6. Water subtle ripple texture
  const [wCanvas, wCtx] = makeCanvas(128);
  wCtx.fillStyle = '#ffffff';
  wCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const w = 14 + Math.random() * 24;
    wCtx.fillStyle = 'rgba(180,235,255,0.28)';
    wCtx.fillRect(x, y, w, 2.5);
  }
  const waterTex = trackTex(configureColorTex(wCanvas, 32, 32, maxAniso));

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: mapId === 'snow' ? 0.72 : mapId === 'harbor' ? 0.85 : 0.92,
      metalness: 0.04,
    })
  );

  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.9,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const bridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'snow' ? 0x6b7c8e : 0x695a4b,
      roughness: 0.84,
      metalness: 0.1,
    })
  );

  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.waterColor,
      map: waterTex,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.84,
    })
  );

  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.rockColor,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    })
  );

  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.trunkColor,
      roughness: 0.94,
      metalness: 0.02,
    })
  );

  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff, // Tinted per-instance with setColorAt!
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    })
  );

  const buildingBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.82,
      metalness: 0.05,
    })
  );

  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'valley' ? 0x7c3e2e : mapId === 'dunes' ? 0x997047 : mapId === 'snow' ? 0xd9e6f2 : 0x263344,
      roughness: 0.72,
      metalness: 0.15,
    })
  );

  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'harbor' ? 0x38bdf8 : 0x1e2c3b,
      emissive: mapId === 'harbor' ? 0x0ea5e9 : 0x000000,
      emissiveIntensity: mapId === 'harbor' ? 0.55 : 0,
      roughness: 0.18,
      metalness: 0.65,
    })
  );

  const metalDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x242c37,
      roughness: 0.42,
      metalness: 0.72,
    })
  );

  const sandbagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'snow' ? 0x8f9aa8 : 0x9c8b68,
      roughness: 0.95,
      metalness: 0.0,
    })
  );

  const containerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: containerTex,
      roughness: 0.48,
      metalness: 0.45,
    })
  );

  const mountainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.mountainColor,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    })
  );

  return {
    terrainMat,
    roadMat,
    bridgeMat,
    waterMat,
    crateMat,
    rockMat,
    trunkMat,
    foliageMat,
    buildingBaseMat,
    roofMat,
    windowMat,
    metalDarkMat,
    sandbagMat,
    containerMat,
    mountainMat,
    textures,
    materials,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
