import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Crosshair,
  Heart,
  RotateCw,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { GameEngineProps } from '../../types/gaming';
import { playGameSound } from '../soundFx';
import { patchGameEngineFields } from '../../services/gamingService';
import {
  ROYALE_MAPS,
  ROYALE_ROUTES,
  ROYALE_TEAM_META,
  getBotDifficultySpec,
  isSameTeam,
  resolveBotDifficulty,
  resolveRoyaleMap,
  resolveRoyaleRoute,
  resolveTeamFormat,
  type RoyaleTeamId,
} from '../anomahRoyale/maps';
import {
  MINI_WEAPONS,
  MR_MAP_H,
  MR_MAP_W,
  MR_MATCH_ZONE_MIN_R,
  type MiniFighter,
  type MiniKillEvent,
  type MiniLootItem,
  type MiniRoyaleState,
  type MiniWeaponId,
} from '../miniRoyale/types';
import { detectSoftwareGl } from './materials3d';
import {
  createContactShadowTexture,
  createLootPickup3D,
  createSoldierRig,
  updateSoldierWeaponVisual,
  type LootMeshBundle,
  type SoldierRig,
} from './models3d';
import {
  W3_DASH_SPEED,
  W3_GRAVITY,
  W3_HALF,
  W3_JUMP_SPEED,
  W3_MOVE_SPEED,
  W3_PICKUP_RADIUS,
  W3_PLAYER_HEIGHT,
  W3_PLAYER_RADIUS,
  W3_SIZE,
  W3_WATER_LEVEL,
  generate3DWorldLayout,
  groundHeightAt,
  pointHitsCollider3D,
  resolvePlayerColliders,
  stateRadiusToWorld,
  stateToWorldX,
  stateToWorldZ,
  worldToStateX,
  worldToStateY,
  type W3GraphicsQuality,
} from './types3d';
import { buildExpansiveWorld3D } from './worldBuilder3d';

interface SimActor {
  data: MiniFighter;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  yaw: number;
  stridePhase: number;
  onGround: boolean;
  hitFlashUntil: number;
  muzzleUntil: number;
  rigWeapon: MiniWeaponId;
  rig: SoldierRig;
}

interface Bullet3D {
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  mesh: THREE.Mesh;
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface ProjectedTag {
  id: string;
  name: string;
  x: number;
  y: number;
  hpPct: number;
  shieldPct: number;
  isAlly: boolean;
  dist: number;
}

function isValidState(
  raw: Record<string, unknown> | undefined
): raw is Record<string, unknown> & MiniRoyaleState {
  return Boolean(
    raw &&
      typeof raw.seed === 'number' &&
      raw.players &&
      typeof raw.players === 'object' &&
      raw.zone &&
      Array.isArray(raw.loot)
  );
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

export function AnomahRoyale3DGame({
  room,
  currentUser,
  language,
  isHost,
  isSpectator,
  soundEnabled,
  isCssRotated = false,
  onFinishMatch,
  onLeaveRoom,
}: GameEngineProps) {
  const bn = language === 'bn';
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const initialState = isValidState(room.gameState) ? room.gameState : null;
  const seed = initialState?.seed ?? 123456;
  const mapW = initialState?.mapW || MR_MAP_W;
  const mapH = initialState?.mapH || MR_MAP_H;
  const mapId = resolveRoyaleMap(initialState?.mapId ?? room.settings?.mapId);
  const routeId = resolveRoyaleRoute(initialState?.routeId ?? room.settings?.routeId);
  const teamFormat = resolveTeamFormat(initialState?.teamFormat ?? room.settings?.teamFormat);
  const isTeamMode = teamFormat !== 'ffa';
  const botDifficulty = resolveBotDifficulty(
    initialState?.botDifficulty ?? room.settings?.botDifficulty
  );
  const mapTheme = ROYALE_MAPS[mapId];
  const routeDef = ROYALE_ROUTES[routeId];
  const botSpec = getBotDifficultySpec(botDifficulty);

  const layout = useMemo(() => generate3DWorldLayout(seed, mapId), [seed, mapId]);

  const [quality, setQuality] = useState<W3GraphicsQuality>(() => {
    if (typeof window === 'undefined') return 'high';
    const saved = window.localStorage.getItem('anomah_3d_quality');
    if (saved === 'low' || saved === 'high') return saved;
    return window.innerWidth < 760 ? 'low' : 'high';
  });
  const qualityRef = useRef<W3GraphicsQuality>(quality);
  qualityRef.current = quality;

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900)
    );
  }, []);

  const [joyKnob, setJoyKnob] = useState({ active: false, x: 0, y: 0 });
  const [scoped, setScoped] = useState(false);
  const scopedRef = useRef(false);
  scopedRef.current = scoped;
  const [contextLost, setContextLost] = useState(false);
  const [hitMarker, setHitMarker] = useState(false);
  const [hurtFlash, setHurtFlash] = useState(false);
  const [tags, setTags] = useState<ProjectedTag[]>([]);

  const [hud, setHud] = useState(() => ({
    aliveCount: 4,
    totalCount: 4,
    alphaAlive: 0,
    bravoAlive: 0,
    hp: 100,
    shield: 25,
    kills: 0,
    alive: true,
    weapon: 'pistol' as MiniWeaponId,
    ammo: MINI_WEAPONS.pistol.magSize,
    maxAmmo: MINI_WEAPONS.pistol.magSize,
    reloading: false,
    dashReadyPct: 100,
    zoneSec: 12,
    zonePhase: 1,
    inStorm: false,
    headingDeg: 0,
    killFeed: [] as MiniKillEvent[],
    winnerId: '' as string,
    winnerName: '' as string,
    winnerTeam: '' as RoyaleTeamId | '',
    placement: 1,
    damageDealt: 0,
  }));

  // Live simulation refs
  const actorsRef = useRef<Record<string, SimActor>>({});
  const lootRef = useRef<MiniLootItem[]>([]);
  const lootMeshesRef = useRef<Record<string, LootMeshBundle>>({});
  const zoneRef = useRef(
    initialState?.zone ?? {
      cx: mapW / 2,
      cy: mapH / 2,
      radius: mapW * 0.56,
      targetRadius: mapW * 0.3,
      phase: 1,
      nextShrinkAt: Date.now() + 14000,
    }
  );
  const killFeedRef = useRef<MiniKillEvent[]>([]);
  const bulletsRef = useRef<Bullet3D[]>([]);
  const particlesRef = useRef<Particle3D[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const applyQualityFnRef = useRef<((q: W3GraphicsQuality) => void) | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);

  // Camera & Input refs
  const camYawRef = useRef(0);
  const camPitchRef = useRef(0.22);
  const camDistCurrentRef = useRef(9.5);
  const shakeRef = useRef(0);
  const keysRef = useRef<Set<string>>(new Set());
  const fireHeldRef = useRef(false);
  const jumpQueuedRef = useRef(false);
  const touchJoyRef = useRef({ active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 });
  const lookTouchRef = useRef({ active: false, id: -1, lx: 0, ly: 0 });
  const mouseDragRef = useRef({ active: false, lx: 0, ly: 0 });
  const ammoRef = useRef(MINI_WEAPONS.pistol.magSize);
  const reloadUntilRef = useRef(0);
  const lastLocalShotRef = useRef(0);
  const dashUntilRef = useRef(0);
  const dashCooldownUntilRef = useRef(0);
  const botThinkRef = useRef<Record<string, { yaw: number; nextTurn: number; nextShot: number; strafe: number }>>({});
  const finishedSentRef = useRef(false);
  const lastSelfSyncRef = useRef(0);
  const lastHostSyncRef = useRef(0);
  const stateVersionRef = useRef(room.stateVersion || 1);
  const pausedRef = useRef(room.status === 'paused');
  const soundEnabledRef = useRef(soundEnabled);
  const isCssRotatedRef = useRef(isCssRotated);
  const latestRoomPlayersRef = useRef<Record<string, MiniFighter> | null>(null);
  const hitMarkerUntilRef = useRef(0);
  const hurtFlashUntilRef = useRef(0);

  pausedRef.current = room.status === 'paused';
  soundEnabledRef.current = soundEnabled;
  isCssRotatedRef.current = isCssRotated;
  stateVersionRef.current = Math.max(stateVersionRef.current, room.stateVersion || 1);

  const toggleQuality = () => {
    setQuality((prev) => {
      const next: W3GraphicsQuality = prev === 'high' ? 'low' : 'high';
      try {
        window.localStorage.setItem('anomah_3d_quality', next);
      } catch {
        // ignore storage errors
      }
      applyQualityFnRef.current?.(next);
      return next;
    });
  };

  const addKillFeed = (text: string) => {
    killFeedRef.current = [
      { id: `k_${Date.now()}_${Math.random()}`, text, ts: Date.now() },
      ...killFeedRef.current,
    ].slice(0, 4);
  };

  const pushLocalPatch = (force = false) => {
    if (isSpectator || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastSelfSyncRef.current < 280) return;
    const me = actorsRef.current[currentUser.userId];
    if (!me) return;
    lastSelfSyncRef.current = now;
    me.data.x = worldToStateX(me.wx, mapW);
    me.data.y = worldToStateY(me.wz, mapH);
    me.data.angle = me.yaw;
    me.data.updatedAt = now;
    patchGameEngineFields(room.id, stateVersionRef.current, {
      [`gameState.players.${currentUser.userId}`]: { ...me.data },
    }).catch(() => {});
  };

  const pushHostWorldPatch = (force = false) => {
    if (!isHost || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastHostSyncRef.current < 560) return;
    lastHostSyncRef.current = now;
    const fields: Record<string, unknown> = {
      'gameState.zone': { ...zoneRef.current },
      'gameState.loot': lootRef.current.map((l) => ({ ...l })),
      'gameState.killFeed': killFeedRef.current.slice(0, 4),
      'gameState.updatedAtMs': now,
    };
    for (const [id, act] of Object.entries(actorsRef.current)) {
      if (act.data.isBot) {
        act.data.x = worldToStateX(act.wx, mapW);
        act.data.y = worldToStateY(act.wz, mapH);
        act.data.angle = act.yaw;
        fields[`gameState.players.${id}`] = { ...act.data };
      }
    }
    patchGameEngineFields(room.id, stateVersionRef.current, fields).catch(() => {});
  };

  const finishWithWinner = (winner: MiniFighter | null, winningTeam?: RoyaleTeamId) => {
    if (finishedSentRef.current) return;
    finishedSentRef.current = true;
    const finalScores: Record<string, number> = {};
    for (const uid of room.playerIds) {
      const f = actorsRef.current[uid]?.data;
      const bonus = winningTeam && f?.team === winningTeam ? 150 : 0;
      finalScores[uid] = f
        ? f.kills * 100 + Math.round(f.damageDealt) + (winningTeam ? bonus : f.alive ? 150 : 0)
        : 0;
    }
    const me = actorsRef.current[currentUser.userId]?.data;
    const didIWin = winningTeam ? me?.team === winningTeam : winner?.id === currentUser.userId;
    playGameSound(didIWin ? 'victory' : 'defeat', soundEnabledRef.current);

    const winnerLabel = winningTeam
      ? bn
        ? ROYALE_TEAM_META[winningTeam].nameBn
        : ROYALE_TEAM_META[winningTeam].nameEn
      : winner?.name || (bn ? 'কেউ না' : 'Draw');

    setHud((prev) => ({
      ...prev,
      winnerId: winningTeam ? `team_${winningTeam}` : winner?.id || 'draw',
      winnerName: winnerLabel,
      winnerTeam: winningTeam || '',
    }));

    if (isHost) {
      const humanWinner = winningTeam
        ? Object.values(actorsRef.current).find((a) => !a.data.isBot && a.data.team === winningTeam)?.data
        : undefined;
      void onFinishMatch({
        winnerUid: winningTeam ? humanWinner?.id : winner && !winner.isBot ? winner.id : undefined,
        winnerName: winnerLabel,
        finalScores,
      });
    }
  };

  const tryReload = () => {
    const me = actorsRef.current[currentUser.userId];
    if (!me || !me.data.alive) return;
    const spec = MINI_WEAPONS[me.data.weapon];
    if (ammoRef.current >= spec.magSize || reloadUntilRef.current > Date.now()) return;
    reloadUntilRef.current = Date.now() + spec.reloadMs;
    playGameSound('click', soundEnabledRef.current);
  };

  const triggerDash = () => {
    const now = Date.now();
    const me = actorsRef.current[currentUser.userId];
    if (!me || !me.data.alive || now < dashCooldownUntilRef.current || pausedRef.current) return;
    dashUntilRef.current = now + 220;
    dashCooldownUntilRef.current = now + 2500;
    playGameSound('dash', soundEnabledRef.current);
  };

  const triggerJump = () => {
    jumpQueuedRef.current = true;
  };

  // Pull remote Firestore updates into refs cleanly
  useEffect(() => {
    if (!isValidState(room.gameState)) return;
    const gs = room.gameState;
    latestRoomPlayersRef.current = gs.players;
    if (!isHost) {
      zoneRef.current = { ...gs.zone };
      lootRef.current = gs.loot.map((l) => ({ ...l }));
      if (Array.isArray(gs.killFeed)) killFeedRef.current = [...gs.killFeed];
    }
    if (Object.keys(lootRef.current).length === 0) {
      lootRef.current = gs.loot.map((l) => ({ ...l }));
    }
    // Sync remote players into existing 3D actors
    const actors = actorsRef.current;
    for (const [id, remote] of Object.entries(gs.players)) {
      const existing = actors[id];
      if (!existing) continue;
      if (id === currentUser.userId && !isSpectator) {
        if (!remote.alive && existing.data.alive) {
          existing.data.alive = false;
          existing.data.hp = 0;
        }
        continue;
      }
      if (isHost && remote.isBot) continue;
      if (remote.updatedAt >= existing.data.updatedAt - 60) {
        existing.data = { ...remote };
        existing.wx = stateToWorldX(remote.x, mapW);
        existing.wz = stateToWorldZ(remote.y, mapH);
        const gh = groundHeightAt(existing.wx, existing.wz, mapId, seed, true);
        if (Math.abs(existing.wy - gh) > 0.6) existing.wy = gh;
        existing.yaw = remote.angle;
      }
    }
  }, [room.gameState, currentUser.userId, isHost, isSpectator, mapW, mapH, mapId, seed]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
      if (k === ' ') triggerJump();
      if (k === 'f') fireHeldRef.current = true;
      if (k === 'r') tryReload();
      if (k === 'shift') triggerDash();
      if (k === 'q') setScoped((s) => !s);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'f') fireHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main Three.js Scene + 60FPS Game Loop (mounted once)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = qualityRef.current === 'high' && !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(
      isSoftwareGl
        ? 1
        : qualityRef.current === 'high'
        ? Math.min(window.devicePixelRatio || 1, 2)
        : Math.min(window.devicePixelRatio || 1, 1.25)
    );

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    mount.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.25, 680);

    const built = buildExpansiveWorld3D(renderer, layout, routeId, qualityRef.current, isSoftwareGl);
    const scene = built.scene;
    sceneRef.current = scene;
    applyQualityFnRef.current = (q: W3GraphicsQuality) => built.applyQuality(q, isSoftwareGl);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const shadowTex = createContactShadowTexture();
    shadowTexRef.current = shadowTex;

    // Shared small geometries for bullets & particles (zero per-shot allocation!)
    const bulletGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const bulletMatCache = new Map<string, THREE.MeshBasicMaterial>();
    const getBulletMat = (hex: string) => {
      let m = bulletMatCache.get(hex);
      if (!m) {
        m = new THREE.MeshBasicMaterial({ color: hex });
        bulletMatCache.set(hex, m);
      }
      return m;
    };
    const partGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);

    // Hydrate Actors & Loot from initial room state
    const gs = isValidState(room.gameState) ? room.gameState : null;
    if (gs) {
      lootRef.current = gs.loot.map((l) => ({ ...l }));
      zoneRef.current = { ...gs.zone };
      killFeedRef.current = Array.isArray(gs.killFeed) ? [...gs.killFeed] : [];
    }

    const spawnActor = (f: MiniFighter) => {
      const myTeam = gs?.players?.[currentUser.userId]?.team;
      const isLocal = f.id === currentUser.userId;
      const isAlly = !isLocal && isSameTeam(myTeam, f.team, teamFormat);
      const rig = createSoldierRig(f.color, f.weapon, isLocal, isAlly, shadowTex);
      const wx = stateToWorldX(f.x, mapW);
      const wz = stateToWorldZ(f.y, mapH);
      const wy = groundHeightAt(wx, wz, mapId, seed, true);
      rig.root.position.set(wx, wy, wz);
      scene.add(rig.root);
      const act: SimActor = {
        data: { ...f },
        wx,
        wy,
        wz,
        vy: 0,
        yaw: Math.atan2(-wx, -wz), // initially face island center
        stridePhase: Math.random() * Math.PI * 2,
        onGround: true,
        hitFlashUntil: 0,
        muzzleUntil: 0,
        rigWeapon: f.weapon,
        rig,
      };
      actorsRef.current[f.id] = act;
      if (isLocal) {
        camYawRef.current = act.yaw;
      }
    };

    if (gs) {
      Object.values(gs.players).forEach((p) => spawnActor(p));
    }

    // Spawn 3D Loot Pickups
    for (const item of lootRef.current) {
      const bundle = createLootPickup3D(item.kind);
      const lx = stateToWorldX(item.x, mapW);
      const lz = stateToWorldZ(item.y, mapH);
      const ly = groundHeightAt(lx, lz, mapId, seed, true);
      bundle.root.position.set(lx, ly, lz);
      bundle.root.visible = !item.taken;
      scene.add(bundle.root);
      lootMeshesRef.current[item.id] = bundle;
    }

    // Size handler using clientWidth/clientHeight (immune to CSS rotate(90deg) swap!)
    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(mount);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    // Desktop mouse look (pointer-drag OR click-fire)
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 2) {
        setScoped((s) => !s);
        return;
      }
      mouseDragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
      if (e.button === 0 && !isTouchDevice) {
        fireHeldRef.current = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !mouseDragRef.current.active) return;
      const dx = e.clientX - mouseDragRef.current.lx;
      const dy = e.clientY - mouseDragRef.current.ly;
      mouseDragRef.current.lx = e.clientX;
      mouseDragRef.current.ly = e.clientY;
      camYawRef.current -= dx * 0.0052;
      camPitchRef.current = Math.max(-0.28, Math.min(0.75, camPitchRef.current + dy * 0.0042));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseDragRef.current.active = false;
      fireHeldRef.current = false;
    };
    const onCtx = (e: MouseEvent) => e.preventDefault();
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('contextmenu', onCtx);

    // Helpers
    const spawnBurst = (x: number, y: number, z: number, colorHex: string, count = 8) => {
      if (particlesRef.current.length > 60) return;
      const mat = getBulletMat(colorHex);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(partGeo, mat);
        mesh.position.set(x, y, z);
        scene.add(mesh);
        const a = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 6.5;
        particlesRef.current.push({
          x,
          y,
          z,
          vx: Math.cos(a) * spd,
          vy: 2 + Math.random() * 5,
          vz: Math.sin(a) * spd,
          life: 0.42 + Math.random() * 0.25,
          maxLife: 0.65,
          mesh,
        });
      }
    };

    const fireWeapon3D = (shooter: SimActor, aimYaw: number, aimPitch: number, playAudio: boolean) => {
      const spec = MINI_WEAPONS[shooter.data.weapon] || MINI_WEAPONS.pistol;
      shooter.muzzleUntil = performance.now() + 70;
      const mx = shooter.wx + Math.sin(aimYaw) * 0.95;
      const my = shooter.wy + 1.32;
      const mz = shooter.wz + Math.cos(aimYaw) * 0.95;
      const spd = spec.id === 'sniper' ? 148 : spec.id === 'smg' ? 112 : spec.id === 'shotgun' ? 88 : 102;
      const bMat = getBulletMat(spec.color);

      for (let i = 0; i < spec.pellets; i++) {
        const yawOff = (Math.random() - 0.5) * spec.spreadRad;
        const pitOff = (Math.random() - 0.5) * spec.spreadRad * 0.5;
        const fy = aimYaw + yawOff;
        const fp = aimPitch + pitOff;
        const cp = Math.cos(fp);
        const mesh = new THREE.Mesh(bulletGeo, bMat);
        mesh.position.set(mx, my, mz);
        mesh.scale.setScalar(spec.id === 'sniper' ? 1.25 : 0.95);
        scene.add(mesh);
        bulletsRef.current.push({
          ownerId: shooter.data.id,
          x: mx,
          y: my,
          z: mz,
          vx: Math.sin(fy) * cp * spd,
          vy: Math.sin(fp) * spd,
          vz: Math.cos(fy) * cp * spd,
          damage: spec.damage,
          life: spec.bulletLifeMs / 1000 + 0.16,
          mesh,
        });
      }

      if (playAudio) {
        if (spec.id === 'shotgun') playGameSound('shotgun', soundEnabledRef.current);
        else if (spec.id === 'sniper') playGameSound('sniper', soundEnabledRef.current);
        else playGameSound('shoot', soundEnabledRef.current);
      }
    };

    const drawMinimap = (me: SimActor | undefined) => {
      const mm = minimapRef.current;
      if (!mm) return;
      const ctx = mm.getContext('2d');
      if (!ctx) return;
      const s = mm.width;
      const pad = 4;
      const span = s - pad * 2;
      const toX = (wx: number) => pad + ((wx + W3_HALF) / W3_SIZE) * span;
      const toY = (wz: number) => pad + ((wz + W3_HALF) / W3_SIZE) * span;

      ctx.clearRect(0, 0, s, s);
      // Ocean
      ctx.fillStyle = mapTheme.oceanBg;
      ctx.fillRect(0, 0, s, s);
      // Island
      ctx.fillStyle = mapTheme.groundBg;
      ctx.fillRect(pad, pad, span, span);

      // Roads
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      ctx.lineWidth = 2;
      for (const r of layout.roads) {
        ctx.beginPath();
        ctx.moveTo(toX(r.x1), toY(r.z1));
        ctx.lineTo(toX(r.x2), toY(r.z2));
        ctx.stroke();
      }

      // Buildings
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (const b of layout.buildings) {
        ctx.fillRect(toX(b.x) - 2, toY(b.z) - 2, 4, 4);
      }

      // Safe zone circle
      const zone = zoneRef.current;
      const zcx = stateToWorldX(zone.cx, mapW);
      const zcz = stateToWorldZ(zone.cy, mapH);
      const zr = stateRadiusToWorld(zone.radius, mapW);
      ctx.strokeStyle = mapTheme.stormRing;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(zcx), toY(zcz), (zr / W3_SIZE) * span, 0, Math.PI * 2);
      ctx.stroke();

      // Drop route dashed line
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(
        toX(stateToWorldX(routeDef.line[0] * 1280, 1280)),
        toY(stateToWorldZ(routeDef.line[1] * 720, 720))
      );
      ctx.lineTo(
        toX(stateToWorldX(routeDef.line[2] * 1280, 1280)),
        toY(stateToWorldZ(routeDef.line[3] * 720, 720))
      );
      ctx.stroke();
      ctx.restore();

      // Fighters
      const myTeam = me?.data.team;
      for (const act of Object.values(actorsRef.current)) {
        if (!act.data.alive) continue;
        const isMe = act.data.id === currentUser.userId;
        const isAlly = !isMe && isSameTeam(myTeam, act.data.team, teamFormat);
        const px = toX(act.wx);
        const py = toY(act.wz);
        if (isMe) {
          // View cone
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.moveTo(px, py);
          const dirA = Math.atan2(Math.cos(camYawRef.current), Math.sin(camYawRef.current));
          ctx.arc(px, py, 14, dirA - 0.5, dirA + 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (isAlly) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Show enemies within radar range or recently firing
          const d = me ? Math.hypot(act.wx - me.wx, act.wz - me.wz) : 0;
          if (d < 85 || performance.now() < act.muzzleUntil + 1200) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(px, py, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let lastHudTs = 0;

    const tick = () => {
      if (disposed) return;
      const nowPerf = performance.now();
      const nowMs = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastTs) / 1000));
      lastTs = nowPerf;

      // Animate water shimmer subtly
      const wTex = built.mats.waterMat.map;
      if (wTex) {
        wTex.offset.x = (nowPerf * 0.000018) % 1;
        wTex.offset.y = (nowPerf * 0.000012) % 1;
      }

      if (!pausedRef.current && !finishedSentRef.current) {
        const actors = actorsRef.current;
        const allActors = Object.values(actors);
        const me = actors[currentUser.userId];
        const zone = zoneRef.current;
        const zcx = stateToWorldX(zone.cx, mapW);
        const zcz = stateToWorldZ(zone.cy, mapH);

        // 1. Safe Zone shrinking (host authoritative or solo)
        if (isHost || room.playerIds.length <= 1) {
          if (nowMs >= zone.nextShrinkAt && zone.radius > zone.targetRadius) {
            const shrinkRate = (mapW / 1280) * 14;
            zone.radius = Math.max(zone.targetRadius, zone.radius - shrinkRate * dt);
            if (zone.radius <= zone.targetRadius && zone.radius > MR_MATCH_ZONE_MIN_R) {
              zone.phase += 1;
              zone.targetRadius = Math.max(MR_MATCH_ZONE_MIN_R * 0.65, zone.radius * 0.62);
              zone.nextShrinkAt = nowMs + 13000;
            }
          }
        }
        const zoneWorldR = stateRadiusToWorld(zone.radius, mapW);
        built.updateZoneVisual(zcx, zcz, zoneWorldR);

        // 2. Local player movement, jumping, dash, shooting
        if (me && me.data.alive && !isSpectator) {
          let moveForward = 0;
          let moveRight = 0;
          if (keysRef.current.has('w') || keysRef.current.has('arrowup')) moveForward += 1;
          if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) moveForward -= 1;
          if (keysRef.current.has('d') || keysRef.current.has('arrowright')) moveRight += 1;
          if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) moveRight -= 1;
          if (touchJoyRef.current.active) {
            moveForward -= touchJoyRef.current.dy;
            moveRight += touchJoyRef.current.dx;
          }

          const mag = Math.hypot(moveForward, moveRight);
          if (mag > 1) {
            moveForward /= mag;
            moveRight /= mag;
          }

          const isDash = nowMs < dashUntilRef.current;
          const speedBoost = (me.data.speedBoostUntil || 0) > nowMs ? 1.32 : 1;
          const speed = isDash ? W3_DASH_SPEED : W3_MOVE_SPEED * speedBoost;

          _forward.set(Math.sin(camYawRef.current), 0, Math.cos(camYawRef.current));
          _right.set(-Math.cos(camYawRef.current), 0, Math.sin(camYawRef.current));

          const mvx = (_forward.x * moveForward + _right.x * moveRight) * speed;
          const mvz = (_forward.z * moveForward + _right.z * moveRight) * speed;

          me.wx += mvx * dt;
          me.wz += mvz * dt;

          const resolved = resolvePlayerColliders(
            me.wx,
            me.wy,
            me.wz,
            W3_PLAYER_RADIUS,
            layout.colliders
          );
          me.wx = resolved.x;
          me.wz = resolved.z;

          const groundY = Math.max(
            groundHeightAt(me.wx, me.wz, mapId, seed, true),
            W3_WATER_LEVEL + 0.15,
            resolved.floorY
          );

          if (jumpQueuedRef.current && me.onGround) {
            me.vy = W3_JUMP_SPEED;
            me.onGround = false;
            playGameSound('click', soundEnabledRef.current);
          }
          jumpQueuedRef.current = false;

          me.vy -= W3_GRAVITY * dt;
          me.wy += me.vy * dt;
          if (me.wy <= groundY) {
            me.wy = groundY;
            me.vy = 0;
            me.onGround = true;
          } else {
            me.onGround = false;
          }

          if (mag > 0.1) {
            me.stridePhase += dt * (isDash ? 18 : 11.5);
          }
          me.yaw = camYawRef.current;

          // Reload completion
          const wSpec = MINI_WEAPONS[me.data.weapon];
          if (reloadUntilRef.current > 0 && nowMs >= reloadUntilRef.current) {
            ammoRef.current = wSpec.magSize;
            reloadUntilRef.current = 0;
          }

          // Firing with subtle smart magnetism on mobile when enemies are close to crosshair!
          if (
            fireHeldRef.current &&
            reloadUntilRef.current === 0 &&
            nowMs - lastLocalShotRef.current >= wSpec.fireRateMs
          ) {
            if (ammoRef.current <= 0) {
              tryReload();
            } else {
              lastLocalShotRef.current = nowMs;
              ammoRef.current -= 1;
              let shootYaw = camYawRef.current;
              let shootPitch = -camPitchRef.current * 0.55;

              if (isTouchDevice) {
                const fx = Math.sin(camYawRef.current);
                const fz = Math.cos(camYawRef.current);
                let bestDot = 0.94;
                for (const other of allActors) {
                  if (!other.data.alive || other.data.id === me.data.id) continue;
                  if (isSameTeam(me.data.team, other.data.team, teamFormat)) continue;
                  const dx = other.wx - me.wx;
                  const dz = other.wz - me.wz;
                  const dist = Math.hypot(dx, dz);
                  if (dist > 68 || dist < 1) continue;
                  const dot = (dx * fx + dz * fz) / dist;
                  if (dot > bestDot) {
                    bestDot = dot;
                    shootYaw = Math.atan2(dx, dz);
                    shootPitch = Math.atan2(other.wy - me.wy, dist);
                  }
                }
              }

              me.data.lastShotAt = nowMs;
              fireWeapon3D(me, shootYaw, shootPitch, true);
              shakeRef.current = Math.min(0.42, shakeRef.current + (wSpec.id === 'sniper' ? 0.25 : 0.08));
              if (ammoRef.current === 0) tryReload();
            }
          }

          // Loot pickup check
          for (const item of lootRef.current) {
            if (item.taken) continue;
            const lx = stateToWorldX(item.x, mapW);
            const lz = stateToWorldZ(item.y, mapH);
            if (Math.hypot(me.wx - lx, me.wz - lz) < W3_PICKUP_RADIUS) {
              item.taken = true;
              const bundle = lootMeshesRef.current[item.id];
              if (bundle) bundle.root.visible = false;
              if (item.kind === 'medkit') {
                me.data.hp = Math.min(me.data.maxHp, me.data.hp + 45);
              } else if (item.kind === 'shield') {
                me.data.shield = Math.min(me.data.maxShield, me.data.shield + 35);
              } else if (item.kind === 'speed') {
                me.data.speedBoostUntil = nowMs + 8500;
              } else {
                me.data.weapon = item.kind;
                ammoRef.current = MINI_WEAPONS[item.kind].magSize;
                reloadUntilRef.current = 0;
              }
              playGameSound(item.kind === 'shield' ? 'shield' : 'loot', soundEnabledRef.current);
              pushLocalPatch(true);
              pushHostWorldPatch(true);
            }
          }

          pushLocalPatch(false);
        }

        // 3. AI Bots (host authoritative or solo)
        if (isHost || room.playerIds.length <= 1) {
          for (const bot of allActors) {
            if (!bot.data.isBot || !bot.data.alive) continue;
            let brain = botThinkRef.current[bot.data.id];
            if (!brain) {
              brain = {
                yaw: bot.yaw,
                nextTurn: nowMs + 1000,
                nextShot: nowMs + 900 + Math.random() * 800,
                strafe: Math.random() > 0.5 ? 1 : -1,
              };
              botThinkRef.current[bot.data.id] = brain;
            }

            // Find nearest enemy (never target teammates!)
            let target: SimActor | null = null;
            let bestDist = 9999;
            for (const other of allActors) {
              if (!other.data.alive || other.data.id === bot.data.id) continue;
              if (isSameTeam(bot.data.team, other.data.team, teamFormat)) continue;
              const d = Math.hypot(other.wx - bot.wx, other.wz - bot.wz);
              if (d < bestDist) {
                bestDist = d;
                target = other;
              }
            }

            const distToZone = Math.hypot(bot.wx - zcx, bot.wz - zcz);
            let moveYaw = brain.yaw;
            if (distToZone > zoneWorldR * 0.85) {
              moveYaw = Math.atan2(zcx - bot.wx, zcz - bot.wz);
            } else if (target && bestDist < 72) {
              const angToT = Math.atan2(target.wx - bot.wx, target.wz - bot.wz);
              bot.yaw = angToT;
              moveYaw = bestDist > 26 ? angToT : angToT + brain.strafe * (Math.PI / 2);
              if (nowMs >= brain.nextTurn) {
                brain.strafe *= -1;
                brain.nextTurn = nowMs + 1100 + Math.random() * 900;
              }
            } else if (nowMs >= brain.nextTurn) {
              brain.yaw = Math.random() * Math.PI * 2;
              brain.nextTurn = nowMs + 1800 + Math.random() * 1400;
            }

            const botSpeed = W3_MOVE_SPEED * 0.62 * botSpec.speedMult;
            const prevX = bot.wx;
            const prevZ = bot.wz;
            bot.wx += Math.sin(moveYaw) * botSpeed * dt;
            bot.wz += Math.cos(moveYaw) * botSpeed * dt;
            const bRes = resolvePlayerColliders(
              bot.wx,
              bot.wy,
              bot.wz,
              W3_PLAYER_RADIUS,
              layout.colliders
            );
            bot.wx = bRes.x;
            bot.wz = bRes.z;
            // If stuck against building wall, turn around
            if (Math.hypot(bot.wx - prevX, bot.wz - prevZ) < botSpeed * dt * 0.25) {
              brain.yaw = moveYaw + 1.4;
              brain.nextTurn = nowMs + 600;
            }
            const bGround = Math.max(
              groundHeightAt(bot.wx, bot.wz, mapId, seed, true),
              W3_WATER_LEVEL + 0.15,
              bRes.floorY
            );
            bot.wy = bGround;
            bot.stridePhase += dt * 9;

            if (target && bestDist < 54 && nowMs >= brain.nextShot) {
              const ang = Math.atan2(target.wx - bot.wx, target.wz - bot.wz);
              const pit = Math.atan2(target.wy - bot.wy, bestDist);
              const spread = (Math.random() - 0.5) * botSpec.aimSpreadRad * 1.4;
              fireWeapon3D(bot, ang + spread, pit, false);
              brain.nextShot =
                nowMs +
                MINI_WEAPONS[bot.data.weapon].fireRateMs *
                  botSpec.fireDelayMult *
                  (1.6 + Math.random() * 0.9);
            }
          }
        }

        // 4. Storm damage tick
        for (const act of allActors) {
          if (!act.data.alive) continue;
          const dZone = Math.hypot(act.wx - zcx, act.wz - zcz);
          if (dZone > zoneWorldR && (act.data.id === currentUser.userId || (isHost && act.data.isBot))) {
            act.data.hp -= (3.5 + zone.phase * 1.6) * dt;
            if (act.data.id === currentUser.userId) {
              hurtFlashUntilRef.current = nowPerf + 180;
            }
            if (act.data.hp <= 0) {
              act.data.hp = 0;
              act.data.alive = false;
              addKillFeed(`${act.data.name} ${bn ? 'জোনে বাদ' : 'storm KO'}`);
              pushHostWorldPatch(true);
              pushLocalPatch(true);
            }
          }
        }

        // 5. Update 3D Bullets & Collisions
        const nextBullets: Bullet3D[] = [];
        for (let i = 0; i < bulletsRef.current.length; i++) {
          const b = bulletsRef.current[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.life -= dt;
          b.mesh.position.set(b.x, b.y, b.z);

          let remove = b.life <= 0;
          if (!remove) {
            const gh = groundHeightAt(b.x, b.z, mapId, seed, false);
            if (b.y <= gh || pointHitsCollider3D(b.x, b.y, b.z, layout.colliders)) {
              spawnBurst(b.x, b.y, b.z, '#e2e8f0', 4);
              remove = true;
            }
          }

          if (!remove) {
            const shooter = actors[b.ownerId];
            for (const target of allActors) {
              if (!target.data.alive || target.data.id === b.ownerId) continue;
              if (shooter && isSameTeam(shooter.data.team, target.data.team, teamFormat)) continue;
              const dx = b.x - target.wx;
              const dz = b.z - target.wz;
              if (
                dx * dx + dz * dz < 1.15 * 1.15 &&
                b.y >= target.wy &&
                b.y <= target.wy + W3_PLAYER_HEIGHT + 0.35
              ) {
                remove = true;
                spawnBurst(b.x, b.y, b.z, target.data.color, 7);
                const applyDmg =
                  target.data.id === currentUser.userId ||
                  (isHost && target.data.isBot);
                if (applyDmg) {
                  let rem = b.damage;
                  if (target.data.shield > 0) {
                    const absorbed = Math.min(target.data.shield, rem * 0.65);
                    target.data.shield = Math.max(0, target.data.shield - absorbed);
                    rem -= absorbed;
                  }
                  target.data.hp = Math.max(0, target.data.hp - rem);
                  if (shooter) shooter.data.damageDealt += b.damage;
                  if (b.ownerId === currentUser.userId) {
                    hitMarkerUntilRef.current = nowPerf + 160;
                    playGameSound('hit', soundEnabledRef.current);
                  }
                  if (target.data.id === currentUser.userId) {
                    hurtFlashUntilRef.current = nowPerf + 220;
                    shakeRef.current = Math.min(0.6, shakeRef.current + 0.25);
                  }
                  if (target.data.hp <= 0 && target.data.alive) {
                    target.data.alive = false;
                    spawnBurst(target.wx, target.wy + 1.2, target.wz, target.data.color, 18);
                    if (shooter) {
                      shooter.data.kills += 1;
                      addKillFeed(`${shooter.data.name} → ${target.data.name}`);
                      if (shooter.data.id === currentUser.userId) {
                        playGameSound('kill', soundEnabledRef.current);
                      }
                    }
                    pushHostWorldPatch(true);
                    pushLocalPatch(true);
                  }
                }
                break;
              }
            }
          }

          if (remove) {
            scene.remove(b.mesh);
          } else {
            nextBullets.push(b);
          }
        }
        bulletsRef.current = nextBullets;

        // 6. Victory Check
        const aliveActors = allActors.filter((a) => a.data.alive);
        if (allActors.length >= 2 && !finishedSentRef.current) {
          if (isTeamMode) {
            const teams = new Set(
              aliveActors.map((a) => a.data.team).filter((t): t is RoyaleTeamId => Boolean(t))
            );
            if (teams.size <= 1) {
              finishWithWinner(aliveActors[0]?.data || null, Array.from(teams)[0]);
            }
          } else if (aliveActors.length <= 1) {
            finishWithWinner(aliveActors[0]?.data || null);
          }
        }

        pushHostWorldPatch(false);
      }

      // 7. Particles update
      const nextParts: Particle3D[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 14 * dt;
        p.life -= dt;
        if (p.life <= 0) {
          scene.remove(p.mesh);
        } else {
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
          nextParts.push(p);
        }
      }
      particlesRef.current = nextParts;

      // 8. Sync 3D Soldier Rigs & Loot Spin Animations
      for (const act of Object.values(actorsRef.current)) {
        act.rig.root.visible = act.data.alive;
        if (!act.data.alive) continue;
        act.rig.root.position.set(act.wx, act.wy, act.wz);
        act.rig.root.rotation.y = act.yaw;
        act.rig.leftLeg.rotation.x = Math.sin(act.stridePhase) * 0.52;
        act.rig.rightLeg.rotation.x = -Math.sin(act.stridePhase) * 0.52;
        act.rig.muzzleFlash.visible = nowPerf < act.muzzleUntil;
        act.rig.shieldDome.visible = act.data.shield > 0;
        if (act.rigWeapon !== act.data.weapon) {
          act.rigWeapon = act.data.weapon;
          updateSoldierWeaponVisual(act.rig, act.data.weapon);
        }
      }

      for (const item of lootRef.current) {
        const b = lootMeshesRef.current[item.id];
        if (!b) continue;
        b.root.visible = !item.taken;
        if (!item.taken) {
          b.spinner.rotation.y = nowPerf * 0.0022;
          b.spinner.position.y = 0.88 + Math.sin(nowPerf * 0.0038 + item.x) * 0.16;
        }
      }

      // 9. Third-Person Over-The-Shoulder Camera (damped + terrain/building collision guard!)
      const me = actorsRef.current[currentUser.userId];
      const focus =
        me && me.data.alive
          ? me
          : Object.values(actorsRef.current).find((a) => a.data.alive);

      if (focus) {
        const isScopedNow = scopedRef.current && focus.data.id === currentUser.userId;
        const targetFov = isScopedNow ? (focus.data.weapon === 'sniper' ? 28 : 42) : 62;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 10, dt);
        camera.updateProjectionMatrix();

        const targetDist = isScopedNow ? 2.4 : 9.4;
        const shoulderOffset = isScopedNow ? 0.65 : 1.15;
        const yaw = camYawRef.current;
        const pitch = camPitchRef.current;

        const lookX = focus.wx - Math.cos(yaw) * shoulderOffset;
        const lookY = focus.wy + 1.85;
        const lookZ = focus.wz + Math.sin(yaw) * shoulderOffset;

        let desiredX = lookX - Math.sin(yaw) * Math.cos(pitch) * targetDist;
        let desiredY = lookY + Math.sin(pitch) * targetDist + 0.6;
        let desiredZ = lookZ - Math.cos(yaw) * Math.cos(pitch) * targetDist;

        // Pull camera closer if blocked by a terrain hill
        const camGround = groundHeightAt(desiredX, desiredZ, mapId, seed, false) + 1.05;
        if (desiredY < camGround) desiredY = camGround;

        // Keep camera cleanly outside solid buildings
        let safeDist = targetDist;
        for (let step = 1; step <= 4; step++) {
          const frac = step / 4;
          const sx = lookX + (desiredX - lookX) * frac;
          const sy = lookY + (desiredY - lookY) * frac;
          const sz = lookZ + (desiredZ - lookZ) * frac;
          if (pointHitsCollider3D(sx, sy, sz, layout.colliders)) {
            safeDist = Math.max(2.0, targetDist * (frac - 0.12));
            break;
          }
        }
        camDistCurrentRef.current = THREE.MathUtils.damp(camDistCurrentRef.current, safeDist, 12, dt);
        const fRatio = camDistCurrentRef.current / Math.max(0.1, targetDist);
        _camDesired.set(
          lookX + (desiredX - lookX) * fRatio,
          lookY + (desiredY - lookY) * fRatio,
          lookZ + (desiredZ - lookZ) * fRatio
        );
        if (shakeRef.current > 0.005) {
          _camDesired.x += (Math.random() - 0.5) * shakeRef.current;
          _camDesired.y += (Math.random() - 0.5) * shakeRef.current;
          shakeRef.current = Math.max(0, shakeRef.current - dt * 1.9);
        }
        _camTarget.set(
          lookX + Math.sin(yaw) * 18,
          lookY - Math.sin(pitch) * 14,
          lookZ + Math.cos(yaw) * 18
        );

        camera.position.lerp(_camDesired, 1 - Math.exp(-16 * dt));
        camera.lookAt(_camTarget);

        // Keep sun shadow frustum centered around local player for razor-sharp shadows across the 320×320 island!
        built.sunLight.position.set(focus.wx + 75, focus.wy + 108, focus.wz + 58);
        built.sunLight.target.position.set(focus.wx, focus.wy, focus.wz);
        built.sunLight.target.updateMatrixWorld();
      }

      renderer.render(scene, camera);

      // 10. Lightweight throttled HUD + Minimap + Projected Ally/Enemy tags (~9Hz)
      if (nowPerf - lastHudTs > 110) {
        lastHudTs = nowPerf;
        drawMinimap(me);

        const all = Object.values(actorsRef.current).map((a) => a.data);
        const alive = all.filter((f) => f.alive);
        const zone = zoneRef.current;
        const zcx = stateToWorldX(zone.cx, mapW);
        const zcz = stateToWorldZ(zone.cy, mapH);
        const zoneWorldR = stateRadiusToWorld(zone.radius, mapW);
        const inStorm = me ? Math.hypot(me.wx - zcx, me.wz - zcz) > zoneWorldR : false;

        const deg = (((-camYawRef.current * 180) / Math.PI) % 360 + 360) % 360;
        const myTeam = me?.data.team;
        const wSpec = MINI_WEAPONS[me?.data.weapon || 'pistol'];

        setHud((prev) => ({
          ...prev,
          aliveCount: alive.length,
          totalCount: all.length,
          alphaAlive: alive.filter((f) => f.team === 'alpha').length,
          bravoAlive: alive.filter((f) => f.team === 'bravo').length,
          hp: Math.round(me?.data.hp ?? 0),
          shield: Math.round(me?.data.shield ?? 0),
          kills: me?.data.kills ?? 0,
          alive: Boolean(me?.data.alive),
          weapon: me?.data.weapon || 'pistol',
          ammo: ammoRef.current,
          maxAmmo: wSpec.magSize,
          reloading: reloadUntilRef.current > nowMs,
          dashReadyPct: Math.min(
            100,
            Math.max(0, Math.round(((2500 - Math.max(0, dashCooldownUntilRef.current - nowMs)) / 2500) * 100))
          ),
          zoneSec: Math.max(0, Math.ceil((zone.nextShrinkAt - nowMs) / 1000)),
          zonePhase: zone.phase,
          inStorm,
          headingDeg: Math.round(deg),
          killFeed: killFeedRef.current.slice(0, 3),
          placement: me?.data.alive ? alive.length : prev.placement,
          damageDealt: Math.round(me?.data.damageDealt ?? 0),
        }));

        setHitMarker(nowPerf < hitMarkerUntilRef.current);
        setHurtFlash(nowPerf < hurtFlashUntilRef.current);

        // Project 3D ally tags & close enemy HP tags into screen %
        const vw = mount.clientWidth || 1;
        const vh = mount.clientHeight || 1;
        const nextTags: ProjectedTag[] = [];
        for (const act of Object.values(actorsRef.current)) {
          if (!act.data.alive || act.data.id === currentUser.userId) continue;
          const isAlly = isSameTeam(myTeam, act.data.team, teamFormat);
          const dist = me ? Math.hypot(act.wx - me.wx, act.wz - me.wz) : 0;
          if (!isAlly && dist > 62) continue;
          _projVec.set(act.wx, act.wy + 2.45, act.wz).project(camera);
          if (_projVec.z > 1 || _projVec.z < -1) continue;
          const sx = (_projVec.x * 0.5 + 0.5) * vw;
          const sy = (-_projVec.y * 0.5 + 0.5) * vh;
          if (sx < 10 || sx > vw - 10 || sy < 10 || sy > vh - 10) continue;
          nextTags.push({
            id: act.data.id,
            name: act.data.name,
            x: (sx / vw) * 100,
            y: (sy / vh) * 100,
            hpPct: Math.max(0, (act.data.hp / act.data.maxHp) * 100),
            shieldPct: Math.max(0, (act.data.shield / act.data.maxShield) * 100),
            isAlly,
            dist: Math.round(dist),
          });
        }
        setTags(nextTags.slice(0, 10));
      }

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(tick, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onCtx);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      Object.values(actorsRef.current).forEach((a) => a.rig.dispose());
      actorsRef.current = {};
      Object.values(lootMeshesRef.current).forEach((l) => l.dispose());
      lootMeshesRef.current = {};
      bulletsRef.current = [];
      particlesRef.current = [];
      bulletGeo.dispose();
      partGeo.dispose();
      bulletMatCache.forEach((m) => m.dispose());
      shadowTex.dispose();
      built.dispose();
      renderer.dispose();
      if (canvas.parentElement === mount) mount.removeChild(canvas);
    };
    // Mount WebGL canvas once per map/seed/room match
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, mapId, routeId, room.id, teamFormat]);

  // ---------- Touch Joystick & Right-Half Camera Look (CSS 90° Rotation Aware!) ----------
  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    touchJoyRef.current = {
      active: true,
      id: t.identifier,
      ox: t.clientX,
      oy: t.clientY,
      dx: 0,
      dy: 0,
    };
    setJoyKnob({ active: true, x: 0, y: 0 });
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchJoyRef.current.active) return;
    const t = Array.from(e.changedTouches).find((ch) => ch.identifier === touchJoyRef.current.id);
    if (!t) return;
    const screenDX = t.clientX - touchJoyRef.current.ox;
    const screenDY = t.clientY - touchJoyRef.current.oy;
    // Inverse-transform 90° CW CSS rotation so thumb always matches visual direction!
    const rawX = isCssRotatedRef.current ? screenDY : screenDX;
    const rawY = isCssRotatedRef.current ? -screenDX : screenDY;
    const maxR = 38;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(rawY, rawX);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    touchJoyRef.current.dx = kx / maxR;
    touchJoyRef.current.dy = ky / maxR;
    setJoyKnob({ active: true, x: kx, y: ky });
  };

  const handleJoyEnd = () => {
    touchJoyRef.current.active = false;
    touchJoyRef.current.dx = 0;
    touchJoyRef.current.dy = 0;
    setJoyKnob({ active: false, x: 0, y: 0 });
  };

  const handleLookTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchRef.current.active) return;
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchRef.current = { active: true, id: t.identifier, lx: t.clientX, ly: t.clientY };
  };

  const handleLookTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!lookTouchRef.current.active) return;
    const t = Array.from(e.changedTouches).find((ch) => ch.identifier === lookTouchRef.current.id);
    if (!t) return;
    const sdx = t.clientX - lookTouchRef.current.lx;
    const sdy = t.clientY - lookTouchRef.current.ly;
    lookTouchRef.current.lx = t.clientX;
    lookTouchRef.current.ly = t.clientY;
    const dx = isCssRotatedRef.current ? sdy : sdx;
    const dy = isCssRotatedRef.current ? -sdx : sdy;
    camYawRef.current -= dx * 0.0068;
    camPitchRef.current = Math.max(-0.28, Math.min(0.75, camPitchRef.current + dy * 0.0052));
  };

  const handleLookTouchEnd = () => {
    lookTouchRef.current.active = false;
  };

  const compassLabel = (() => {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(hud.headingDeg / 45) % 8;
    return `${dirs[idx]} ${hud.headingDeg}°`;
  })();

  const isVictory = Boolean(
    hud.winnerId &&
      (hud.winnerTeam
        ? actorsRef.current[currentUser.userId]?.data.team === hud.winnerTeam
        : hud.winnerId === currentUser.userId)
  );

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0b1420]">
      {/* Dedicated isolated WebGL canvas container (zero sibling re-render teardown) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Right-half touch camera look zone */}
      {isTouchDevice && !isSpectator && hud.alive && (
        <div
          className="absolute inset-y-0 right-0 w-[55%] z-[5]"
          style={{ touchAction: 'none' }}
          onTouchStart={handleLookTouchStart}
          onTouchMove={handleLookTouchMove}
          onTouchEnd={handleLookTouchEnd}
          onTouchCancel={handleLookTouchEnd}
        />
      )}

      {/* Damage & Storm Red Vignette */}
      {(hurtFlash || hud.inStorm) && (
        <div
          className="absolute inset-0 pointer-events-none z-[6]"
          style={{
            boxShadow: hurtFlash
              ? 'inset 0 0 90px rgba(244,63,94,0.68)'
              : 'inset 0 0 70px rgba(56,189,248,0.45)',
          }}
        />
      )}

      {/* Screen-Projected Ally ★ Tags & Nearby Enemy HP Bars */}
      <div className="absolute inset-0 pointer-events-none z-[7] overflow-hidden">
        {tags.map((tg) => (
          <div
            key={tg.id}
            className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
            style={{ left: `${tg.x}%`, top: `${tg.y}%` }}
          >
            <div
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                tg.isAlly
                  ? 'bg-sky-950/85 text-sky-200 border border-sky-400/50'
                  : 'bg-slate-950/80 text-white'
              }`}
            >
              {tg.isAlly ? `★ ${tg.name}` : tg.name} · {tg.dist}m
            </div>
            <div className="w-11 h-1 bg-slate-950/85 mt-0.5 overflow-hidden rounded-full">
              <div
                className="h-full"
                style={{
                  width: `${tg.hpPct}%`,
                  backgroundColor: tg.isAlly ? '#38bdf8' : tg.hpPct > 45 ? '#22c55e' : '#f43f5e',
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Crisp Center Tactical Crosshair + Hitmarker */}
      {!isSpectator && hud.alive && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[8]">
          {scoped ? (
            <div className="relative w-32 h-32 rounded-full border-2 border-emerald-400/80 flex items-center justify-center">
              <div className="w-full h-[1px] bg-emerald-400/55 absolute" />
              <div className="h-full w-[1px] bg-emerald-400/55 absolute" />
              <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            </div>
          ) : (
            <div className="relative w-6 h-6 flex items-center justify-center">
              <div className="w-2 h-[2px] bg-white/90 absolute left-0" />
              <div className="w-2 h-[2px] bg-white/90 absolute right-0" />
              <div className="h-2 w-[2px] bg-white/90 absolute top-0" />
              <div className="h-2 w-[2px] bg-white/90 absolute bottom-0" />
              <div
                className={`w-1 h-1 rounded-full ${
                  hitMarker ? 'bg-rose-400 scale-150' : 'bg-emerald-400'
                }`}
              />
            </div>
          )}
        </div>
      )}

      {/* Top HUD Bar (Solid dark RGBA, zero backdrop-blur for silky WebGL FPS!) */}
      <div className="absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2 pointer-events-none">
        {/* Top-Left: Live Minimap + Kill Feed */}
        <div className="flex flex-col gap-1.5 items-start">
          <div className="rounded-lg overflow-hidden border border-white/25 bg-[#090e18e6] p-0.5 shadow-lg">
            <canvas ref={minimapRef} width={88} height={88} className="w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] rounded" />
          </div>
          {hud.killFeed.length > 0 && (
            <div className="flex flex-col gap-0.5 max-w-[190px]">
              {hud.killFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="text-[10px] font-medium text-amber-100 bg-[#0b1120cc] px-2 py-0.5 rounded truncate"
                >
                  {ev.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top-Center: Compass + Zone + Alive / Team Counter */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-2.5 bg-[#0b1120d9] border border-white/15 px-3 py-1 rounded-lg text-[11px] font-mono tabular-nums text-white">
            <span className="font-semibold text-emerald-300">{compassLabel}</span>
            <span className="text-white/30">·</span>
            <span className="text-sky-300">
              Z{hud.zonePhase} {hud.zoneSec}s
            </span>
          </div>
          <div className="flex items-center gap-2 bg-[#0b1120d9] border border-white/15 px-3 py-1 rounded-lg text-xs font-mono tabular-nums text-white">
            {isTeamMode ? (
              <>
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-sky-300 font-bold">{hud.alphaAlive}</span>
                <span className="text-white/40">vs</span>
                <span className="text-rose-400 font-bold">{hud.bravoAlive}</span>
              </>
            ) : (
              <>
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-bold">
                  {hud.aliveCount}/{hud.totalCount}
                </span>
              </>
            )}
            <span className="text-white/30">·</span>
            <Skull className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-bold text-amber-300">{hud.kills}</span>
          </div>
        </div>

        {/* Top-Right: Graphics Quality Toggle */}
        <button
          type="button"
          onClick={toggleQuality}
          className="pointer-events-auto min-h-[34px] px-2.5 rounded-lg bg-[#0b1120e0] border border-white/20 text-[10px] font-mono font-bold text-white flex items-center gap-1 hover:bg-slate-800 cursor-pointer"
          title={bn ? 'গ্রাফিক্স কোয়ালিটি' : 'Graphics Quality'}
        >
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span>{quality === 'high' ? (bn ? '3D HIGH' : 'HIGH') : bn ? '3D LOW' : 'LOW'}</span>
        </button>
      </div>

      {/* Bottom-Center Compact Status Bar (HP / Shield / Weapon / Ammo) */}
      {!isSpectator && hud.alive && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2.5 bg-[#0b1120e0] border border-white/15 rounded-xl px-3 py-1.5 text-white pointer-events-none">
          <div className="flex flex-col gap-1 w-28 sm:w-36">
            <div className="flex items-center gap-1.5">
              <Heart className="w-3 h-3 text-emerald-400 shrink-0" />
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${hud.hp}%`,
                    backgroundColor: hud.hp > 50 ? '#22c55e' : hud.hp > 25 ? '#f59e0b' : '#f43f5e',
                  }}
                />
              </div>
              <span className="text-[10px] font-mono tabular-nums w-6 text-right">{hud.hp}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Shield className="w-3 h-3 text-sky-400 shrink-0" />
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${Math.min(100, (hud.shield / 60) * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono tabular-nums w-6 text-right text-sky-300">
                {hud.shield}
              </span>
            </div>
          </div>

          <div className="h-7 w-[1px] bg-white/15" />

          <div className="flex flex-col items-end font-mono tabular-nums min-w-[66px]">
            <span className="text-[10px] font-semibold text-amber-300 uppercase">
              {bn ? MINI_WEAPONS[hud.weapon].labelBn : MINI_WEAPONS[hud.weapon].labelEn}
            </span>
            <span className="text-xs font-bold leading-none mt-0.5">
              {hud.reloading ? (bn ? 'রিলোড...' : 'RLD') : `${hud.ammo}/${hud.maxAmmo}`}
            </span>
          </div>
        </div>
      )}

      {/* Left Virtual Movement Joystick */}
      {isTouchDevice && !isSpectator && hud.alive && (
        <div
          className="absolute bottom-5 left-5 w-28 h-28 rounded-full bg-slate-950/45 border-2 border-white/25 flex items-center justify-center z-20"
          style={{ touchAction: 'none' }}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
        >
          <div
            className="w-12 h-12 rounded-full bg-white/75 shadow-lg border-2 border-emerald-400/70 pointer-events-none"
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          />
        </div>
      )}

      {/* Right Thumb Action Cluster (Free Fire style arc) */}
      {isTouchDevice && !isSpectator && hud.alive && (
        <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScoped((s) => !s)}
              className={`w-11 h-11 rounded-full border text-[10px] font-bold flex items-center justify-center active:scale-95 ${
                scoped
                  ? 'bg-emerald-600/90 border-emerald-300 text-white'
                  : 'bg-[#0b1120d9] border-white/25 text-white'
              }`}
              aria-label="Scope"
            >
              ADS
            </button>
            <button
              type="button"
              onClick={tryReload}
              className="w-11 h-11 rounded-full bg-[#0b1120d9] border border-white/25 text-white flex items-center justify-center active:scale-95"
              aria-label="Reload"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-end gap-2.5">
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={triggerDash}
                className="w-12 h-12 rounded-full bg-sky-900/80 border border-sky-400/60 text-sky-200 flex items-center justify-center active:scale-95"
                aria-label="Dash"
              >
                <Zap className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={triggerJump}
                className="w-12 h-12 rounded-full bg-[#0b1120d9] border border-white/30 text-white text-[10px] font-bold flex items-center justify-center active:scale-95"
                aria-label="Jump"
              >
                JMP
              </button>
            </div>
            <button
              type="button"
              style={{ touchAction: 'none' }}
              onTouchStart={() => {
                fireHeldRef.current = true;
              }}
              onTouchEnd={() => {
                fireHeldRef.current = false;
              }}
              onTouchCancel={() => {
                fireHeldRef.current = false;
              }}
              onMouseDown={() => {
                fireHeldRef.current = true;
              }}
              onMouseUp={() => {
                fireHeldRef.current = false;
              }}
              className="w-[74px] h-[74px] rounded-full bg-rose-600/90 border-2 border-rose-300 text-white flex flex-col items-center justify-center shadow-xl active:scale-95"
              aria-label="Fire"
            >
              <Crosshair className="w-7 h-7" />
              <span className="text-[9px] font-bold leading-none mt-0.5">{bn ? 'ফায়ার' : 'FIRE'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Desktop Control Hint */}
      {!isTouchDevice && hud.alive && (
        <div className="absolute bottom-2.5 right-3 z-10 text-[10px] text-white/75 bg-[#0b1120bf] px-2.5 py-1 rounded-lg pointer-events-none">
          WASD · Drag/Mouse Look · Click/F Fire · Space Jump · Shift Dash · R Reload · Q Scope
        </div>
      )}

      {/* WebGL Context Lost Notice */}
      {contextLost && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-4 text-center text-white">
          <p className="text-sm font-bold">{bn ? '3D রেন্ডারিং রিস্টার্ট হচ্ছে...' : 'Restoring 3D graphics...'}</p>
        </div>
      )}

      {/* Victory / Defeat Summary Overlay */}
      {hud.winnerId && (
        <div className="absolute inset-0 z-30 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 text-center space-y-3 text-white shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Trophy className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold">
              {isVictory
                ? bn
                  ? 'বিজয়ী!'
                  : 'Victory!'
                : bn
                ? 'ম্যাচ শেষ'
                : 'Match Finished'}
            </h3>
            <p className="text-xs text-slate-300">
              {bn ? 'জয়ী: ' : 'Winner: '}
              <span className="font-bold text-emerald-400">{hud.winnerName}</span>
            </p>
            <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-800 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-slate-400">{bn ? 'কিল' : 'KILLS'}</div>
                <div className="font-bold text-amber-300 text-base">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">{bn ? 'ড্যামেজ' : 'DMG'}</div>
                <div className="font-bold text-sky-300 text-base">{hud.damageDealt}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">{bn ? 'র‍্যাংক' : 'RANK'}</div>
                <div className="font-bold text-emerald-300 text-base">#{hud.placement}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onLeaveRoom()}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              {bn ? 'লবিতে ফিরুন' : 'Back to Lobby'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
