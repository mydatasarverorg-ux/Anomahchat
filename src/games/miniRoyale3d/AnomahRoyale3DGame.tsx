import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CarFront,
  Crosshair,
  Flame,
  Heart,
  LogOut,
  Map as MapIcon,
  Package,
  RotateCw,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { GameEngineProps } from '../../types/gaming';
import { playGameSound } from '../soundFx';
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
  MINI_VEHICLES,
  MINI_WEAPONS,
  MR_MAP_H,
  MR_MAP_W,
  MR_MATCH_ZONE_MIN_R,
  type MiniFighter,
  type MiniKillEvent,
  type MiniLootItem,
  type MiniRoyaleState,
  type MiniVehicleState,
  type MiniWeaponId,
} from '../miniRoyale/types';
import { detectSoftwareGl } from './materials3d';
import {
  loadRoyaleControlSettings,
  saveRoyaleControlSettings,
  type RoyaleControlSettings,
} from './loadoutAndSettings';
import { RoyaleSettingsModal } from './RoyaleSettingsModal';
import {
  createContactShadowTexture,
  createLootPickup3D,
  createSoldierRig,
  createVehicleRig,
  updateSoldierWeaponVisual,
  type LootMeshBundle,
  type SoldierRig,
  type VehicleRig,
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
  getIndoorCeilingY,
  getVehicleSpawnCandidates,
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

interface SimVehicle {
  data: MiniVehicleState;
  wx: number;
  wy: number;
  wz: number;
  yaw: number;
  speed: number;
  steer: number;
  wheelSpin: number;
  rig: VehicleRig;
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
const _bulletLook = new THREE.Vector3();

export function AnomahRoyale3DGame({
  room,
  currentUser,
  language,
  isHost,
  isSpectator,
  soundEnabled,
  isCssRotated = false,
  onPatchStateFields,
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

  const [controlSettings, setControlSettings] = useState<RoyaleControlSettings>(() =>
    loadRoyaleControlSettings()
  );
  const controlSettingsRef = useRef<RoyaleControlSettings>(controlSettings);
  controlSettingsRef.current = controlSettings;

  const [quality, setQuality] = useState<W3GraphicsQuality>(() => controlSettings.graphics);
  const qualityRef = useRef<W3GraphicsQuality>(quality);
  qualityRef.current = quality;

  const [showSettings, setShowSettings] = useState(false);
  useEffect(() => {
    if (showSettings && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [showSettings]);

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
  const [nearbyLootLabel, setNearbyLootLabel] = useState<string | null>(null);
  const [nearbyVehiclePrompt, setNearbyVehiclePrompt] = useState<{ id: string; label: string } | null>(null);
  const [showBigMap, setShowBigMap] = useState(false);
  const bigMapCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
    zoneSec: 22,
    zonePhase: 1,
    inStorm: false,
    headingDeg: 0,
    killFeed: [] as MiniKillEvent[],
    winnerId: '' as string,
    winnerName: '' as string,
    winnerTeam: '' as RoyaleTeamId | '',
    placement: 1,
    damageDealt: 0,
    drivingVehicleId: null as string | null,
    drivingVehicleLabel: '',
    drivingSpeedKmh: 0,
    drivingVehicleHp: 0,
    drivingVehicleMaxHp: 100,
  }));

  // Live simulation refs
  const actorsRef = useRef<Record<string, SimActor>>({});
  const vehiclesRef = useRef<Record<string, SimVehicle>>({});
  const lootRef = useRef<MiniLootItem[]>([]);
  const lootMeshesRef = useRef<Record<string, LootMeshBundle>>({});
  const zoneRef = useRef(
    initialState?.zone ?? {
      cx: mapW / 2,
      cy: mapH / 2,
      radius: 760,
      targetRadius: 480,
      phase: 1,
      nextShrinkAt: Date.now() + 22000,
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
  const turboHeldRef = useRef(false);
  const vehicleToggleQueuedRef = useRef(false);
  const touchJoyRef = useRef({ active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 });
  const lookTouchRef = useRef({ active: false, id: -1, lx: 0, ly: 0 });
  const fireTouchRef = useRef({ active: false, id: -1, lx: 0, ly: 0 });
  const leftFireTouchIdRef = useRef<number | null>(null);
  const rightFireActiveRef = useRef(false);
  const leftFireActiveRef = useRef(false);
  const manualPickupQueuedRef = useRef(false);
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
  const lastVehicleSyncRef = useRef(0);
  const lastRamHitRef = useRef<Record<string, number>>({});
  const stateVersionRef = useRef(room.stateVersion || 1);
  const pausedRef = useRef(room.status === 'paused');
  const soundEnabledRef = useRef(soundEnabled);
  const isCssRotatedRef = useRef(isCssRotated);
  const latestRoomPlayersRef = useRef<Record<string, MiniFighter> | null>(null);
  const hitMarkerUntilRef = useRef(0);
  const hurtFlashUntilRef = useRef(0);
  const fireWeaponFnRef = useRef<
    ((shooter: SimActor, aimYaw: number, aimPitch: number, playAudio: boolean) => void) | null
  >(null);

  pausedRef.current = room.status === 'paused' || showSettings;
  soundEnabledRef.current = soundEnabled;
  isCssRotatedRef.current = isCssRotated;
  stateVersionRef.current = Math.max(stateVersionRef.current, room.stateVersion || 1);

  const handleUpdateControlSettings = (next: RoyaleControlSettings) => {
    setControlSettings(next);
    saveRoyaleControlSettings(next);
    if (next.graphics !== quality) {
      setQuality(next.graphics);
      applyQualityFnRef.current?.(next.graphics);
    }
  };

  const toggleQuality = () => {
    const next: W3GraphicsQuality = quality === 'high' ? 'low' : 'high';
    setQuality(next);
    applyQualityFnRef.current?.(next);
    const updated = { ...controlSettings, graphics: next };
    setControlSettings(updated);
    saveRoyaleControlSettings(updated);
  };

  const addKillFeed = (text: string) => {
    killFeedRef.current = [
      { id: `k_${Date.now()}_${Math.random()}`, text, ts: Date.now() },
      ...killFeedRef.current,
    ].slice(0, 4);
  };

  const syncFields = (fields: Record<string, unknown>) => {
    if (onPatchStateFields) {
      onPatchStateFields(fields).catch(() => {});
    } else {
      void import('../../services/gamingService')
        .then((m) => m.patchGameEngineFields(room.id, stateVersionRef.current, fields))
        .catch(() => {});
    }
  };

  const selfSyncIntervalMs = onPatchStateFields ? 75 : 240;
  const vehSyncIntervalMs = onPatchStateFields ? 90 : 260;
  const hostSyncIntervalMs = onPatchStateFields ? 180 : 520;

  const pushLocalPatch = (force = false, includeVitals = false) => {
    if (isSpectator || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastSelfSyncRef.current < selfSyncIntervalMs) return;
    const me = actorsRef.current[currentUser.userId];
    if (!me) return;
    lastSelfSyncRef.current = now;
    me.data.x = worldToStateX(me.wx, mapW);
    me.data.y = worldToStateY(me.wz, mapH);
    me.data.angle = me.yaw;
    me.data.updatedAt = now;
    const prefix = `gameState.players.${currentUser.userId}`;
    const patch: Record<string, unknown> = {
      [`${prefix}.x`]: me.data.x,
      [`${prefix}.y`]: me.data.y,
      [`${prefix}.angle`]: me.data.angle,
      [`${prefix}.pitch`]: me.data.pitch ?? 0,
      [`${prefix}.weapon`]: me.data.weapon,
      [`${prefix}.kills`]: me.data.kills,
      [`${prefix}.damageDealt`]: Math.round(me.data.damageDealt),
      [`${prefix}.lastShotAt`]: me.data.lastShotAt || 0,
      [`${prefix}.vehicleId`]: me.data.vehicleId || null,
      [`${prefix}.updatedAt`]: now,
    };
    if (me.data.speedBoostUntil) {
      patch[`${prefix}.speedBoostUntil`] = me.data.speedBoostUntil;
    }
    if (includeVitals) {
      patch[`${prefix}.hp`] = me.data.hp;
      patch[`${prefix}.shield`] = me.data.shield;
      patch[`${prefix}.alive`] = me.data.alive;
    }
    syncFields(patch);
  };

  const pushVehiclesPatch = (force = false) => {
    if (isSpectator || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastVehicleSyncRef.current < vehSyncIntervalMs) return;
    lastVehicleSyncRef.current = now;
    const list = Object.values(vehiclesRef.current).map((v) => ({
      ...v.data,
      x: worldToStateX(v.wx, mapW),
      y: worldToStateY(v.wz, mapH),
      angle: v.yaw,
      hp: Math.max(0, Math.round(v.data.hp)),
    }));
    syncFields({
      'gameState.vehicles': list,
    });
  };

  const pushHostWorldPatch = (force = false) => {
    if (!isHost || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastHostSyncRef.current < hostSyncIntervalMs) return;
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
    syncFields(fields);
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
    // Sync remote players & PvP damage into existing 3D actors
    const actors = actorsRef.current;
    for (const [id, remote] of Object.entries(gs.players)) {
      const existing = actors[id];
      if (!existing) continue;
      if (id === currentUser.userId && !isSpectator) {
        const tookDamage =
          remote.hp < existing.data.hp - 0.1 || remote.shield < existing.data.shield - 0.1;
        if (tookDamage) {
          existing.data.hp = Math.max(0, remote.hp);
          existing.data.shield = Math.max(0, remote.shield);
          hurtFlashUntilRef.current = performance.now() + 240;
          shakeRef.current = Math.min(0.6, shakeRef.current + 0.28);
          playGameSound('hit', soundEnabledRef.current);
        }
        if (!remote.alive && existing.data.alive) {
          existing.data.alive = false;
          existing.data.hp = 0;
          existing.data.vehicleId = null;
        }
        continue;
      }
      if (isHost && remote.isBot) continue;
      if (remote.updatedAt >= existing.data.updatedAt - 60) {
        const prevShotAt = existing.data.lastShotAt || 0;
        const justKilled = existing.data.alive && !remote.alive;
        existing.data = { ...remote };
        existing.wx = stateToWorldX(remote.x, mapW);
        existing.wz = stateToWorldZ(remote.y, mapH);
        const gh = groundHeightAt(existing.wx, existing.wz, mapId, seed, true);
        if (Math.abs(existing.wy - gh) > 0.6) existing.wy = gh;
        existing.yaw = remote.angle;
        if (
          remote.alive &&
          remote.lastShotAt &&
          remote.lastShotAt > prevShotAt &&
          fireWeaponFnRef.current
        ) {
          fireWeaponFnRef.current(existing, remote.angle, remote.pitch || 0, false);
        }
        void justKilled;
      }
    }

    // Sync remote vehicles (other drivers moving vehicles or vehicle damage)
    if (Array.isArray(gs.vehicles)) {
      const myVehId = actors[currentUser.userId]?.data.vehicleId;
      for (const rv of gs.vehicles) {
        const sv = vehiclesRef.current[rv.id];
        if (!sv) continue;
        if (rv.hp < sv.data.hp) sv.data.hp = rv.hp;
        if (myVehId === rv.id && !isSpectator) continue;
        if (rv.updatedAt >= sv.data.updatedAt - 40) {
          sv.data = { ...rv };
          sv.wx = stateToWorldX(rv.x, mapW);
          sv.wz = stateToWorldZ(rv.y, mapH);
          sv.wy = Math.max(groundHeightAt(sv.wx, sv.wz, mapId, seed, true), W3_WATER_LEVEL + 0.12);
          sv.yaw = rv.angle;
        }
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
      if (k === 'e') vehicleToggleQueuedRef.current = true;
      if (k === 'm') setShowBigMap((v) => !v);
      if (k === 'shift') {
        turboHeldRef.current = true;
        triggerDash();
      }
      if (k === 'q') setScoped((s) => !s);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'f') fireHeldRef.current = false;
      if (k === 'shift') turboHeldRef.current = false;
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

    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.25, 1100);

    const built = buildExpansiveWorld3D(renderer, layout, routeId, qualityRef.current, isSoftwareGl);
    const scene = built.scene;
    sceneRef.current = scene;
    applyQualityFnRef.current = (q: W3GraphicsQuality) => built.applyQuality(q, isSoftwareGl);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const shadowTex = createContactShadowTexture();
    shadowTexRef.current = shadowTex;

    // Shared glowing tracer bolt geometry for bullets & debris particles (zero per-shot allocation!)
    const bulletGeo = new THREE.CylinderGeometry(0.065, 0.09, 1.38, 6);
    bulletGeo.rotateX(Math.PI / 2);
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
      const seat = room.playerProfiles[f.id];
      const rig = createSoldierRig(f.color, f.weapon, isLocal, isAlly, shadowTex, {
        outfitId: f.outfitId || seat?.outfitId,
        gunSkin: f.gunSkin || seat?.gunSkin,
      });
      const rawWx = stateToWorldX(f.x, mapW);
      const rawWz = stateToWorldZ(f.y, mapH);
      const baseWy = groundHeightAt(rawWx, rawWz, mapId, seed, true);
      const safePos = resolvePlayerColliders(
        rawWx,
        baseWy,
        rawWz,
        W3_PLAYER_RADIUS + 0.35,
        layout.colliders
      );
      const wx = safePos.x;
      const wz = safePos.z;
      const wy = Math.max(groundHeightAt(wx, wz, mapId, seed, true), safePos.floorY);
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

    // Spawn Drivable 3D Vehicles (from room state or deterministic roadside fallback)
    const initialVehicles: MiniVehicleState[] =
      gs?.vehicles && gs.vehicles.length > 0
        ? gs.vehicles.map((v) => ({ ...v }))
        : getVehicleSpawnCandidates(seed, mapId).map((vs) => {
            const spec = MINI_VEHICLES[vs.kind];
            return {
              id: vs.id,
              kind: vs.kind,
              x: worldToStateX(vs.x, mapW),
              y: worldToStateY(vs.z, mapH),
              angle: vs.rotY,
              driverId: null,
              hp: spec.maxHp,
              maxHp: spec.maxHp,
              updatedAt: Date.now(),
            };
          });

    for (const v of initialVehicles) {
      const vx = stateToWorldX(v.x, mapW);
      const vz = stateToWorldZ(v.y, mapH);
      const vy = Math.max(groundHeightAt(vx, vz, mapId, seed, true), W3_WATER_LEVEL + 0.15);
      const rig = createVehicleRig(v.kind, shadowTex);
      rig.root.position.set(vx, vy, vz);
      rig.root.rotation.y = v.angle;
      rig.root.visible = v.hp > 0;
      scene.add(rig.root);
      vehiclesRef.current[v.id] = {
        data: { ...v },
        wx: vx,
        wy: vy,
        wz: vz,
        yaw: v.angle,
        speed: 0,
        steer: 0,
        wheelSpin: 0,
        rig,
      };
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

    // Desktop mouse look (Pointer Lock when supported + smooth drag fallback)
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 2) {
        setScoped((s) => !s);
        return;
      }
      if (!isTouchDevice && document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        try {
          const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Safe fallback to drag-look if pointer lock is blocked by iframe sandbox
        }
      }
      mouseDragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
      if (e.button === 0 && !isTouchDevice) {
        fireHeldRef.current = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const cs = controlSettingsRef.current;
      const isLocked = document.pointerLockElement === canvas;
      if (!isLocked && !mouseDragRef.current.active) return;
      const dx = isLocked ? e.movementX : e.clientX - mouseDragRef.current.lx;
      const dy = isLocked ? e.movementY : e.clientY - mouseDragRef.current.ly;
      mouseDragRef.current.lx = e.clientX;
      mouseDragRef.current.ly = e.clientY;
      const sens =
        (scopedRef.current ? 0.0038 * (cs.scopeSens / 100) : 0.0056 * (cs.generalSens / 100));
      const yDir = cs.invertY ? -1 : 1;
      camYawRef.current -= dx * sens;
      camPitchRef.current = Math.max(-0.34, Math.min(0.78, camPitchRef.current + dy * sens * 0.78 * yDir));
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
      shooter.muzzleUntil = performance.now() + 75;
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
        const vx = Math.sin(fy) * cp * spd;
        const vy = Math.sin(fp) * spd;
        const vz = Math.cos(fy) * cp * spd;
        const mesh = new THREE.Mesh(bulletGeo, bMat);
        mesh.position.set(mx, my, mz);
        _bulletLook.set(mx + vx, my + vy, mz + vz);
        mesh.lookAt(_bulletLook);
        mesh.scale.set(
          spec.id === 'sniper' ? 1.3 : 0.95,
          spec.id === 'sniper' ? 1.3 : 0.95,
          spec.id === 'sniper' ? 1.6 : 1.0
        );
        scene.add(mesh);
        bulletsRef.current.push({
          ownerId: shooter.data.id,
          x: mx,
          y: my,
          z: mz,
          vx,
          vy,
          vz,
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
    fireWeaponFnRef.current = fireWeapon3D;

    const drawMapToCanvas = (canvas: HTMLCanvasElement, me: SimActor | undefined, isBig: boolean) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const s = canvas.width;
      const pad = isBig ? 14 : 4;
      const span = s - pad * 2;
      const toX = (wx: number) => pad + ((wx + W3_HALF) / W3_SIZE) * span;
      const toY = (wz: number) => pad + ((wz + W3_HALF) / W3_SIZE) * span;

      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = mapTheme.oceanBg;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = mapTheme.groundBg;
      ctx.fillRect(pad, pad, span, span);

      // Roads
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.3)';
      ctx.lineWidth = isBig ? 3.5 : 1.6;
      for (const r of layout.roads) {
        ctx.beginPath();
        ctx.moveTo(toX(r.x1), toY(r.z1));
        ctx.lineTo(toX(r.x2), toY(r.z2));
        ctx.stroke();
      }

      // Buildings
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (const b of layout.buildings) {
        const bw = isBig ? Math.max(4, (b.w / W3_SIZE) * span) : 3.2;
        const bd = isBig ? Math.max(4, (b.d / W3_SIZE) * span) : 3.2;
        ctx.fillRect(toX(b.x) - bw / 2, toY(b.z) - bd / 2, bw, bd);
      }

      // Vehicles (Amber dots!)
      for (const v of Object.values(vehiclesRef.current)) {
        if (v.data.hp <= 0) continue;
        ctx.fillStyle = v.data.driverId ? '#fb923c' : '#facc15';
        const vx = toX(v.wx);
        const vy = toY(v.wz);
        const vs = isBig ? 5 : 2.6;
        ctx.fillRect(vx - vs / 2, vy - vs / 2, vs, vs);
      }

      // Landmark names on Full Tactical Map
      if (isBig) {
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        for (const lm of layout.landmarks) {
          const lx = toX(lm.x);
          const ly = toY(lm.z);
          ctx.fillStyle = 'rgba(0,0,0,0.68)';
          ctx.fillText(bn ? lm.bn : lm.en, lx + 1, ly + 1);
          ctx.fillStyle = '#fde68a';
          ctx.fillText(bn ? lm.bn : lm.en, lx, ly);
        }
      }

      // Safe zone circle
      const zone = zoneRef.current;
      const zcx = stateToWorldX(zone.cx, mapW);
      const zcz = stateToWorldZ(zone.cy, mapH);
      const zr = stateRadiusToWorld(zone.radius, mapW);
      ctx.strokeStyle = mapTheme.stormRing;
      ctx.lineWidth = isBig ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.arc(toX(zcx), toY(zcz), (zr / W3_SIZE) * span, 0, Math.PI * 2);
      ctx.stroke();

      // Drop route dashed line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isBig ? 1.8 : 1;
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
          ctx.fillStyle = 'rgba(255,255,255,0.24)';
          ctx.beginPath();
          ctx.moveTo(px, py);
          const dirA = Math.atan2(Math.cos(camYawRef.current), Math.sin(camYawRef.current));
          ctx.arc(px, py, isBig ? 22 : 14, dirA - 0.5, dirA + 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, isBig ? 4.8 : 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (isAlly) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(px, py, isBig ? 4.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const d = me ? Math.hypot(act.wx - me.wx, act.wz - me.wz) : 0;
          if (d < 135 || performance.now() < act.muzzleUntil + 1500) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(px, py, isBig ? 4 : 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    const drawMinimap = (me: SimActor | undefined) => {
      if (minimapRef.current) drawMapToCanvas(minimapRef.current, me, false);
      if (bigMapCanvasRef.current) drawMapToCanvas(bigMapCanvasRef.current, me, true);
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

      // Animate dynamic sky clouds, ocean waves, grass wind & biome weather particles
      built.updateEffects(nowPerf, camera.position.x, camera.position.y, camera.position.z);

      if (!pausedRef.current && !finishedSentRef.current) {
        const actors = actorsRef.current;
        const allActors = Object.values(actors);
        const me = actors[currentUser.userId];
        const zone = zoneRef.current;
        const zcx = stateToWorldX(zone.cx, mapW);
        const zcz = stateToWorldZ(zone.cy, mapH);

        // 1. Larger & Slower Safe Zone shrinking (rewards exploration, vehicles & search-and-hunt)
        if (isHost || room.playerIds.length <= 1) {
          if (nowMs >= zone.nextShrinkAt && zone.radius > zone.targetRadius) {
            const shrinkRate = (mapW / 1280) * 6.4;
            zone.radius = Math.max(zone.targetRadius, zone.radius - shrinkRate * dt);
            if (zone.radius <= zone.targetRadius && zone.radius > MR_MATCH_ZONE_MIN_R) {
              zone.phase += 1;
              zone.targetRadius = Math.max(MR_MATCH_ZONE_MIN_R * 0.72, zone.radius * 0.68);
              zone.nextShrinkAt = nowMs + 18000;
            }
          }
        }
        const zoneWorldR = stateRadiusToWorld(zone.radius, mapW);
        built.updateZoneVisual(zcx, zcz, zoneWorldR);

        // 2. Local player vehicle enter/exit + driving physics OR on-foot movement/shooting
        if (me && me.data.alive && !isSpectator) {
          const curVeh = me.data.vehicleId ? vehiclesRef.current[me.data.vehicleId] : undefined;

          // Handle Enter / Exit Vehicle button or [E] key
          if (vehicleToggleQueuedRef.current) {
            vehicleToggleQueuedRef.current = false;
            if (curVeh) {
              // Exit vehicle safely onto left shoulder clear of walls
              const exitWx = curVeh.wx - Math.cos(curVeh.yaw) * 2.6;
              const exitWz = curVeh.wz + Math.sin(curVeh.yaw) * 2.6;
              const res = resolvePlayerColliders(
                exitWx,
                curVeh.wy,
                exitWz,
                W3_PLAYER_RADIUS,
                layout.colliders
              );
              me.wx = res.x;
              me.wz = res.z;
              me.wy = Math.max(groundHeightAt(me.wx, me.wz, mapId, seed, true), W3_WATER_LEVEL + 0.15);
              me.vy = 0;
              me.data.vehicleId = null;
              curVeh.data.driverId = null;
              curVeh.data.updatedAt = nowMs;
              playGameSound('click', soundEnabledRef.current);
              pushLocalPatch(true, false);
              pushVehiclesPatch(true);
            } else {
              // Find closest unoccupied intact vehicle within 5.5m
              let bestVeh: SimVehicle | null = null;
              let bestD = 5.5;
              for (const v of Object.values(vehiclesRef.current)) {
                if (v.data.hp <= 0) continue;
                if (v.data.driverId && v.data.driverId !== me.data.id) continue;
                const d = Math.hypot(v.wx - me.wx, v.wz - me.wz);
                if (d < bestD) {
                  bestD = d;
                  bestVeh = v;
                }
              }
              if (bestVeh) {
                me.data.vehicleId = bestVeh.data.id;
                bestVeh.data.driverId = me.data.id;
                bestVeh.data.updatedAt = nowMs;
                setScoped(false);
                fireHeldRef.current = false;
                playGameSound('dash', soundEnabledRef.current);
                pushLocalPatch(true, false);
                pushVehiclesPatch(true);
              }
            }
          }

          const activeVeh = me.data.vehicleId ? vehiclesRef.current[me.data.vehicleId] : undefined;
          if (activeVeh && activeVeh.data.hp > 0) {
            // ---------- VEHICLE DRIVING PHYSICS ----------
            const vSpec = MINI_VEHICLES[activeVeh.data.kind];
            let throttle = 0;
            let steerInput = 0;
            if (keysRef.current.has('w') || keysRef.current.has('arrowup')) throttle += 1;
            if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) throttle -= 1;
            if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) steerInput += 1;
            if (keysRef.current.has('d') || keysRef.current.has('arrowright')) steerInput -= 1;
            if (touchJoyRef.current.active) {
              throttle -= touchJoyRef.current.dy;
              steerInput -= touchJoyRef.current.dx;
            }
            throttle = Math.max(-1, Math.min(1, throttle));
            steerInput = Math.max(-1, Math.min(1, steerInput));

            const boostActive =
              (turboHeldRef.current || keysRef.current.has('shift')) && throttle > 0.2;
            const topFwd = vSpec.maxSpeed * (boostActive ? vSpec.boostMult : 1);
            const targetSpd =
              throttle > 0.05
                ? throttle * topFwd
                : throttle < -0.05
                ? throttle * vSpec.reverseSpeed
                : 0;
            const accelRate = throttle === 0 ? 18 : 26 * (boostActive ? 1.35 : 1);
            activeVeh.speed = THREE.MathUtils.damp(
              activeVeh.speed,
              targetSpd,
              accelRate * 0.12,
              dt
            );

            // Realistic vehicle steering scales with rolling speed (reverses sign when backing up)
            const rollRatio = Math.min(1, Math.abs(activeVeh.speed) / 6.5);
            const dirSign = activeVeh.speed >= -0.5 ? 1 : -1;
            activeVeh.yaw += steerInput * vSpec.turnRate * rollRatio * dirSign * dt;
            activeVeh.steer = THREE.MathUtils.damp(activeVeh.steer, steerInput * 0.44, 12, dt);
            activeVeh.wheelSpin += activeVeh.speed * dt * 2.1;

            const prevVx = activeVeh.wx;
            const prevVz = activeVeh.wz;
            const candVx = activeVeh.wx + Math.sin(activeVeh.yaw) * activeVeh.speed * dt;
            const candVz = activeVeh.wz + Math.cos(activeVeh.yaw) * activeVeh.speed * dt;

            const vRes = resolvePlayerColliders(
              candVx,
              activeVeh.wy,
              candVz,
              vSpec.radius,
              layout.colliders
            );
            activeVeh.wx = vRes.x;
            activeVeh.wz = vRes.z;
            // Damp speed smoothly if bumper grazes a building or boulder
            const expectedStep = Math.abs(activeVeh.speed) * dt;
            const actualStep = Math.hypot(activeVeh.wx - prevVx, activeVeh.wz - prevVz);
            if (expectedStep > 0.05 && actualStep < expectedStep * 0.45) {
              activeVeh.speed *= 0.6;
            }

            const vGround = groundHeightAt(activeVeh.wx, activeVeh.wz, mapId, seed, true);
            activeVeh.wy = Math.max(vGround, W3_WATER_LEVEL + 0.15);
            if (vGround < W3_WATER_LEVEL + 0.3) {
              // Wade slowly through shallow water/lava
              activeVeh.speed *= 0.94;
            }

            activeVeh.data.x = worldToStateX(activeVeh.wx, mapW);
            activeVeh.data.y = worldToStateY(activeVeh.wz, mapH);
            activeVeh.data.angle = activeVeh.yaw;
            activeVeh.data.updatedAt = nowMs;

            // Tire dust trail bursts while speeding
            if (Math.abs(activeVeh.speed) > 15 && Math.random() < 0.45) {
              const rx = activeVeh.wx - Math.sin(activeVeh.yaw) * 2.1;
              const rz = activeVeh.wz - Math.cos(activeVeh.yaw) * 2.1;
              spawnBurst(rx, activeVeh.wy + 0.35, rz, '#cbd5e1', 1);
            }

            // Vehicle Ramming Damage against enemies!
            if (Math.abs(activeVeh.speed) > 12) {
              for (const other of allActors) {
                if (!other.data.alive || other.data.id === me.data.id) continue;
                if (isSameTeam(me.data.team, other.data.team, teamFormat)) continue;
                const dRam = Math.hypot(other.wx - activeVeh.wx, other.wz - activeVeh.wz);
                const lastRam = lastRamHitRef.current[other.data.id] || 0;
                if (dRam < vSpec.radius + 1.05 && nowMs - lastRam > 900) {
                  lastRamHitRef.current[other.data.id] = nowMs;
                  const ramDmg = Math.min(82, Math.round(Math.abs(activeVeh.speed) * 2.1));
                  let rem = ramDmg;
                  if (other.data.shield > 0) {
                    const ab = Math.min(other.data.shield, rem * 0.55);
                    other.data.shield = Math.max(0, other.data.shield - ab);
                    rem -= ab;
                  }
                  other.data.hp = Math.max(0, other.data.hp - rem);
                  me.data.damageDealt += ramDmg;
                  hitMarkerUntilRef.current = nowPerf + 200;
                  shakeRef.current = Math.min(0.55, shakeRef.current + 0.25);
                  spawnBurst(other.wx, other.wy + 1.0, other.wz, '#facc15', 10);
                  playGameSound('hit', soundEnabledRef.current);

                  let killedNow = false;
                  if (other.data.hp <= 0) {
                    killedNow = true;
                    other.data.alive = false;
                    me.data.kills += 1;
                    addKillFeed(`${me.data.name} 🚗 ${other.data.name}`);
                    playGameSound('kill', soundEnabledRef.current);
                  }
                  if (room.playerIds.length > 1) {
                    const p: Record<string, unknown> = {
                      [`gameState.players.${other.data.id}.hp`]: Math.round(other.data.hp),
                      [`gameState.players.${other.data.id}.shield`]: Math.round(other.data.shield),
                      [`gameState.players.${other.data.id}.alive`]: other.data.alive,
                      [`gameState.players.${me.data.id}.damageDealt`]: Math.round(me.data.damageDealt),
                      [`gameState.players.${me.data.id}.kills`]: me.data.kills,
                    };
                    if (killedNow) p['gameState.killFeed'] = killFeedRef.current.slice(0, 4);
                    syncFields(p);
                  }
                }
              }
            }

            // Gently align trailing camera behind vehicle if user isn't actively swiping look
            if (!lookTouchRef.current.active && !mouseDragRef.current.active && Math.abs(activeVeh.speed) > 4) {
              const diff = Math.atan2(
                Math.sin(activeVeh.yaw - camYawRef.current),
                Math.cos(activeVeh.yaw - camYawRef.current)
              );
              camYawRef.current += diff * Math.min(1, dt * 2.2);
            }

            me.wx = activeVeh.wx;
            me.wz = activeVeh.wz;
            me.wy = activeVeh.wy + 0.35;
            me.yaw = activeVeh.yaw;

            if (nowPerf - lastHudTs > 105) setNearbyVehiclePrompt(null);
            pushLocalPatch(false, false);
            pushVehiclesPatch(false);
          } else {
            // ---------- ON-FOOT MOVEMENT, JUMP, DASH & SHOOTING ----------
            if (me.data.vehicleId) {
              me.data.vehicleId = null;
            }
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

            // Firing with subtle smart magnetism on mobile when enemies are close to crosshair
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

                if (isTouchDevice && controlSettingsRef.current.aimAssist) {
                  const fx = Math.sin(camYawRef.current);
                  const fz = Math.cos(camYawRef.current);
                  let bestDot = 0.92;
                  for (const other of allActors) {
                    if (!other.data.alive || other.data.id === me.data.id) continue;
                    if (isSameTeam(me.data.team, other.data.team, teamFormat)) continue;
                    const dx = other.wx - me.wx;
                    const dz = other.wz - me.wz;
                    const dist = Math.hypot(dx, dz);
                    if (dist > 72 || dist < 1) continue;
                    const dot = (dx * fx + dz * fz) / dist;
                    if (dot > bestDot) {
                      bestDot = dot;
                      shootYaw = Math.atan2(dx, dz);
                      shootPitch = Math.atan2(other.wy + 1.05 - (me.wy + 1.32), dist);
                    }
                  }
                }

                me.data.lastShotAt = nowMs;
                me.data.pitch = shootPitch;
                fireWeapon3D(me, shootYaw, shootPitch, true);
                shakeRef.current = Math.min(0.42, shakeRef.current + (wSpec.id === 'sniper' ? 0.25 : 0.08));
                if (room.playerIds.length > 1) pushLocalPatch(true, false);
                if (ammoRef.current === 0) tryReload();
              }
            }

            // Detect nearby available vehicle to prompt DRIVE button
            if (nowPerf - lastHudTs > 105) {
              let nearVeh: { id: string; label: string } | null = null;
              let bestVD = 5.5;
              for (const v of Object.values(vehiclesRef.current)) {
                if (v.data.hp <= 0) continue;
                if (v.data.driverId && v.data.driverId !== me.data.id) continue;
                const d = Math.hypot(v.wx - me.wx, v.wz - me.wz);
                if (d < bestVD) {
                  bestVD = d;
                  nearVeh = {
                    id: v.data.id,
                    label: bn ? MINI_VEHICLES[v.data.kind].labelBn : MINI_VEHICLES[v.data.kind].labelEn,
                  };
                }
              }
              setNearbyVehiclePrompt(nearVeh);
            }

            // Loot pickup check
            let closestLootName: string | null = null;
            for (const item of lootRef.current) {
              if (item.taken) continue;
              const lx = stateToWorldX(item.x, mapW);
              const lz = stateToWorldZ(item.y, mapH);
              if (Math.hypot(me.wx - lx, me.wz - lz) < W3_PICKUP_RADIUS) {
                const shouldCollect =
                  controlSettingsRef.current.autoPickup || manualPickupQueuedRef.current;
                if (!shouldCollect) {
                  closestLootName =
                    item.kind === 'medkit'
                      ? bn ? 'মেডকিট' : 'Medkit'
                      : item.kind === 'shield'
                      ? bn ? 'শিল্ড' : 'Shield'
                      : item.kind === 'speed'
                      ? bn ? 'বুস্ট' : 'Boost'
                      : bn
                      ? MINI_WEAPONS[item.kind].labelBn
                      : MINI_WEAPONS[item.kind].labelEn;
                  continue;
                }
                manualPickupQueuedRef.current = false;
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
                pushLocalPatch(true, true);
                pushHostWorldPatch(true);
              }
            }
            manualPickupQueuedRef.current = false;
            if (nowPerf - lastHudTs > 105) {
              setNearbyLootLabel(closestLootName);
            }

            pushLocalPatch(false, false);
          }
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
              pushLocalPatch(true, true);
            }
          }
        }

        // 5. Update 3D Bullets & Collisions (Authoritative PvP + Bot hits)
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
            // Check bullets hitting vehicles first (damages vehicle & ejects driver with 30 dmg if HP <= 0)
            for (const sv of Object.values(vehiclesRef.current)) {
              if (sv.data.hp <= 0) continue;
              if (sv.data.driverId === b.ownerId) continue;
              const vdx = b.x - sv.wx;
              const vdz = b.z - sv.wz;
              if (
                vdx * vdx + vdz * vdz < 2.25 * 2.25 &&
                b.y >= sv.wy + 0.15 &&
                b.y <= sv.wy + 2.35
              ) {
                remove = true;
                spawnBurst(b.x, b.y, b.z, '#fb923c', 6);
                const applyVehDmg = b.ownerId === currentUser.userId || isHost;
                if (applyVehDmg) {
                  sv.data.hp = Math.max(0, sv.data.hp - b.damage);
                  sv.data.updatedAt = nowMs;
                  if (b.ownerId === currentUser.userId) {
                    hitMarkerUntilRef.current = nowPerf + 140;
                    playGameSound('hit', soundEnabledRef.current);
                  }
                  if (sv.data.hp <= 0) {
                    spawnBurst(sv.wx, sv.wy + 1.2, sv.wz, '#f97316', 22);
                    const driver = sv.data.driverId ? actors[sv.data.driverId] : null;
                    if (driver && driver.data.alive) {
                      driver.data.vehicleId = null;
                      driver.data.hp = Math.max(0, driver.data.hp - 30);
                      if (driver.data.hp <= 0) {
                        driver.data.alive = false;
                        addKillFeed(`${shooter?.data.name || 'Explosion'} 💥 ${driver.data.name}`);
                      }
                    }
                    sv.data.driverId = null;
                  }
                  pushVehiclesPatch(true);
                }
                break;
              }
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

                const isMyShot = b.ownerId === currentUser.userId;
                const isLocalBotMatch =
                  room.playerIds.length <= 1 && target.data.id === currentUser.userId;
                const isHostBotHit = isHost && (shooter?.data.isBot || target.data.isBot);
                const applyDmg = isMyShot || isLocalBotMatch || isHostBotHit;

                if (applyDmg) {
                  let rem = b.damage;
                  if (target.data.shield > 0) {
                    const absorbed = Math.min(target.data.shield, rem * 0.65);
                    target.data.shield = Math.max(0, target.data.shield - absorbed);
                    rem -= absorbed;
                  }
                  target.data.hp = Math.max(0, target.data.hp - rem);
                  if (shooter) shooter.data.damageDealt += b.damage;
                  if (isMyShot) {
                    hitMarkerUntilRef.current = nowPerf + 160;
                    playGameSound('hit', soundEnabledRef.current);
                  }
                  if (target.data.id === currentUser.userId) {
                    hurtFlashUntilRef.current = nowPerf + 220;
                    shakeRef.current = Math.min(0.6, shakeRef.current + 0.25);
                  }
                  let killedNow = false;
                  if (target.data.hp <= 0 && target.data.alive) {
                    killedNow = true;
                    target.data.alive = false;
                    target.data.vehicleId = null;
                    spawnBurst(target.wx, target.wy + 1.2, target.wz, target.data.color, 18);
                    if (shooter) {
                      shooter.data.kills += 1;
                      addKillFeed(`${shooter.data.name} → ${target.data.name}`);
                      if (shooter.data.id === currentUser.userId) {
                        playGameSound('kill', soundEnabledRef.current);
                      }
                    }
                  }

                  if (room.playerIds.length > 1 && (!target.data.isBot || killedNow)) {
                    const dmgPatch: Record<string, unknown> = {
                      [`gameState.players.${target.data.id}.hp`]: Math.round(target.data.hp),
                      [`gameState.players.${target.data.id}.shield`]: Math.round(target.data.shield),
                      [`gameState.players.${target.data.id}.alive`]: target.data.alive,
                    };
                    if (shooter && shooter.data.id === currentUser.userId) {
                      dmgPatch[`gameState.players.${shooter.data.id}.damageDealt`] = Math.round(
                        shooter.data.damageDealt
                      );
                      dmgPatch[`gameState.players.${shooter.data.id}.kills`] = shooter.data.kills;
                    }
                    if (killedNow) {
                      dmgPatch['gameState.killFeed'] = killFeedRef.current.slice(0, 4);
                    }
                    syncFields(dmgPatch);
                    if (isHost && target.data.isBot) pushHostWorldPatch(true);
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

      // 8. Sync 3D Soldier Rigs, Drivable Vehicle Rigs & Loot Spin Animations
      for (const sv of Object.values(vehiclesRef.current)) {
        sv.rig.root.visible = sv.data.hp > 0;
        if (sv.data.hp <= 0) continue;
        sv.rig.root.position.set(sv.wx, sv.wy, sv.wz);
        sv.rig.root.rotation.y = sv.yaw;
        for (const wp of sv.rig.wheelPivots) {
          wp.rotation.x = sv.wheelSpin;
        }
        for (const fp of sv.rig.frontSteerPivots) {
          fp.rotation.y = sv.steer;
        }
        sv.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
          sv.rig.chassisGroup.rotation.z,
          -sv.steer * Math.min(1, Math.abs(sv.speed) / 25) * 0.14,
          10,
          dt
        );
        const boostingNow =
          Boolean(sv.data.driverId === currentUser.userId) &&
          (turboHeldRef.current || keysRef.current.has('shift')) &&
          sv.speed > 5;
        sv.rig.boostFlame.visible = boostingNow;
        sv.rig.boostFlame.scale.setScalar(boostingNow ? 0.85 + Math.random() * 0.35 : 0.1);
      }

      for (const act of Object.values(actorsRef.current)) {
        const vehInside = act.data.vehicleId ? vehiclesRef.current[act.data.vehicleId] : undefined;
        const hiddenInCar = Boolean(vehInside && vehInside.data.hp > 0 && vehInside.data.kind !== 'buggy');
        act.rig.root.visible = act.data.alive && !hiddenInCar;
        if (!act.data.alive || hiddenInCar) continue;
        act.rig.root.position.set(act.wx, act.wy, act.wz);
        act.rig.root.rotation.y = act.yaw;
        act.rig.leftLeg.rotation.x = vehInside ? -0.9 : Math.sin(act.stridePhase) * 0.52;
        act.rig.rightLeg.rotation.x = vehInside ? -0.9 : -Math.sin(act.stridePhase) * 0.52;
        const firing = nowPerf < act.muzzleUntil;
        act.rig.muzzleFlash.visible = firing;
        act.rig.weaponPivot.position.z = THREE.MathUtils.damp(
          act.rig.weaponPivot.position.z,
          firing ? 0.24 : 0.36,
          24,
          dt
        );
        act.rig.shieldDome.visible = act.data.shield > 0;
        if (act.rigWeapon !== act.data.weapon) {
          act.rigWeapon = act.data.weapon;
          const gunSkin = act.data.gunSkin || room.playerProfiles[act.data.id]?.gunSkin;
          updateSoldierWeaponVisual(act.rig, act.data.weapon, gunSkin);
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

      // 9. Third-Person Over-The-Shoulder & Dynamic Driving Camera
      const me = actorsRef.current[currentUser.userId];
      const focus =
        me && me.data.alive
          ? me
          : Object.values(actorsRef.current).find((a) => a.data.alive);
      const focusVeh = focus?.data.vehicleId ? vehiclesRef.current[focus.data.vehicleId] : undefined;

      if (focus) {
        const isDriving = Boolean(focusVeh && focusVeh.data.hp > 0);
        const isScopedNow = !isDriving && scopedRef.current && focus.data.id === currentUser.userId;
        const targetFov = isDriving
          ? 64 + Math.min(12, Math.abs(focusVeh!.speed) * 0.26)
          : isScopedNow
          ? focus.data.weapon === 'sniper'
            ? 28
            : 42
          : 62;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 10, dt);
        camera.updateProjectionMatrix();

        const indoorCeil = getIndoorCeilingY(focus.wx, focus.wy, focus.wz, layout);
        const targetDist = isDriving
          ? 12.6
          : isScopedNow
          ? 2.2
          : indoorCeil !== null
          ? 4.8
          : 9.2;
        const shoulderOffset = isDriving ? 0 : isScopedNow ? 0.62 : indoorCeil !== null ? 0.78 : 1.15;
        const yaw = camYawRef.current;
        const pitch = camPitchRef.current;

        const lookX = focus.wx - Math.cos(yaw) * shoulderOffset;
        const lookY = focus.wy + (isDriving ? 2.2 : 1.82);
        const lookZ = focus.wz + Math.sin(yaw) * shoulderOffset;

        let desiredX = lookX - Math.sin(yaw) * Math.cos(pitch) * targetDist;
        let desiredY = lookY + Math.sin(pitch) * targetDist + (isDriving ? 1.4 : indoorCeil !== null ? 0.35 : 0.6);
        let desiredZ = lookZ - Math.cos(yaw) * Math.cos(pitch) * targetDist;

        const camGround = groundHeightAt(desiredX, desiredZ, mapId, seed, false) + 1.05;
        if (desiredY < camGround) desiredY = camGround;
        if (indoorCeil !== null && desiredY > indoorCeil - 0.12) {
          desiredY = indoorCeil - 0.12;
        }

        let safeDist = targetDist;
        for (let step = 1; step <= 6; step++) {
          const frac = step / 6;
          const sx = lookX + (desiredX - lookX) * frac;
          const sy = lookY + (desiredY - lookY) * frac;
          const sz = lookZ + (desiredZ - lookZ) * frac;
          if (pointHitsCollider3D(sx, sy, sz, layout.colliders)) {
            safeDist = Math.max(1.6, targetDist * (frac - 0.12));
            break;
          }
        }
        camDistCurrentRef.current = THREE.MathUtils.damp(camDistCurrentRef.current, safeDist, 13, dt);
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
        const myVeh = me?.data.vehicleId ? vehiclesRef.current[me.data.vehicleId] : undefined;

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
          drivingVehicleId: myVeh && myVeh.data.hp > 0 ? myVeh.data.id : null,
          drivingVehicleLabel: myVeh
            ? bn
              ? MINI_VEHICLES[myVeh.data.kind].labelBn
              : MINI_VEHICLES[myVeh.data.kind].labelEn
            : '',
          drivingSpeedKmh: myVeh ? Math.round(Math.abs(myVeh.speed) * 3.1) : 0,
          drivingVehicleHp: myVeh ? Math.max(0, Math.round(myVeh.data.hp)) : 0,
          drivingVehicleMaxHp: myVeh ? myVeh.data.maxHp : 100,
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
      Object.values(vehiclesRef.current).forEach((v) => v.rig.dispose());
      vehiclesRef.current = {};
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

  // ---------- Multi-Touch Joystick, Look & Fire-Drag Aim (CSS 90° Rotation + Sensitivity Aware!) ----------
  const applyTouchCameraSwipe = (sdx: number, sdy: number, mode: 'look' | 'fire') => {
    const cs = controlSettingsRef.current;
    const dx = isCssRotatedRef.current ? sdy : sdx;
    const dy = isCssRotatedRef.current ? -sdx : sdy;
    const flickBoost = 1 + Math.min(0.65, Math.hypot(dx, dy) * 0.018);
    const sensPct = scopedRef.current
      ? cs.scopeSens
      : mode === 'fire'
      ? cs.fireDragSens
      : cs.generalSens;
    const baseRad = scopedRef.current ? 0.0072 : mode === 'fire' ? 0.0108 : 0.0118;
    const step = baseRad * (sensPct / 100) * flickBoost;
    const yDir = cs.invertY ? -1 : 1;
    camYawRef.current -= dx * step;
    camPitchRef.current = Math.max(
      -0.34,
      Math.min(0.78, camPitchRef.current + dy * step * 0.72 * yDir)
    );
  };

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

  const handleJoyEnd = (e?: React.TouchEvent<HTMLDivElement>, force = false) => {
    if (
      !force &&
      e &&
      !Array.from(e.changedTouches).some((ch) => ch.identifier === touchJoyRef.current.id)
    ) {
      return;
    }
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
    applyTouchCameraSwipe(sdx, sdy, 'look');
  };

  const handleLookTouchEnd = (e?: React.TouchEvent<HTMLDivElement>, force = false) => {
    if (
      !force &&
      e &&
      !Array.from(e.changedTouches).some((ch) => ch.identifier === lookTouchRef.current.id)
    ) {
      return;
    }
    lookTouchRef.current.active = false;
  };

  // Right Fire Button: Hold to Shoot + Drag Finger Simultaneously to Aim!
  const handleRightFireStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (t) {
      fireTouchRef.current = { active: true, id: t.identifier, lx: t.clientX, ly: t.clientY };
    }
    rightFireActiveRef.current = true;
    fireHeldRef.current = true;
  };

  const handleRightFireMove = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!fireTouchRef.current.active) return;
    const t = Array.from(e.changedTouches).find((ch) => ch.identifier === fireTouchRef.current.id);
    if (!t) return;
    const sdx = t.clientX - fireTouchRef.current.lx;
    const sdy = t.clientY - fireTouchRef.current.ly;
    fireTouchRef.current.lx = t.clientX;
    fireTouchRef.current.ly = t.clientY;
    applyTouchCameraSwipe(sdx, sdy, 'fire');
  };

  const handleRightFireEnd = (e?: React.TouchEvent<HTMLButtonElement>, force = false) => {
    e?.stopPropagation();
    if (
      !force &&
      e &&
      fireTouchRef.current.active &&
      !Array.from(e.changedTouches).some((ch) => ch.identifier === fireTouchRef.current.id)
    ) {
      return;
    }
    fireTouchRef.current.active = false;
    rightFireActiveRef.current = false;
    fireHeldRef.current = leftFireActiveRef.current;
  };

  const handleLeftFireStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (t) leftFireTouchIdRef.current = t.identifier;
    leftFireActiveRef.current = true;
    fireHeldRef.current = true;
  };

  const handleLeftFireEnd = (e?: React.TouchEvent<HTMLButtonElement>, force = false) => {
    e?.stopPropagation();
    if (
      !force &&
      e &&
      leftFireTouchIdRef.current !== null &&
      !Array.from(e.changedTouches).some((ch) => ch.identifier === leftFireTouchIdRef.current)
    ) {
      return;
    }
    leftFireTouchIdRef.current = null;
    leftFireActiveRef.current = false;
    fireHeldRef.current = rightFireActiveRef.current;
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
          onTouchEnd={(e) => handleLookTouchEnd(e)}
          onTouchCancel={() => handleLookTouchEnd(undefined, true)}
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
        {/* Top-Left: Tap-to-Expand Live Minimap + Kill Feed */}
        <div className="flex flex-col gap-1.5 items-start">
          <button
            type="button"
            onClick={() => setShowBigMap(true)}
            className="pointer-events-auto relative rounded-lg overflow-hidden border border-white/30 bg-[#090e18e6] p-0.5 shadow-lg cursor-pointer hover:border-amber-400 transition group"
            title={bn ? 'বড় ম্যাপ দেখুন (M)' : 'Expand Map (M)'}
          >
            <canvas ref={minimapRef} width={88} height={88} className="w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] rounded" />
            <span className="absolute bottom-1 right-1 bg-black/75 text-[8.5px] font-bold text-amber-300 px-1 rounded flex items-center gap-0.5">
              <MapIcon className="w-2.5 h-2.5" />
              <span>{bn ? 'ম্যাপ' : 'MAP'}</span>
            </span>
          </button>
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

        {/* Top-Right: Sensitivity Settings & Graphics Quality */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="min-h-[34px] px-2.5 rounded-lg bg-[#0b1120e0] border border-white/20 text-[10.5px] font-bold text-white flex items-center gap-1 hover:bg-slate-800 cursor-pointer"
            title={bn ? 'সেনসিটিভিটি ও কন্ট্রোল' : 'Sensitivity & Controls'}
          >
            <Settings className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{bn ? 'সেটিংস' : 'Sens'}</span>
          </button>
          <button
            type="button"
            onClick={toggleQuality}
            className="min-h-[34px] px-2.5 rounded-lg bg-[#0b1120e0] border border-white/20 text-[10px] font-mono font-bold text-white flex items-center gap-1 hover:bg-slate-800 cursor-pointer"
            title={bn ? 'গ্রাফিক্স কোয়ালিটি' : 'Graphics Quality'}
          >
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span>{quality === 'high' ? (bn ? '3D HIGH' : 'HIGH') : bn ? '3D LOW' : 'LOW'}</span>
          </button>
        </div>
      </div>

      {/* Vehicle Speedometer & Integrity Bar when Driving */}
      {!isSpectator && hud.alive && hud.drivingVehicleId ? (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 bg-[#0b1120eb] border border-amber-400/50 rounded-xl px-3.5 py-2 text-white shadow-xl">
          <div className="flex items-center gap-2 pointer-events-none">
            <CarFront className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] font-bold text-amber-300 leading-none">
                {hud.drivingVehicleLabel}
              </div>
              <div className="text-sm font-black font-mono tabular-nums leading-tight mt-0.5">
                {hud.drivingSpeedKmh} <span className="text-[9.5px] font-normal text-slate-400">KM/H</span>
              </div>
            </div>
          </div>
          <div className="w-20 h-2 bg-slate-800 rounded-full overflow-hidden pointer-events-none">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, (hud.drivingVehicleHp / Math.max(1, hud.drivingVehicleMaxHp)) * 100))}%`,
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              vehicleToggleQueuedRef.current = true;
            }}
            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{bn ? 'নামুন [E]' : 'EXIT [E]'}</span>
          </button>
        </div>
      ) : (
        !isSpectator &&
        hud.alive && (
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
        )
      )}

      {/* Nearby Vehicle Enter Prompt */}
      {nearbyVehiclePrompt && !hud.drivingVehicleId && !isSpectator && hud.alive && (
        <button
          type="button"
          onClick={() => {
            vehicleToggleQueuedRef.current = true;
          }}
          className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-xl cursor-pointer"
        >
          <CarFront className="w-4 h-4" />
          <span>{bn ? `চালান: ${nearbyVehiclePrompt.label}` : `DRIVE ${nearbyVehiclePrompt.label} [E]`}</span>
        </button>
      )}

      {/* Manual Loot Pickup Prompt (when Auto Pickup is OFF) */}
      {nearbyLootLabel && !nearbyVehiclePrompt && !hud.drivingVehicleId && !isSpectator && hud.alive && (
        <button
          type="button"
          onClick={() => {
            manualPickupQueuedRef.current = true;
          }}
          className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xl cursor-pointer animate-bounce"
        >
          <Package className="w-4 h-4" />
          <span>{bn ? `নিন: ${nearbyLootLabel}` : `Pick Up: ${nearbyLootLabel}`}</span>
        </button>
      )}

      {/* Left Virtual Movement Joystick + Optional Left Fire Button */}
      {isTouchDevice && !isSpectator && hud.alive && (
        <>
          {controlSettings.leftFireBtn && !hud.drivingVehicleId && (
            <button
              type="button"
              style={{ touchAction: 'none' }}
              onTouchStart={handleLeftFireStart}
              onTouchEnd={(e) => handleLeftFireEnd(e)}
              onTouchCancel={() => handleLeftFireEnd(undefined, true)}
              className="absolute bottom-36 left-5 w-14 h-14 rounded-full bg-rose-600/85 border-2 border-rose-300/90 text-white flex flex-col items-center justify-center shadow-lg z-20 active:scale-95"
              aria-label="Left Fire"
            >
              <Crosshair className="w-5 h-5" />
              <span className="text-[8px] font-bold leading-none mt-0.5">
                {bn ? 'শুট' : 'FIRE'}
              </span>
            </button>
          )}
          <div
            className="absolute bottom-5 left-5 w-28 h-28 rounded-full bg-slate-950/45 border-2 border-white/25 flex items-center justify-center z-20"
            style={{ touchAction: 'none' }}
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={(e) => handleJoyEnd(e)}
            onTouchCancel={() => handleJoyEnd(undefined, true)}
          >
            <div
              className="w-12 h-12 rounded-full bg-white/75 shadow-lg border-2 border-emerald-400/70 pointer-events-none"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>
        </>
      )}

      {/* Right Thumb Action Cluster (Driving Turbo/Exit OR Shooting Controls) */}
      {isTouchDevice && !isSpectator && hud.alive && (
        <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2">
          {hud.drivingVehicleId ? (
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  vehicleToggleQueuedRef.current = true;
                }}
                className="w-14 h-14 rounded-full bg-rose-600/90 border-2 border-rose-300 text-white flex flex-col items-center justify-center shadow-xl active:scale-95"
                aria-label="Exit Vehicle"
              >
                <LogOut className="w-5 h-5" />
                <span className="text-[8px] font-bold mt-0.5">{bn ? 'নামুন' : 'EXIT'}</span>
              </button>
              <button
                type="button"
                style={{ touchAction: 'none' }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  turboHeldRef.current = true;
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  turboHeldRef.current = false;
                }}
                onTouchCancel={() => {
                  turboHeldRef.current = false;
                }}
                className="w-[78px] h-[78px] rounded-full bg-sky-600/90 border-2 border-sky-300 text-white flex flex-col items-center justify-center shadow-xl active:scale-95"
                aria-label="Turbo Boost"
              >
                <Flame className="w-7 h-7" />
                <span className="text-[8.5px] font-bold leading-none mt-0.5">
                  {bn ? 'নাইট্রো' : 'TURBO'}
                </span>
              </button>
            </div>
          ) : (
            <>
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
                  onTouchStart={handleRightFireStart}
                  onTouchMove={handleRightFireMove}
                  onTouchEnd={(e) => handleRightFireEnd(e)}
                  onTouchCancel={() => handleRightFireEnd(undefined, true)}
                  onMouseDown={() => {
                    fireHeldRef.current = true;
                  }}
                  onMouseUp={() => {
                    fireHeldRef.current = false;
                  }}
                  className="w-[78px] h-[78px] rounded-full bg-rose-600/90 border-2 border-rose-300 text-white flex flex-col items-center justify-center shadow-xl active:scale-95"
                  aria-label="Fire and Drag Aim"
                >
                  <Crosshair className="w-7 h-7" />
                  <span className="text-[8.5px] font-bold leading-none mt-0.5">
                    {bn ? 'ফায়ার/ঘুরান' : 'FIRE/AIM'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Subtle Desktop Control Hint */}
      {!isTouchDevice && hud.alive && (
        <div className="absolute bottom-2.5 right-3 z-10 text-[10px] text-white/75 bg-[#0b1120bf] px-2.5 py-1 rounded-lg pointer-events-none">
          WASD · E {bn ? 'গাড়ি' : 'Drive'} · M {bn ? 'বড় ম্যাপ' : 'Map'} · Shift {bn ? 'নাইট্রো/ড্যাশ' : 'Turbo/Dash'} · Space Jump · R Reload · Q Scope
        </div>
      )}

      {/* Tactical Full-Island Map Overlay (Tap Minimap or Press M) */}
      {showBigMap && (
        <div
          className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowBigMap(false)}
        >
          <div
            className="bg-[#0b1220] border border-slate-700 rounded-2xl p-3 max-w-md w-full space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <MapIcon className="w-4 h-4" />
                <span>
                  {bn ? `${mapTheme.nameBn} — ট্যাকটিক্যাল ম্যাপ` : `${mapTheme.nameEn} — Island Map`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowBigMap(false)}
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <canvas
              ref={bigMapCanvasRef}
              width={380}
              height={380}
              className="w-full h-auto rounded-xl border border-slate-800"
            />
            <div className="flex items-center justify-center gap-4 text-[10px] text-slate-300">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" /> {bn ? 'আপনি' : 'You'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-amber-400 inline-block" /> {bn ? 'গাড়ি' : 'Vehicle'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> {bn ? 'সতীর্থ' : 'Ally'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> {bn ? 'শত্রু' : 'Enemy'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Live Mid-Match Sensitivity & Controls Modal */}
      {showSettings && (
        <RoyaleSettingsModal
          language={language}
          settings={controlSettings}
          onChange={handleUpdateControlSettings}
          onClose={() => setShowSettings(false)}
        />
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
