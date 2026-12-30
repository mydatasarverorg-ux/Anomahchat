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
    fogDensity: 0.002,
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
    fogDensity: 0.0021,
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
    fogDensity: 0.0023,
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
    fogDensity: 0.0022,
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
  airfield: {
    skyTop: 0x1e4478,
    skyMid: 0x6b9cc4,
    skyHorizon: 0xd8e4ee,
    fogColor: 0xc4d3df,
    fogDensity: 0.0019,
    sunColor: 0xfff5dc,
    sunIntensity: 2.4,
    hemiSky: 0xb2d8f7,
    hemiGround: 0x4c5446,
    hemiIntensity: 1.05,
    waterColor: 0x155d7a,
    groundBaseHex: '#526148',
    groundAltHex: '#43503b',
    groundHillHex: '#6b755c',
    shoreHex: '#9e9784',
    roadHex: '#333942',
    rockColor: 0x646e78,
    trunkColor: 0x57402a,
    foliageBase: 0x325e34,
    foliageTip: 0x4f8746,
    stormColor: 0x38bdf8,
    mountainColor: 0x5e707d,
  },
  caldera: {
    skyTop: 0x1f0c0a,
    skyMid: 0x6e2414,
    skyHorizon: 0xd96b27,
    fogColor: 0x6b2f1d,
    fogDensity: 0.0024,
    sunColor: 0xffb36b,
    sunIntensity: 2.35,
    hemiSky: 0xff9a5c,
    hemiGround: 0x2b1815,
    hemiIntensity: 0.95,
    waterColor: 0xd9480f,
    groundBaseHex: '#2f2928',
    groundAltHex: '#3d3330',
    groundHillHex: '#57423a',
    shoreHex: '#7c2d12',
    roadHex: '#1f1c1b',
    rockColor: 0x362f2d,
    trunkColor: 0x2b2421,
    foliageBase: 0x4a3428,
    foliageTip: 0x8a4b29,
    stormColor: 0xf97316,
    mountainColor: 0x2c1b18,
  },
  jungle: {
    skyTop: 0x0f3b31,
    skyMid: 0x2d785f,
    skyHorizon: 0x8ed1ae,
    fogColor: 0x6db393,
    fogDensity: 0.0024,
    sunColor: 0xf2ffcf,
    sunIntensity: 2.25,
    hemiSky: 0x9ef0c8,
    hemiGround: 0x233824,
    hemiIntensity: 1.15,
    waterColor: 0x1b5e4c,
    groundBaseHex: '#295735',
    groundAltHex: '#34693b',
    groundHillHex: '#4f7a44',
    shoreHex: '#6e6547',
    roadHex: '#574f3b',
    rockColor: 0x576154,
    trunkColor: 0x4a3520,
    foliageBase: 0x14532d,
    foliageTip: 0x22c55e,
    stormColor: 0x2dd4bf,
    mountainColor: 0x295443,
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

function configureDataTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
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
  runwayMat: THREE.MeshStandardMaterial;
  bridgeMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial;
  crateMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  trunkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  grassMat: THREE.MeshStandardMaterial;
  buildingBaseMat: THREE.MeshStandardMaterial;
  interiorFloorMat: THREE.MeshStandardMaterial;
  interiorPropMat: THREE.MeshStandardMaterial;
  interiorLightMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
  sandbagMat: THREE.MeshStandardMaterial;
  containerMat: THREE.MeshStandardMaterial;
  mountainMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  materials: THREE.Material[];
  updateShaderTime: (timeSec: number) => void;
  dispose: () => void;
}

export function createWorldMaterials(
  mapId: RoyaleMapId,
  maxAniso: number
): WorldMaterialLibrary {
  const spec = BIOME_SPECS[mapId];
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const sharedTimeUniform = { value: 0 };

  const trackTex = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Ground detail texture + bump relief (multiplied by vertex colors)
  const [gCanvas, gCtx] = makeCanvas(256);
  const [gBumpCanvas, gBumpCtx] = makeCanvas(256);
  gCtx.fillStyle = '#ebebeb';
  gCtx.fillRect(0, 0, 256, 256);
  gBumpCtx.fillStyle = '#808080';
  gBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 196 + Math.floor(Math.random() * 58);
    gCtx.fillStyle = `rgba(${v},${v},${v},0.36)`;
    gCtx.fillRect(x, y, mapId === 'harbor' ? 3 : 2, mapId === 'harbor' ? 3 : 4);
    const bv = 92 + Math.floor(Math.random() * 88);
    gBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gBumpCtx.fillRect(x, y, 3, 3);
  }
  if (mapId === 'harbor' || mapId === 'airfield') {
    gCtx.strokeStyle = 'rgba(0,0,0,0.16)';
    gCtx.lineWidth = 2;
    gBumpCtx.strokeStyle = '#383838';
    gBumpCtx.lineWidth = 2;
    for (let p = 0; p < 256; p += 64) {
      gCtx.beginPath();
      gCtx.moveTo(p, 0);
      gCtx.lineTo(p, 256);
      gCtx.moveTo(0, p);
      gCtx.lineTo(256, p);
      gCtx.stroke();
      gBumpCtx.beginPath();
      gBumpCtx.moveTo(p, 0);
      gBumpCtx.lineTo(p, 256);
      gBumpCtx.moveTo(0, p);
      gBumpCtx.lineTo(256, p);
      gBumpCtx.stroke();
    }
  }
  const terrainTex = trackTex(configureColorTex(gCanvas, 56, 56, maxAniso));
  const terrainBumpTex = trackTex(configureDataTex(gBumpCanvas, 56, 56, maxAniso));

  // 2. Crate wood texture + plank relief bump map
  const [cCanvas, cCtx] = makeCanvas(128);
  const [cBumpCanvas, cBumpCtx] = makeCanvas(128);
  cCtx.fillStyle = mapId === 'harbor' ? '#36587a' : mapId === 'snow' ? '#586d84' : '#8a5d32';
  cCtx.fillRect(0, 0, 128, 128);
  cBumpCtx.fillStyle = '#909090';
  cBumpCtx.fillRect(0, 0, 128, 128);
  cCtx.strokeStyle = 'rgba(0,0,0,0.24)';
  cCtx.lineWidth = 3;
  cBumpCtx.strokeStyle = '#404040';
  cBumpCtx.lineWidth = 3;
  for (let y = 16; y < 128; y += 22) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(128, y);
    cCtx.stroke();
    cBumpCtx.beginPath();
    cBumpCtx.moveTo(0, y);
    cBumpCtx.lineTo(128, y);
    cBumpCtx.stroke();
  }
  cCtx.strokeStyle = mapId === 'harbor' ? '#1c2f42' : '#4a2e14';
  cCtx.lineWidth = 14;
  cCtx.strokeRect(4, 4, 120, 120);
  cBumpCtx.strokeStyle = '#dcdcdc';
  cBumpCtx.lineWidth = 14;
  cBumpCtx.strokeRect(4, 4, 120, 120);
  cCtx.lineWidth = 8;
  cCtx.beginPath();
  cCtx.moveTo(12, 12);
  cCtx.lineTo(116, 116);
  cCtx.moveTo(116, 12);
  cCtx.lineTo(12, 116);
  cCtx.stroke();
  cBumpCtx.lineWidth = 8;
  cBumpCtx.beginPath();
  cBumpCtx.moveTo(12, 12);
  cBumpCtx.lineTo(116, 116);
  cBumpCtx.moveTo(116, 12);
  cBumpCtx.lineTo(12, 116);
  cBumpCtx.stroke();
  const crateTex = trackTex(configureColorTex(cCanvas, 1, 1, maxAniso));
  const crateBumpTex = trackTex(configureDataTex(cBumpCanvas, 1, 1, maxAniso));

  // 3. Corrugated shipping container albedo + vertical steel rib bump map
  const [ctCanvas, ctCtx] = makeCanvas(128);
  const [ctBumpCanvas, ctBumpCtx] = makeCanvas(128);
  ctCtx.fillStyle = '#ffffff';
  ctCtx.fillRect(0, 0, 128, 128);
  ctBumpCtx.fillStyle = '#808080';
  ctBumpCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 12) {
    ctCtx.fillStyle = 'rgba(0,0,0,0.18)';
    ctCtx.fillRect(x, 0, 5, 128);
    ctCtx.fillStyle = 'rgba(255,255,255,0.15)';
    ctCtx.fillRect(x + 5, 0, 3, 128);
    ctBumpCtx.fillStyle = '#303030';
    ctBumpCtx.fillRect(x, 0, 5, 128);
    ctBumpCtx.fillStyle = '#dedede';
    ctBumpCtx.fillRect(x + 5, 0, 5, 128);
  }
  ctCtx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctCtx.lineWidth = 6;
  ctCtx.strokeRect(3, 3, 122, 122);
  const containerTex = trackTex(configureColorTex(ctCanvas, 2, 1, maxAniso));
  const containerBumpTex = trackTex(configureDataTex(ctBumpCanvas, 2, 1, maxAniso));

  // 4. Stucco/concrete wall texture + subtle masonry relief bump
  const [bCanvas, bCtx] = makeCanvas(128);
  const [bBumpCanvas, bBumpCtx] = makeCanvas(128);
  bCtx.fillStyle = '#efefef';
  bCtx.fillRect(0, 0, 128, 128);
  bBumpCtx.fillStyle = '#848484';
  bBumpCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    const v = 212 + Math.floor(Math.random() * 38);
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, 3, 3);
    const bv = 104 + Math.floor(Math.random() * 56);
    bBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bBumpCtx.fillRect(x, y, 3, 3);
  }
  bCtx.fillStyle = 'rgba(0,0,0,0.1)';
  bCtx.fillRect(0, 108, 128, 20);
  const wallTex = trackTex(configureColorTex(bCanvas, 2, 1, maxAniso));
  const wallBumpTex = trackTex(configureDataTex(bBumpCanvas, 2, 1, maxAniso));

  // 5. Interior floor tile/plank texture
  const [flCanvas, flCtx] = makeCanvas(128);
  flCtx.fillStyle = mapId === 'harbor' ? '#475569' : mapId === 'snow' ? '#5c4b3d' : '#785a40';
  flCtx.fillRect(0, 0, 128, 128);
  flCtx.strokeStyle = 'rgba(0,0,0,0.28)';
  flCtx.lineWidth = 2;
  for (let p = 0; p < 128; p += 32) {
    flCtx.beginPath();
    flCtx.moveTo(0, p);
    flCtx.lineTo(128, p);
    flCtx.moveTo(p, 0);
    flCtx.lineTo(p, 128);
    flCtx.stroke();
  }
  for (let i = 0; i < 650; i++) {
    flCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    flCtx.fillRect(Math.random() * 128, Math.random() * 128, 6, 2);
  }
  const interiorFloorTex = trackTex(configureColorTex(flCanvas, 3, 3, maxAniso));

  // 6. Painted Highway Road Texture (U across width, V repeating along highway length)
  const [rCanvas, rCtx] = makeCanvas(256);
  rCtx.fillStyle = spec.roadHex;
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  if (mapId !== 'dunes' && mapId !== 'jungle') {
    // Edge white shoulder lines
    rCtx.fillStyle = 'rgba(241, 245, 249, 0.45)';
    rCtx.fillRect(10, 0, 6, 256);
    rCtx.fillRect(240, 0, 6, 256);
    // Dashed center yellow stripe
    rCtx.fillStyle = 'rgba(250, 204, 21, 0.72)';
    rCtx.fillRect(123, 24, 10, 96);
    rCtx.fillRect(123, 152, 10, 88);
  } else {
    // Tire ruts for dirt/sand roads
    rCtx.fillStyle = 'rgba(0,0,0,0.16)';
    rCtx.fillRect(62, 0, 24, 256);
    rCtx.fillRect(170, 0, 24, 256);
  }
  const roadTex = trackTex(configureColorTex(rCanvas, 1, 1, maxAniso));

  // 6b. Airport Runway Markings Texture
  const [rwCanvas, rwCtx] = makeCanvas(256);
  rwCtx.fillStyle = '#2b303a';
  rwCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    rwCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
    rwCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  rwCtx.fillStyle = '#f8fafc';
  rwCtx.fillRect(8, 0, 8, 256);
  rwCtx.fillRect(240, 0, 8, 256);
  rwCtx.fillRect(122, 20, 12, 88);
  rwCtx.fillRect(122, 148, 12, 88);
  const runwayTex = trackTex(configureColorTex(rwCanvas, 1, 14, maxAniso));

  // 7. Water / Lava Shimmer Ripple Texture
  const [wCanvas, wCtx] = makeCanvas(128);
  wCtx.fillStyle = '#ffffff';
  wCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const w = 14 + Math.random() * 28;
    wCtx.fillStyle =
      mapId === 'caldera' ? 'rgba(255, 220, 90, 0.42)' : 'rgba(185,240,255,0.34)';
    wCtx.fillRect(x, y, w, 2.5);
  }
  const waterTex = trackTex(configureColorTex(wCanvas, 48, 48, maxAniso));

  // 8. Swaying Grass Tuft Alpha Texture (for InstancedMesh ground cover)
  const [grCanvas, grCtx] = makeCanvas(128);
  grCtx.clearRect(0, 0, 128, 128);
  const bladeColor =
    mapId === 'dunes'
      ? '#b3904c'
      : mapId === 'snow'
      ? '#a8c2c7'
      : mapId === 'caldera'
      ? '#593326'
      : mapId === 'jungle'
      ? '#166534'
      : mapId === 'harbor' || mapId === 'airfield'
      ? '#3d6e58'
      : '#5ea344';
  const bladeTip =
    mapId === 'dunes'
      ? '#d9bd73'
      : mapId === 'snow'
      ? '#e2f1f5'
      : mapId === 'caldera'
      ? '#a14b27'
      : mapId === 'jungle'
      ? '#4ade80'
      : '#8fd158';
  for (let b = 0; b < 11; b++) {
    const bx = 14 + b * 10 + (Math.random() - 0.5) * 6;
    const lean = (Math.random() - 0.5) * 24;
    const h = 58 + Math.random() * 54;
    const grad = grCtx.createLinearGradient(bx, 128, bx + lean, 128 - h);
    grad.addColorStop(0, bladeColor);
    grad.addColorStop(1, bladeTip);
    grCtx.fillStyle = grad;
    grCtx.beginPath();
    grCtx.moveTo(bx - 6, 128);
    grCtx.lineTo(bx + lean, 128 - h);
    grCtx.lineTo(bx + 6, 128);
    grCtx.closePath();
    grCtx.fill();
  }
  const grassTex = trackTex(configureColorTex(grCanvas, 1, 1, maxAniso));
  grassTex.wrapS = THREE.ClampToEdgeWrapping;
  grassTex.wrapT = THREE.ClampToEdgeWrapping;

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      bumpMap: terrainBumpTex,
      bumpScale: mapId === 'snow' ? 0.25 : 0.44,
      vertexColors: true,
      roughness: mapId === 'snow' ? 0.7 : mapId === 'harbor' || mapId === 'airfield' ? 0.84 : 0.9,
      metalness: 0.04,
    })
  );

  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const runwayMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: runwayTex,
      roughness: 0.82,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const bridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'snow' ? 0x6b7c8e : mapId === 'caldera' ? 0x3b2d2a : 0x695a4b,
      roughness: 0.82,
      metalness: 0.12,
    })
  );

  const isLava = mapId === 'caldera';
  // Animated Shader-Enhanced Water / Lava Material (keeps Three.js fog & environment reflections!)
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.waterColor,
      map: waterTex,
      emissive: isLava ? 0xff4500 : 0x000000,
      emissiveIntensity: isLava ? 0.75 : 0,
      roughness: isLava ? 0.35 : 0.14,
      metalness: isLava ? 0.12 : 0.34,
      transparent: !isLava,
      opacity: isLava ? 1.0 : 0.86,
    })
  );
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vWaveCrest;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float waveA = sin(position.x * 0.075 + uTime * 1.45) * 0.24;
        float waveB = cos(position.z * 0.095 - uTime * 1.2) * 0.18;
        float waveC = sin((position.x + position.z) * 0.16 + uTime * 2.0) * 0.09;
        transformed.y += waveA + waveB + waveC;
        vWaveCrest = (waveA + waveB + waveC) * 1.6;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vWaveCrest;`
      )
      .replace(
        '#include <color_fragment>',
        isLava
          ? `#include <color_fragment>
            float crest = smoothstep(0.12, 0.52, vWaveCrest);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.82, 0.24), crest * 0.65);`
          : `#include <color_fragment>
            float crest = smoothstep(0.18, 0.55, vWaveCrest);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.93, 1.0), crest * 0.28);`
      );
  };

  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: crateTex,
      bumpMap: crateBumpTex,
      bumpScale: 0.08,
      roughness: 0.76,
      metalness: 0.1,
    })
  );

  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.rockColor,
      bumpMap: terrainBumpTex,
      bumpScale: 0.28,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    })
  );

  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.trunkColor,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
      flatShading: true,
    })
  );

  // Wind-swaying instanced grass material
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.0,
    })
  );
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayWeight = clamp(uv.y, 0.0, 1.0);
        float swayPhase = uTime * 2.2 + position.x * 2.5;
        #ifdef USE_INSTANCING
          swayPhase += instanceMatrix[3][0] * 0.22 + instanceMatrix[3][2] * 0.18;
        #endif
        transformed.x += sin(swayPhase) * 0.24 * swayWeight * swayWeight;
        transformed.z += cos(swayPhase * 0.85) * 0.14 * swayWeight * swayWeight;`
      );
  };

  const buildingBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: wallBumpTex,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );

  const interiorFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: interiorFloorTex,
      roughness: 0.78,
      metalness: 0.06,
    })
  );

  const interiorPropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'harbor' ? 0x334155 : 0x6b4f35,
      roughness: 0.8,
      metalness: 0.12,
    })
  );

  const interiorLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );

  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        mapId === 'valley'
          ? 0x7c3e2e
          : mapId === 'dunes'
          ? 0x997047
          : mapId === 'snow'
          ? 0xd9e6f2
          : 0x263344,
      roughness: 0.7,
      metalness: 0.16,
      side: THREE.DoubleSide,
    })
  );

  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'harbor' ? 0x7dd3fc : 0x93c5fd,
      emissive: mapId === 'harbor' ? 0x0ea5e9 : 0x1e3a5f,
      emissiveIntensity: mapId === 'harbor' ? 0.35 : 0.18,
      roughness: 0.12,
      metalness: 0.7,
      transparent: true,
      opacity: 0.45,
    })
  );

  const metalDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x242c37,
      roughness: 0.4,
      metalness: 0.74,
    })
  );

  const sandbagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mapId === 'snow' ? 0x8f9aa8 : 0x9c8b68,
      bumpMap: terrainBumpTex,
      bumpScale: 0.12,
      roughness: 0.95,
      metalness: 0.0,
    })
  );

  const containerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: containerTex,
      bumpMap: containerBumpTex,
      bumpScale: 0.14,
      roughness: 0.44,
      metalness: 0.48,
      side: THREE.DoubleSide,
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
    runwayMat,
    bridgeMat,
    waterMat,
    crateMat,
    rockMat,
    trunkMat,
    foliageMat,
    grassMat,
    buildingBaseMat,
    interiorFloorMat,
    interiorPropMat,
    interiorLightMat,
    roofMat,
    windowMat,
    metalDarkMat,
    sandbagMat,
    containerMat,
    mountainMat,
    textures,
    materials,
    updateShaderTime: (timeSec: number) => {
      sharedTimeUniform.value = timeSec;
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
