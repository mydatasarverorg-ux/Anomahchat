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
  const geo = new THREE.SphereGeometry(540, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(spec.skyTop) },
      midColor: { value: new THREE.Color(spec.skyMid) },
      horizonColor: { value: new THREE.Color(spec.skyHorizon) },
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
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t1 = smoothstep(-0.08, 0.22, h);
        float t2 = smoothstep(0.18, 0.82, h);
        vec3 col = mix(horizonColor, midColor, t1);
        col = mix(col, topColor, t2);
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

  // 3. Gradient Sky Dome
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

  // 5. Rolling Expansive Island Terrain (384x384 vertices extending past playable coast into ocean)
  const terrainSpan = W3_SIZE + 64;
  const segs = 128;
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
    } else if (h > 4.2) {
      const t = Math.min(1, (h - 4.2) / 5.5);
      _color.copy(cAlt).lerp(cHill, t);
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.045) * Math.cos(z * 0.045);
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

  // 6. Extended Ocean / Sea Plane
  const waterGeo = new THREE.PlaneGeometry(W3_OCEAN_SIZE, W3_OCEAN_SIZE, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  geosToDispose.push(waterGeo);
  const waterMesh = new THREE.Mesh(waterGeo, mats.waterMat);
  waterMesh.position.y = W3_WATER_LEVEL;
  scene.add(waterMesh);

  // 7. Distant Horizon Mountain Ring (natural outer perimeter — never a boxed void!)
  const mtnCount = 34;
  const mtnGeo = new THREE.ConeGeometry(42, 68, 6);
  geosToDispose.push(mtnGeo);
  const mtnInst = new THREE.InstancedMesh(mtnGeo, mats.mountainMat, mtnCount);
  for (let i = 0; i < mtnCount; i++) {
    const a = (i / mtnCount) * Math.PI * 2 + (i % 3) * 0.05;
    const dist = 255 + ((i * 37) % 85);
    const sx = 0.9 + ((i * 19) % 10) * 0.14;
    const sy = 0.65 + ((i * 29) % 12) * 0.1;
    _pos.set(Math.cos(a) * dist, -4 + sy * 22, Math.sin(a) * dist);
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

  // 9. Buildings, Shipping Containers, Watchtowers, Sandbags & Crates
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

  // 10. Instanced Natural Boulders (with scale & rotation variation)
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

  // 11. Instanced Multi-Tier Foliage Trees (Trunk + 2 Canopy Tiers with tint & scale variation!)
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

      // Trunk seated below ground slightly so hillside slopes never expose floating roots
      _pos.set(tr.x, y + 1.5 * s, tr.z);
      _scale.set(s, s * (mapId === 'dunes' ? 1.55 : 1.0), s);
      _mat4.compose(_pos, _quat, _scale);
      trunkInst.setMatrixAt(i, _mat4);

      // Lower foliage tier
      const canopyY = mapId === 'dunes' ? y + 5.6 * s : y + 4.3 * s;
      _pos.set(tr.x, canopyY, tr.z);
      _scale.set(s * (mapId === 'dunes' ? 1.25 : 1.0), s * (mapId === 'dunes' ? 0.35 : 1.0), s * (mapId === 'dunes' ? 1.25 : 1.0));
      _mat4.compose(_pos, _quat, _scale);
      c1Inst.setMatrixAt(i, _mat4);
      _color.copy(colA).lerp(colB, tr.tintShift * 0.45);
      c1Inst.setColorAt(i, _color);

      // Upper foliage tier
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

  // 12. Subtle Aerial Drop Route Line high in the sky
  const route = ROYALE_ROUTES[routeId];
  const linePts = [
    new THREE.Vector3(stateToWorldX(route.line[0] * 1280, 1280), 42, stateToWorldZ(route.line[1] * 720, 720)),
    new THREE.Vector3(stateToWorldX(route.line[2] * 1280, 1280), 42, stateToWorldZ(route.line[3] * 720, 720)),
  ];
  const routeGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const routeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 });
  geosToDispose.push(routeGeo);
  matsToDispose.push(routeMat);
  scene.add(new THREE.Line(routeGeo, routeMat));

  // 13. Storm Safe Zone Translucent Energy Cylinder + Ground Ring
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 95, 56, 1, true);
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
  zoneWall.position.y = 40;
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
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
      mats.dispose();
    },
  };
}
