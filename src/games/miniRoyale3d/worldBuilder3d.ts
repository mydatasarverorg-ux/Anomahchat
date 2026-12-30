import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ROYALE_ROUTES,
  type RoyaleMapId,
  type RoyaleRouteId,
} from '../anomahRoyale/maps';
import {
  BIOME_SPECS,
  createWorldMaterials,
  type WorldMaterialLibrary,
} from './materials3d';
import {
  buildBridgeGroup,
  buildBuildingGroup,
  buildContainerGroup,
  buildCrateMesh,
  buildSandbagWall,
  buildWatchtowerGroup,
} from './models3d';
import {
  W3_HALF,
  W3_OCEAN_SIZE,
  W3_SIZE,
  W3_WATER_LEVEL,
  distToRoad,
  groundHeightAt,
  stateToWorldX,
  stateToWorldZ,
  type W3GraphicsQuality,
  type W3WorldLayout,
} from './types3d';

export interface BuiltWorld3D {
  scene: THREE.Scene;
  mats: WorldMaterialLibrary;
  sunLight: THREE.DirectionalLight;
  waterMesh: THREE.Mesh;
  zoneWall: THREE.Mesh;
  zoneRing: THREE.Mesh;
  applyQuality: (q: W3GraphicsQuality, isSoftwareGl: boolean) => void;
  updateZoneVisual: (cx: number, cz: number, radius: number) => void;
  updateEffects: (nowPerf: number, camX: number, camY: number, camZ: number) => void;
  dispose: () => void;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function createSkyDome(mapId: RoyaleMapId): {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
} {
  const spec = BIOME_SPECS[mapId];
  const geo = new THREE.SphereGeometry(920, 32, 20);
  const sunDir = new THREE.Vector3(85, 115, 62).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(spec.skyTop) },
      midColor: { value: new THREE.Color(spec.skyMid) },
      horizonColor: { value: new THREE.Color(spec.skyHorizon) },
      sunColor: { value: new THREE.Color(spec.sunColor) },
      sunDir: { value: sunDir },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        float t1 = smoothstep(-0.08, 0.24, h);
        float t2 = smoothstep(0.18, 0.84, h);
        vec3 col = mix(horizonColor, midColor, t1);
        col = mix(col, topColor, t2);

        // Volumetric drifting cloud layer in upper hemisphere
        if (h > 0.02) {
          vec2 cloudUv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float c1 = vnoise(cloudUv * 2.2);
          float c2 = vnoise(cloudUv * 4.8 + vec2(3.1, 1.7)) * 0.5;
          float cloudMask = smoothstep(0.68, 1.08, c1 + c2) * smoothstep(0.02, 0.22, h);
          col = mix(col, mix(horizonColor, vec3(1.0), 0.72), cloudMask * 0.42);
        }

        // Solar disc + atmospheric bloom halo
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 16.0) * 0.26;
        col += sunColor * smoothstep(0.9965, 0.9992, sunAmt) * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), geo, mat };
}

export function buildExpansiveWorld3D(
  renderer: THREE.WebGLRenderer,
  layout: W3WorldLayout,
  routeId: RoyaleRouteId,
  initialQuality: W3GraphicsQuality,
  isSoftwareGl: boolean
): BuiltWorld3D {
  const { mapId, seed } = layout;
  const spec = BIOME_SPECS[mapId];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(spec.fogColor);
  scene.fog = new THREE.FogExp2(spec.fogColor, spec.fogDensity);

  const geosToDispose: THREE.BufferGeometry[] = [];
  const matsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  // 1. Studio PMREM reflection environment for realistic metallic weapons & containers
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRt.texture;
  texturesToDispose.push(envRt.texture);
  pmrem.dispose();

  // 2. Materials Library
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const mats = createWorldMaterials(mapId, maxAniso);

  // 3. Dynamic Sky Dome with Sun & Drifting Clouds
  const sky = createSkyDome(mapId);
  geosToDispose.push(sky.geo);
  matsToDispose.push(sky.mat);
  scene.add(sky.mesh);

  // 4. Warm/Cool 3-Point Lighting Rig
  const hemi = new THREE.HemisphereLight(spec.hemiSky, spec.hemiGround, spec.hemiIntensity);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(spec.sunColor, spec.sunIntensity);
  sunLight.position.set(85, 115, 62);
  sunLight.castShadow = initialQuality === 'high' && !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  const sd = 62;
  sunLight.shadow.camera.left = -sd;
  sunLight.shadow.camera.right = sd;
  sunLight.shadow.camera.top = sd;
  sunLight.shadow.camera.bottom = -sd;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(spec.skyMid, 0.55);
  rimLight.position.set(-80, 48, -95);
  scene.add(rimLight);

  // 5. Rolling Expansive 640x640 Island Terrain (high-res 192x192 mesh extending smoothly into ocean)
  const terrainSpan = W3_SIZE + 140;
  const segs = 192;
  const terrainGeo = new THREE.PlaneGeometry(terrainSpan, terrainSpan, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colArray = new Float32Array(posAttr.count * 3);
  const cBase = new THREE.Color(spec.groundBaseHex);
  const cAlt = new THREE.Color(spec.groundAltHex);
  const cHill = new THREE.Color(spec.groundHillHex);
  const cShore = new THREE.Color(spec.shoreHex);
  const cRoad = new THREE.Color(spec.roadHex);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = groundHeightAt(x, z, mapId, seed, false);
    posAttr.setY(i, h);

    // Rich vertex coloring by elevation, shoreline, and road proximity
    const dRoad = distToRoad(x, z, layout.roads);
    if (dRoad < 0.85 && h > W3_WATER_LEVEL + 0.55) {
      const blend = Math.max(0, Math.min(1, dRoad / 0.85));
      _color.copy(cRoad).lerp(cBase, blend * 0.25);
    } else if (h < W3_WATER_LEVEL + 1.1) {
      _color.copy(cShore);
    } else if (h > 4.6) {
      const t = Math.min(1, (h - 4.6) / 6.2);
      _color.copy(cAlt).lerp(cHill, t);
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.035) * Math.cos(z * 0.035);
      _color.copy(cBase).lerp(cAlt, patch);
    }
    colArray[i * 3] = _color.r;
    colArray[i * 3 + 1] = _color.g;
    colArray[i * 3 + 2] = _color.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colArray, 3));
  terrainGeo.computeVertexNormals();
  geosToDispose.push(terrainGeo);

  const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 5b. Terrain-Hugging Painted 3D Highways & Airfield Runway Strip
  for (const r of layout.roads) {
    const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
    if (len < 4) continue;
    const steps = Math.max(6, Math.round(len / 9));
    const dx = (r.x2 - r.x1) / len;
    const dz = (r.z2 - r.z1) / len;
    const nx = -dz * (r.width * 0.48);
    const nz = dx * (r.width * 0.48);

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = r.x1 + (r.x2 - r.x1) * t;
      const cz = r.z1 + (r.z2 - r.z1) * t;
      const lx = cx - nx;
      const lz = cz - nz;
      const rx = cx + nx;
      const rz = cz + nz;
      const ly = Math.max(W3_WATER_LEVEL + 0.35, groundHeightAt(lx, lz, mapId, seed, true)) + 0.09;
      const ry = Math.max(W3_WATER_LEVEL + 0.35, groundHeightAt(rx, rz, mapId, seed, true)) + 0.09;
      positions.push(lx, ly, lz, rx, ry, rz);
      const vCoord = (t * len) / 14;
      uvs.push(0, vCoord, 1, vCoord);
      if (s < steps) {
        const idx = s * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeo.setIndex(indices);
    rGeo.computeVertexNormals();
    geosToDispose.push(rGeo);
    const rMesh = new THREE.Mesh(rGeo, mats.roadMat);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  if (mapId === 'airfield') {
    const rwGeo = new THREE.PlaneGeometry(24, 440);
    rwGeo.rotateX(-Math.PI / 2);
    rwGeo.rotateY(Math.PI / 2);
    geosToDispose.push(rwGeo);
    const runway = new THREE.Mesh(rwGeo, mats.runwayMat);
    runway.position.set(0, 1.21, 0);
    runway.receiveShadow = true;
    scene.add(runway);
  }

  // 6. Subdivided Animated Ocean / Lava Plane
  const waterGeo = new THREE.PlaneGeometry(W3_OCEAN_SIZE, W3_OCEAN_SIZE, 64, 64);
  waterGeo.rotateX(-Math.PI / 2);
  geosToDispose.push(waterGeo);
  const waterMesh = new THREE.Mesh(waterGeo, mats.waterMat);
  waterMesh.position.y = W3_WATER_LEVEL;
  scene.add(waterMesh);

  // 7. Distant Horizon Mountain Ring framing the 640x640 island
  const mtnCount = 44;
  const mtnGeo = new THREE.ConeGeometry(54, 92, 6);
  geosToDispose.push(mtnGeo);
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mats.mountainMat, mtnCount);
  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2 + (i % 3) * 0.05;
    const dist = 465 + ((i * 41) % 135);
    const sx = 0.95 + ((i * 19) % 10) * 0.14;
    const sy = 0.7 + ((i * 29) % 12) * 0.11;
    _pos.set(Math.cos(a) * dist, -5 + sy * 28, Math.sin(a) * dist);
    _euler.set(0, a + i * 0.7, 0);
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sx * 0.85);
    _mat4.compose(_pos, _quat, _scale);
    mtnInst.setMatrixAt(i, _mat4);
  }
  mtnInst.computeBoundingSphere();
  scene.add(mtnInst);

  // 8. Bridges over River
  for (const br of layout.bridges) {
    const built = buildBridgeGroup(br, mats);
    built.disposables.forEach((d) => geosToDispose.push(d));
    scene.add(built.group);
  }

  // 9. Enterable Buildings, Open Shipping Containers, Watchtowers, Sandbags & Crates
  for (const b of layout.buildings) {
    const by = groundHeightAt(b.x, b.z, mapId, seed, false);
    const built = buildBuildingGroup(b, by, mats);
    built.disposables.forEach((d) => {
      if (d instanceof THREE.BufferGeometry) geosToDispose.push(d);
      else matsToDispose.push(d);
    });
    scene.add(built.group);
  }

  for (const c of layout.containers) {
    const cy = groundHeightAt(c.x, c.z, mapId, seed, false);
    const built = buildContainerGroup(c, cy, mats);
    built.disposables.forEach((d) => {
      if (d instanceof THREE.BufferGeometry) geosToDispose.push(d);
      else matsToDispose.push(d);
    });
    scene.add(built.group);
  }

  for (const tw of layout.towers) {
    const ty = groundHeightAt(tw.x, tw.z, mapId, seed, false);
    const built = buildWatchtowerGroup(tw, ty, mats);
    built.disposables.forEach((d) => {
      if (d instanceof THREE.BufferGeometry) geosToDispose.push(d);
      else matsToDispose.push(d);
    });
    scene.add(built.group);
  }

  for (const sb of layout.sandbags) {
    const sy = groundHeightAt(sb.x, sb.z, mapId, seed, false);
    const built = buildSandbagWall(sb, sy, mats);
    built.disposables.forEach((d) => geosToDispose.push(d));
    scene.add(built.group);
  }

  const sharedCrateGeo = new THREE.BoxGeometry(1, 1, 1);
  geosToDispose.push(sharedCrateGeo);
  for (const cr of layout.crates) {
    const cy = groundHeightAt(cr.x, cr.z, mapId, seed, false);
    scene.add(buildCrateMesh(cr, cy, sharedCrateGeo, mats));
  }

  // 10. Instanced Natural Boulders
  if (layout.rocks.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    geosToDispose.push(rockGeo);
    const rockInst = new THREE.InstancedMesh(rockGeo, mats.rockMat, layout.rocks.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    layout.rocks.forEach((r, i) => {
      const y = groundHeightAt(r.x, r.z, mapId, seed, false);
      _pos.set(r.x, y + r.ry * 0.25, r.z);
      _euler.set(0.1 * (i % 3), r.rotY, 0.08 * (i % 2));
      _quat.setFromEuler(_euler);
      _scale.set(r.rx, r.ry, r.rz);
      _mat4.compose(_pos, _quat, _scale);
      rockInst.setMatrixAt(i, _mat4);
    });
    rockInst.computeBoundingSphere();
    scene.add(rockInst);
  }

  // 11. Instanced Multi-Tier Foliage Trees
  if (layout.trees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.2, 7);
    const isPine = mapId === 'snow' || mapId === 'valley';
    const crown1Geo = isPine
      ? new THREE.ConeGeometry(2.3, 4.6, 7)
      : new THREE.DodecahedronGeometry(2.2, 0);
    const crown2Geo = isPine
      ? new THREE.ConeGeometry(1.65, 3.6, 7)
      : new THREE.DodecahedronGeometry(1.5, 0);
    geosToDispose.push(trunkGeo, crown1Geo, crown2Geo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.trunkMat, layout.trees.length);
    const c1Inst = new THREE.InstancedMesh(crown1Geo, mats.foliageMat, layout.trees.length);
    const c2Inst = new THREE.InstancedMesh(crown2Geo, mats.foliageMat, layout.trees.length);
    c1Inst.castShadow = true;
    trunkInst.castShadow = true;

    const colA = new THREE.Color(spec.foliageBase);
    const colB = new THREE.Color(spec.foliageTip);

    layout.trees.forEach((tr, i) => {
      const y = groundHeightAt(tr.x, tr.z, mapId, seed, false);
      const s = tr.scale;
      _euler.set(0, tr.rotY, 0);
      _quat.setFromEuler(_euler);

      _pos.set(tr.x, y + 1.5 * s, tr.z);
      _scale.set(s, s * (mapId === 'dunes' ? 1.55 : 1.0), s);
      _mat4.compose(_pos, _quat, _scale);
      trunkInst.setMatrixAt(i, _mat4);

      const canopyY = mapId === 'dunes' ? y + 5.6 * s : y + 4.3 * s;
      _pos.set(tr.x, canopyY, tr.z);
      _scale.set(
        s * (mapId === 'dunes' ? 1.25 : 1.0),
        s * (mapId === 'dunes' ? 0.35 : 1.0),
        s * (mapId === 'dunes' ? 1.25 : 1.0)
      );
      _mat4.compose(_pos, _quat, _scale);
      c1Inst.setMatrixAt(i, _mat4);
      _color.copy(colA).lerp(colB, tr.tintShift * 0.45);
      c1Inst.setColorAt(i, _color);

      const topY = mapId === 'dunes' ? y + 6.1 * s : y + 6.5 * s;
      _pos.set(tr.x, topY, tr.z);
      _scale.set(s * 0.9, s * (mapId === 'dunes' ? 0.25 : 0.95), s * 0.9);
      _mat4.compose(_pos, _quat, _scale);
      c2Inst.setMatrixAt(i, _mat4);
      _color.copy(colA).lerp(colB, 0.4 + tr.tintShift * 0.6);
      c2Inst.setColorAt(i, _color);
    });

    trunkInst.computeBoundingSphere();
    c1Inst.computeBoundingSphere();
    c2Inst.computeBoundingSphere();
    if (c1Inst.instanceColor) c1Inst.instanceColor.needsUpdate = true;
    if (c2Inst.instanceColor) c2Inst.instanceColor.needsUpdate = true;
    scene.add(trunkInst, c1Inst, c2Inst);
  }

  // 11b. Instanced Wind-Swaying Ground Grass Tufts (1 draw call!)
  const grassPositions: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  if (mapId !== 'harbor') {
    const grassTarget =
      mapId === 'valley' || mapId === 'jungle'
        ? 480
        : mapId === 'snow'
        ? 260
        : 180;
    for (let i = 0; i < grassTarget * 3 && grassPositions.length < grassTarget; i++) {
      const gx = (Math.sin(i * 12.9898 + seed) * 0.5) * (W3_SIZE - 46);
      const gz = (Math.cos(i * 78.233 + seed * 1.3) * 0.5) * (W3_SIZE - 46);
      const h = groundHeightAt(gx, gz, mapId, seed, false);
      if (h < W3_WATER_LEVEL + 0.7 || distToRoad(gx, gz, layout.roads) < 2.2) continue;
      if (mapId === 'airfield' && Math.abs(gz) < 30 && Math.abs(gx) < 230) continue;
      let insideProp = false;
      for (let b = 0; b < layout.buildings.length; b++) {
        const bd = layout.buildings[b];
        if (Math.abs(gx - bd.x) < bd.w * 0.55 + 1.5 && Math.abs(gz - bd.z) < bd.d * 0.55 + 1.5) {
          insideProp = true;
          break;
        }
      }
      if (insideProp) continue;
      grassPositions.push({
        x: gx,
        y: h,
        z: gz,
        s: 0.78 + (i % 5) * 0.15,
        r: (i * 1.618) % Math.PI,
      });
    }
  }
  let grassInst: THREE.InstancedMesh | null = null;
  if (grassPositions.length > 0) {
    const bladeGeo = new THREE.PlaneGeometry(1.15, 0.92);
    bladeGeo.translate(0, 0.42, 0);
    geosToDispose.push(bladeGeo);
    grassInst = new THREE.InstancedMesh(bladeGeo, mats.grassMat, grassPositions.length * 2);
    grassPositions.forEach((gp, idx) => {
      for (let c = 0; c < 2; c++) {
        const instIdx = idx * 2 + c;
        _pos.set(gp.x, gp.y, gp.z);
        _euler.set(0, gp.r + c * (Math.PI / 2), 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(gp.s);
        _mat4.compose(_pos, _quat, _scale);
        grassInst!.setMatrixAt(instIdx, _mat4);
      }
    });
    grassInst.computeBoundingSphere();
    grassInst.visible = initialQuality === 'high';
    scene.add(grassInst);
  }

  // 11c. Biome Atmospheric Particles (Snow / Lava Embers / Jungle Spores / Desert Motes)
  const particleCount = 190;
  const pPos = new Float32Array(particleCount * 3);
  const pOffsets = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pOffsets[i * 3] = (Math.random() - 0.5) * 96;
    pOffsets[i * 3 + 1] = Math.random() * 26;
    pOffsets[i * 3 + 2] = (Math.random() - 0.5) * 96;
    pPos[i * 3] = pOffsets[i * 3];
    pPos[i * 3 + 1] = pOffsets[i * 3 + 1];
    pPos[i * 3 + 2] = pOffsets[i * 3 + 2];
  }
  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  geosToDispose.push(weatherGeo);
  const weatherMat = new THREE.PointsMaterial({
    color:
      mapId === 'snow'
        ? 0xf8fafc
        : mapId === 'caldera'
        ? 0xfb923c
        : mapId === 'jungle'
        ? 0x6ee7b7
        : mapId === 'dunes'
        ? 0xfde68a
        : mapId === 'harbor' || mapId === 'airfield'
        ? 0xbae6fd
        : 0xd9f99d,
    size: mapId === 'snow' || mapId === 'caldera' ? 0.36 : 0.25,
    transparent: true,
    opacity: mapId === 'snow' || mapId === 'caldera' ? 0.85 : 0.55,
    depthWrite: false,
  });
  matsToDispose.push(weatherMat);
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.frustumCulled = false;
  weatherPoints.visible = initialQuality === 'high' && !isSoftwareGl;
  scene.add(weatherPoints);

  // 12. Subtle Aerial Drop Route Line high in the sky
  const route = ROYALE_ROUTES[routeId];
  const linePts = [
    new THREE.Vector3(stateToWorldX(route.line[0] * 1280, 1280), 56, stateToWorldZ(route.line[1] * 720, 720)),
    new THREE.Vector3(stateToWorldX(route.line[2] * 1280, 1280), 56, stateToWorldZ(route.line[3] * 720, 720)),
  ];
  const routeGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const routeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 });
  geosToDispose.push(routeGeo);
  matsToDispose.push(routeMat);
  scene.add(new THREE.Line(routeGeo, routeMat));

  // 13. Storm Safe Zone Translucent Energy Cylinder + Ground Ring
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 140, 64, 1, true);
  const zoneMat = new THREE.MeshBasicMaterial({
    color: spec.stormColor,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geosToDispose.push(zoneGeo);
  matsToDispose.push(zoneMat);
  const zoneWall = new THREE.Mesh(zoneGeo, zoneMat);
  zoneWall.position.y = 58;
  scene.add(zoneWall);

  const ringGeo = new THREE.RingGeometry(0.985, 1.0, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: spec.stormColor,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geosToDispose.push(ringGeo);
  matsToDispose.push(ringMat);
  const zoneRing = new THREE.Mesh(ringGeo, ringMat);
  zoneRing.rotation.x = -Math.PI / 2;
  zoneRing.position.y = 3.2;
  scene.add(zoneRing);

  const applyQuality = (q: W3GraphicsQuality, swGl: boolean) => {
    const useShadows = q === 'high' && !swGl;
    renderer.shadowMap.enabled = useShadows;
    sunLight.castShadow = useShadows;
    if (grassInst) grassInst.visible = q === 'high';
    weatherPoints.visible = q === 'high' && !swGl;
    renderer.setPixelRatio(
      swGl ? 1 : q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.25)
    );
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = q === 'high' ? spec.fogDensity : spec.fogDensity * 1.15;
    }
  };

  const updateZoneVisual = (cx: number, cz: number, radius: number) => {
    const safeR = Math.max(4, radius);
    zoneWall.position.x = cx;
    zoneWall.position.z = cz;
    zoneWall.scale.set(safeR, 1, safeR);
    zoneRing.position.x = cx;
    zoneRing.position.z = cz;
    zoneRing.scale.set(safeR, safeR, 1);
  };

  const updateEffects = (nowPerf: number, camX: number, camY: number, camZ: number) => {
    const timeSec = nowPerf * 0.001;
    sky.mat.uniforms.uTime.value = timeSec;
    mats.updateShaderTime(timeSec);

    const wTex = mats.waterMat.map;
    if (wTex) {
      wTex.offset.x = (nowPerf * 0.000018) % 1;
      wTex.offset.y = (nowPerf * 0.000012) % 1;
    }

    if (weatherPoints.visible) {
      const attr = weatherGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const fallSpeed = mapId === 'snow' ? 3.2 : mapId === 'caldera' ? -2.2 : 0.45;
      const driftX = mapId === 'dunes' ? 4.5 : mapId === 'caldera' ? 2.1 : 1.4;
      for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        const ox = pOffsets[idx];
        const oy = pOffsets[idx + 1];
        const oz = pOffsets[idx + 2];
        const yMod = (((oy - timeSec * fallSpeed) % 24) + 24) % 24;
        const xMod = ((((ox + timeSec * driftX + Math.sin(timeSec + i) * 1.2) % 96) + 96) % 96) - 48;
        const zMod = ((((oz + Math.cos(timeSec * 0.7 + i) * 1.2) % 96) + 96) % 96) - 48;
        arr[idx] = camX + xMod;
        arr[idx + 1] = Math.max(W3_WATER_LEVEL + 0.5, camY - 4 + yMod);
        arr[idx + 2] = camZ + zMod;
      }
      attr.needsUpdate = true;
    }
  };

  // Initial safe zone wrap
  updateZoneVisual(0, 0, W3_HALF * 1.15);

  return {
    scene,
    mats,
    sunLight,
    waterMesh,
    zoneWall,
    zoneRing,
    applyQuality,
    updateZoneVisual,
    updateEffects,
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
      mats.dispose();
    },
  };
}
