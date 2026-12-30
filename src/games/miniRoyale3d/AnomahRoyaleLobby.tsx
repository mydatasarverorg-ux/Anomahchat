import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bot,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Crosshair,
  Loader2,
  Map as MapIcon,
  Play,
  Settings,
  Shirt,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../types/chat';
import type { GameRoom, GameRoomSettings, GameTeamId } from '../../types/gaming';
import {
  ROYALE_BOT_DIFFICULTIES,
  ROYALE_MAP_LIST,
  ROYALE_ROUTE_LIST,
  ROYALE_TEAM_FORMATS,
  ROYALE_TEAM_META,
  resolveBotDifficulty,
  resolveRoyaleMap,
  resolveRoyaleMode,
  resolveRoyaleRoute,
  resolveTeamFormat,
  type RoyaleBotDifficulty,
  type RoyaleMapId,
  type RoyaleMode,
  type RoyaleRouteId,
  type RoyaleTeamFormat,
} from '../anomahRoyale/maps';
import { MINI_WEAPONS, type MiniWeaponId } from '../miniRoyale/types';
import { playGameSound } from '../soundFx';
import { generateInitialAvatarDataUrl } from '../../utils/avatarUtils';
import { detectSoftwareGl } from './materials3d';
import {
  createContactShadowTexture,
  createSoldierRig,
  updateSoldierWeaponVisual,
  type SoldierRig,
} from './models3d';
import {
  ROYALE_GUN_SKINS,
  ROYALE_OUTFITS,
  loadPlayerLoadout,
  loadRoyaleControlSettings,
  resolveOutfitPreset,
  savePlayerLoadout,
  saveRoyaleControlSettings,
  type RoyaleControlSettings,
  type RoyalePlayerLoadout,
} from './loadoutAndSettings';
import { RoyaleSettingsModal } from './RoyaleSettingsModal';

interface AnomahRoyaleLobbyProps {
  room: GameRoom;
  currentUser: UserProfile;
  language: 'en' | 'bn';
  isHost: boolean;
  soundEnabled: boolean;
  isCssRotated?: boolean;
  busyStart: boolean;
  onStartMatch: () => Promise<void>;
  onToggleReady: () => Promise<void>;
  onSwitchTeam: (uid: string, nextTeam: GameTeamId) => Promise<void>;
  onOpenInvite: () => void;
  onUpdateLoadout?: (uid: string, outfitId: string, gunSkin: string) => Promise<void>;
  onUpdateLobbySettings?: (patch: Partial<GameRoomSettings>) => Promise<void>;
  inviteLabel?: string;
  hideInvite?: boolean;
}

type LobbyDrawer = 'none' | 'wardrobe' | 'map' | 'squad';

export function AnomahRoyaleLobby({
  room,
  currentUser,
  language,
  isHost,
  soundEnabled,
  isCssRotated = false,
  busyStart,
  onStartMatch,
  onToggleReady,
  onSwitchTeam,
  onOpenInvite,
  onUpdateLoadout,
  onUpdateLobbySettings,
  inviteLabel,
  hideInvite = false,
}: AnomahRoyaleLobbyProps) {
  const bn = language === 'bn';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const heroRigRef = useRef<SoldierRig | null>(null);
  const sideRigsRef = useRef<Map<string, SoldierRig>>(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);

  const [drawer, setDrawer] = useState<LobbyDrawer>('none');
  const [showSettings, setShowSettings] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [loadout, setLoadout] = useState<RoyalePlayerLoadout>(() => {
    const saved = loadPlayerLoadout();
    const mySeat = room.playerProfiles[currentUser.userId];
    return {
      outfitId: mySeat?.outfitId || saved.outfitId,
      gunSkin: mySeat?.gunSkin || saved.gunSkin,
      lobbyWeapon: saved.lobbyWeapon,
    };
  });
  const [settings, setSettings] = useState<RoyaleControlSettings>(() =>
    loadRoyaleControlSettings()
  );

  // Sync saved local loadout into Firestore player seat once on entry if missing
  useEffect(() => {
    const mySeat = room.playerProfiles[currentUser.userId];
    if (!mySeat) return;
    if (mySeat.outfitId !== loadout.outfitId || mySeat.gunSkin !== loadout.gunSkin) {
      const saveRemote = onUpdateLoadout
        ? onUpdateLoadout(currentUser.userId, loadout.outfitId, loadout.gunSkin)
        : import('../../services/gamingService').then((m) =>
            m.updateGamePlayerLoadout(room, currentUser.userId, loadout.outfitId, loadout.gunSkin)
          );
      void saveRemote.catch(() => {});
    }
    // Only sync on initial room mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  // Rotation angle for 3D character inspection
  const spinYawRef = useRef(0.32);
  const dragRef = useRef({ active: false, lx: 0, autoSpin: true });
  const isCssRotatedRef = useRef(isCssRotated);
  isCssRotatedRef.current = isCssRotated;

  const mapId = resolveRoyaleMap(room.settings?.mapId);
  const routeId = resolveRoyaleRoute(room.settings?.routeId);
  const royaleMode = resolveRoyaleMode(room.settings?.royaleMode);
  const royaleView = room.settings?.royaleView === '2d' ? '2d' : '3d';
  const teamFormat = resolveTeamFormat(room.settings?.teamFormat);
  const botDifficulty = resolveBotDifficulty(room.settings?.botDifficulty);
  const botCount = typeof room.settings?.botCount === 'number' ? room.settings.botCount : 5;

  const currentMap = ROYALE_MAP_LIST.find((m) => m.id === mapId) || ROYALE_MAP_LIST[0];
  const currentRoute = ROYALE_ROUTE_LIST.find((r) => r.id === routeId) || ROYALE_ROUTE_LIST[0];
  const currentOutfit = resolveOutfitPreset(loadout.outfitId);
  const mySeat = room.playerProfiles[currentUser.userId];
  const isMultiRoom = room.maxPlayers > 1;

  const squadmates = useMemo(
    () =>
      room.playerIds
        .filter((uid) => uid !== currentUser.userId && room.playerProfiles[uid])
        .slice(0, 4)
        .map((uid) => ({ uid, seat: room.playerProfiles[uid] })),
    [room.playerIds, room.playerProfiles, currentUser.userId]
  );

  // Mount Three.js 3D Tactical Lobby Pedestal once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x0b1322);
    scene.fog = new THREE.FogExp2(0x0b1322, 0.028);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRt.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.2, 120);
    camera.position.set(0.2, 2.25, 6.2);
    camera.lookAt(0, 1.1, 0);

    // 3-Point Lobby Hangar Lighting
    const hemi = new THREE.HemisphereLight(0x88c8ff, 0x1e293b, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6c7, 2.5);
    keyLight.position.set(4.5, 7.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-5, 4.5, -6);
    scene.add(rimLight);

    const disposablesGeo: THREE.BufferGeometry[] = [];
    const disposablesMat: THREE.Material[] = [];

    // Floor hangar platform & glowing hexagonal pedestal
    const floorGeo = new THREE.CircleGeometry(36, 36);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111a2b,
      roughness: 0.55,
      metalness: 0.35,
    });
    disposablesGeo.push(floorGeo);
    disposablesMat.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(34, 24, 0x1e3a5f, 0x16243a);
    grid.position.y = 0.01;
    scene.add(grid);

    const pedGeo = new THREE.CylinderGeometry(1.5, 1.8, 0.24, 6);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x1f2d42,
      roughness: 0.35,
      metalness: 0.7,
    });
    const pedRingGeo = new THREE.RingGeometry(1.42, 1.54, 6);
    const pedRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
    });
    disposablesGeo.push(pedGeo, pedRingGeo);
    disposablesMat.push(pedMat, pedRingMat);

    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = 0.12;
    ped.receiveShadow = true;
    scene.add(ped);

    const pedRing = new THREE.Mesh(pedRingGeo, pedRingMat);
    pedRing.rotation.x = -Math.PI / 2;
    pedRing.position.y = 0.25;
    scene.add(pedRing);

    // Distant stylized backdrop crates/pillars for depth
    const pillarGeo = new THREE.BoxGeometry(1.6, 8, 1.6);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x162236,
      roughness: 0.75,
      metalness: 0.35,
    });
    disposablesGeo.push(pillarGeo);
    disposablesMat.push(pillarMat);
    [-9, -5.5, 5.5, 9].forEach((px, idx) => {
      const m = new THREE.Mesh(pillarGeo, pillarMat);
      m.position.set(px, 4, -9 - (idx % 2) * 3);
      scene.add(m);
    });

    const shadowTex = createContactShadowTexture();
    shadowTexRef.current = shadowTex;

    // Hero Soldier Rig centered on pedestal
    const heroRig = createSoldierRig(
      '#10b981',
      loadout.lobbyWeapon,
      true,
      false,
      shadowTex,
      { outfitId: loadout.outfitId, gunSkin: loadout.gunSkin }
    );
    heroRig.root.position.set(0, 0.24, 0);
    heroRig.root.scale.setScalar(1.2);
    scene.add(heroRig.root);
    heroRigRef.current = heroRig;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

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

    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (heroRigRef.current) {
        if (dragRef.current.autoSpin && !dragRef.current.active) {
          spinYawRef.current += dt * 0.28;
        }
        heroRigRef.current.root.rotation.y = spinYawRef.current;
        // Subtle idle combat stance breathing
        heroRigRef.current.bodyPivot.position.y = Math.sin(now * 0.0028) * 0.024;
      }

      sideRigsRef.current.forEach((rig, key) => {
        rig.bodyPivot.position.y = Math.sin(now * 0.0026 + key.length) * 0.02;
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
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
      heroRigRef.current?.dispose();
      heroRigRef.current = null;
      sideRigsRef.current.forEach((r) => r.dispose());
      sideRigsRef.current.clear();
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      envRt.texture.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (canvas.parentElement === mount) mount.removeChild(canvas);
    };
    // Mount 3D Lobby Canvas once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update Hero Soldier Outfit & Weapon live whenever user taps Dress-Up items
  useEffect(() => {
    const rig = heroRigRef.current;
    if (!rig) return;
    rig.applyAppearance({ outfitId: loadout.outfitId, gunSkin: loadout.gunSkin });
    updateSoldierWeaponVisual(rig, loadout.lobbyWeapon, loadout.gunSkin);
  }, [loadout]);

  // Update flanking squadmates 3D models in multiplayer lobbies
  useEffect(() => {
    const scene = sceneRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !shadowTex) return;

    // Rebuild side squadmates cleanly when squad list/outfits change
    sideRigsRef.current.forEach((r) => {
      scene.remove(r.root);
      r.dispose();
    });
    sideRigsRef.current.clear();

    const offsets: Array<[number, number]> = [
      [-1.9, -0.9],
      [1.9, -0.9],
      [-3.3, -1.7],
      [3.3, -1.7],
    ];
    squadmates.forEach((mate, idx) => {
      const [px, pz] = offsets[idx % offsets.length];
      const isAlly =
        teamFormat === 'squad_vs_bots' ||
        (teamFormat === 'team_vs_team' &&
          (mate.seat.team || 'alpha') === (mySeat?.team || 'alpha'));
      const rig = createSoldierRig(
        mate.seat.team === 'bravo' ? '#f43f5e' : '#38bdf8',
        'smg',
        false,
        isAlly,
        shadowTex,
        { outfitId: mate.seat.outfitId, gunSkin: mate.seat.gunSkin }
      );
      rig.root.position.set(px, 0, pz);
      rig.root.rotation.y = px < 0 ? 0.32 : -0.32;
      rig.root.scale.setScalar(1.06);
      scene.add(rig.root);
      sideRigsRef.current.set(mate.uid, rig);
    });
  }, [squadmates, teamFormat, mySeat?.team]);

  const handleSelectLoadout = (patch: Partial<RoyalePlayerLoadout>) => {
    const next = { ...loadout, ...patch };
    setLoadout(next);
    savePlayerLoadout(next);
    playGameSound('click', soundEnabled);
    const saveRemote = onUpdateLoadout
      ? onUpdateLoadout(currentUser.userId, next.outfitId, next.gunSkin)
      : import('../../services/gamingService').then((m) =>
          m.updateGamePlayerLoadout(room, currentUser.userId, next.outfitId, next.gunSkin)
        );
    void saveRemote.catch(() => {});
  };

  const handleUpdateSettings = (next: RoyaleControlSettings) => {
    setSettings(next);
    saveRoyaleControlSettings(next);
  };

  const handleUpdateRoomOptions = async (patch: {
    mapId?: RoyaleMapId;
    routeId?: RoyaleRouteId;
    royaleMode?: RoyaleMode;
    royaleView?: '3d' | '2d';
    teamFormat?: RoyaleTeamFormat;
    botCount?: number;
    botDifficulty?: RoyaleBotDifficulty;
  }) => {
    if (!isHost || savingSettings) return;
    setSavingSettings(true);
    try {
      if (onUpdateLobbySettings) {
        await onUpdateLobbySettings(patch);
      } else {
        const m = await import('../../services/gamingService');
        await m.updateGameRoomLobbySettings(room, patch);
      }
      playGameSound('click', soundEnabled);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopiedCode(true);
    playGameSound('click', soundEnabled);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  // Drag-to-spin 3D Character Pedestal
  const onSpinStart = (clientX: number) => {
    dragRef.current = { active: true, lx: clientX, autoSpin: false };
  };
  const onSpinMove = (clientX: number, clientY: number, prevYRef?: number) => {
    if (!dragRef.current.active) return;
    // Notice: when CSS-rotated 90deg CW, horizontal visual swipe maps to screen clientY!
    const delta = isCssRotatedRef.current
      ? prevYRef !== undefined
        ? clientY - prevYRef
        : 0
      : clientX - dragRef.current.lx;
    dragRef.current.lx = clientX;
    spinYawRef.current += delta * 0.012;
  };
  const spinTouchYRef = useRef(0);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0b1322] text-white">
      {/* 3D Pedestal Canvas */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        onMouseDown={(e) => onSpinStart(e.clientX)}
        onMouseMove={(e) => onSpinMove(e.clientX, e.clientY)}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
        }}
        onTouchStart={(e) => {
          const t = e.changedTouches[0];
          if (!t) return;
          spinTouchYRef.current = t.clientY;
          onSpinStart(t.clientX);
        }}
        onTouchMove={(e) => {
          const t = e.changedTouches[0];
          if (!t || !dragRef.current.active) return;
          const prevY = spinTouchYRef.current;
          spinTouchYRef.current = t.clientY;
          onSpinMove(t.clientX, t.clientY, prevY);
        }}
        onTouchEnd={() => {
          dragRef.current.active = false;
        }}
      />

      {/* Subtle Bottom Vignette Scrim */}
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#050914]/90 to-transparent pointer-events-none z-[2]" />

      {/* Top-Left: Player Badge + Room Code / Squad Bar */}
      <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 bg-[#0b1220e0] border border-white/15 rounded-xl px-2.5 py-1.5">
          <img
            src={
              currentUser.photoURL ||
              generateInitialAvatarDataUrl(currentUser.displayName || 'P', {
                seed: currentUser.userId,
              })
            }
            alt={currentUser.displayName}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover border border-emerald-400/60"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold leading-tight truncate max-w-[110px]">
              {currentUser.displayName || 'Player'}
            </div>
            <div className="text-[9.5px] text-emerald-400 font-semibold leading-tight">
              {bn ? currentOutfit.nameBn : currentOutfit.nameEn}
            </div>
          </div>
        </div>

        {isMultiRoom && (
          <div className="flex items-center gap-1.5 bg-[#0b1220e0] border border-white/15 rounded-xl px-2.5 py-1.5">
            <span className="text-[10px] text-slate-400">#</span>
            <span className="text-xs font-mono font-bold text-emerald-400 tracking-wider">
              {room.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              title={bn ? 'কোড কপি' : 'Copy Code'}
            >
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-300" />
              )}
            </button>
            {!hideInvite && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="h-6 px-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>{inviteLabel || (bn ? 'বন্ধু' : 'Invite')}</span>
              </button>
            )}
          </div>
        )}

        {isMultiRoom && teamFormat === 'team_vs_team' && mySeat && (
          <div className="flex items-center gap-1 bg-[#0b1220e0] border border-white/15 rounded-xl p-1">
            {(['alpha', 'bravo'] as const).map((tKey) => {
              const active = (mySeat.team || 'alpha') === tKey;
              return (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => void onSwitchTeam(currentUser.userId, tKey)}
                  className={`h-6 px-2 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                    active
                      ? tKey === 'alpha'
                        ? 'bg-sky-600 text-white'
                        : 'bg-rose-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {bn ? ROYALE_TEAM_META[tKey].shortBn : ROYALE_TEAM_META[tKey].shortEn}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Top-Right: Sensitivity & Controls Settings Gear */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          className="h-9 px-3 rounded-xl bg-[#0b1220e6] hover:bg-slate-800 border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          <Settings className="w-4 h-4 text-emerald-400" />
          <span>{bn ? 'সেটিংস ও সেনসিভিটি' : 'Sensitivity'}</span>
        </button>
      </div>

      {/* Left Vertical Free-Fire Style Action Rail (Wardrobe / Dress-Up + Squad List) */}
      <div className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setDrawer((d) => (d === 'wardrobe' ? 'none' : 'wardrobe'))}
          className={`w-16 py-2.5 px-1.5 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition ${
            drawer === 'wardrobe'
              ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
              : 'bg-[#0b1220e0] border-white/20 text-white hover:border-amber-400/60'
          }`}
        >
          <Shirt className="w-5 h-5" />
          <span className="text-[10px] font-bold leading-none">
            {bn ? 'ড্রেসআপ' : 'Dress-Up'}
          </span>
        </button>

        {isMultiRoom && (
          <button
            type="button"
            onClick={() => setDrawer((d) => (d === 'squad' ? 'none' : 'squad'))}
            className={`w-16 py-2.5 px-1.5 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition ${
              drawer === 'squad'
                ? 'bg-sky-500 border-sky-300 text-slate-950 font-bold'
                : 'bg-[#0b1220e0] border-white/20 text-white hover:border-sky-400/60'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-bold leading-none">
              {bn ? `দল (${room.playerIds.length})` : `Squad (${room.playerIds.length})`}
            </span>
          </button>
        )}
      </div>

      {/* Center-Bottom Hint */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-[10px] text-slate-300/80 bg-[#0b1220b3] px-3 py-1 rounded-lg">
        {bn ? 'ড্র্যাগ করে ক্যারেক্টার ঘুরিয়ে দেখুন' : 'Swipe character to rotate 360°'}
      </div>

      {/* Bottom-Right Free Fire / PUBG Signature Corner: Map Card + Giant START CTA */}
      <div className="absolute bottom-3 right-3 z-10 flex items-end gap-2.5">
        <button
          type="button"
          onClick={() => setDrawer((d) => (d === 'map' ? 'none' : 'map'))}
          className="h-[58px] min-w-[158px] sm:min-w-[190px] rounded-2xl border border-white/25 overflow-hidden text-left px-3 py-1.5 flex items-center justify-between gap-2 cursor-pointer shadow-xl hover:brightness-110 transition"
          style={{ background: currentMap.previewGradient }}
        >
          <div className="min-w-0">
            <div className="text-[9.5px] font-bold text-white/85 uppercase tracking-wide flex items-center gap-1">
              <MapIcon className="w-3 h-3" />
              <span>
                {royaleMode === 'tactics'
                  ? 'Tactics'
                  : royaleView === '3d'
                  ? 'Anomah 3D'
                  : '2D Lite'}{' '}
                · {botCount === 0 ? (bn ? 'PvP (বট নেই)' : 'PvP Only') : `${botCount} AI`}
              </span>
            </div>
            <div className="text-xs font-extrabold text-white truncate drop-shadow">
              {bn ? currentMap.nameBn : currentMap.nameEn}
            </div>
            <div className="text-[9.5px] text-white/85 truncate">
              {bn ? currentRoute.nameBn : currentRoute.nameEn}
            </div>
          </div>
          <span className="text-[10px] font-bold bg-black/35 px-1.5 py-0.5 rounded text-white shrink-0">
            {isHost ? (bn ? 'বদলান' : 'Map') : bn ? 'দেখুন' : 'Info'}
          </span>
        </button>

        {isHost ? (
          <button
            type="button"
            disabled={busyStart}
            onClick={() => void onStartMatch()}
            className="h-[58px] px-6 sm:px-8 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-60 text-slate-950 font-black text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-2xl border-b-4 border-amber-700 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
          >
            {busyStart ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Play className="w-5 h-5 fill-slate-950" />
            )}
            <span>{bn ? 'খেলা শুরু' : 'START'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busyStart}
            onClick={() => void onToggleReady()}
            className={`h-[58px] px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-2xl cursor-pointer whitespace-nowrap ${
              mySeat?.isReady
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {mySeat?.isReady ? (bn ? 'প্রস্তুত ✓' : 'READY ✓') : bn ? 'প্রস্তুত হোন' : 'READY'}
            </span>
          </button>
        )}
      </div>

      {/* Left Dress-Up / Vault Drawer */}
      {drawer === 'wardrobe' && (
        <div className="absolute left-20 top-14 bottom-16 w-[280px] sm:w-[330px] z-20 rounded-2xl bg-[#0b1220f2] border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Shirt className="w-4 h-4" />
              <span>{bn ? 'ক্যারেক্টার ড্রেসআপ ও গান' : 'Character Dress-Up & Gear'}</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3 overflow-y-auto space-y-3.5">
            {/* Tactical Outfits */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                {bn ? 'পোশাক বান্ডেল (৬টি)' : 'Tactical Outfits (6)'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ROYALE_OUTFITS.map((o) => {
                  const active = loadout.outfitId === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => handleSelectLoadout({ outfitId: o.id })}
                      className={`p-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                        active
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-lg shrink-0 border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${o.suitColor} 55%, ${o.visorColor} 100%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate">
                          {bn ? o.nameBn : o.nameEn}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {bn ? o.tagBn : o.tagEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gun Skin Color */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                {bn ? 'অস্ত্রের স্কিন' : 'Weapon Finish'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ROYALE_GUN_SKINS.map((gs) => {
                  const active = loadout.gunSkin === gs.id;
                  return (
                    <button
                      key={gs.id}
                      type="button"
                      onClick={() => handleSelectLoadout({ gunSkin: gs.id })}
                      className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-slate-800 border-emerald-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: gs.color }}
                      />
                      <span>{bn ? gs.nameBn : gs.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lobby Hold Weapon Preview */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                {bn ? 'হাতে রাখা অস্ত্র' : 'Showcase Weapon'}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['pistol', 'smg', 'shotgun', 'sniper'] as MiniWeaponId[]).map((wId) => (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => handleSelectLoadout({ lobbyWeapon: wId })}
                    className={`py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      loadout.lobbyWeapon === wId
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {bn ? MINI_WEAPONS[wId].labelBn : MINI_WEAPONS[wId].labelEn}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Squad Drawer (for multiplayer rooms) */}
      {drawer === 'squad' && (
        <div className="absolute left-20 top-14 bottom-16 w-[270px] sm:w-[310px] z-20 rounded-2xl bg-[#0b1220f2] border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-sky-300">
              {bn ? `খেলোয়াড় তালিকা (${room.playerIds.length}/${room.maxPlayers})` : 'Squad Lobby'}
            </span>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-3 overflow-y-auto space-y-2">
            {room.playerIds.map((uid) => {
              const p = room.playerProfiles[uid];
              if (!p) return null;
              return (
                <div
                  key={uid}
                  className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{p.displayName}</div>
                    <div className="text-[10px] text-slate-400">
                      {p.isHost
                        ? bn
                          ? 'হোস্ট'
                          : 'Host'
                        : p.isReady
                        ? bn
                          ? 'প্রস্তুত ✓'
                          : 'Ready ✓'
                        : bn
                        ? 'অপেক্ষায়'
                        : 'Waiting'}
                      {teamFormat !== 'ffa' &&
                        ` · ${
                          (p.team || 'alpha') === 'bravo'
                            ? bn
                              ? 'লাল দল'
                              : 'Bravo'
                            : bn
                            ? 'নীল দল'
                            : 'Alpha'
                        }`}
                    </div>
                  </div>
                  {isHost && teamFormat === 'team_vs_team' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onSwitchTeam(uid, (p.team || 'alpha') === 'alpha' ? 'bravo' : 'alpha')
                      }
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold cursor-pointer"
                    >
                      {bn ? 'দল বদল' : 'Swap'}
                    </button>
                  )}
                </div>
              );
            })}
            {!hideInvite && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="w-full py-2 rounded-xl border border-dashed border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-500/10"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{inviteLabel || (bn ? 'বন্ধুকে ইনভাইট দিন' : 'Invite Friends')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Right Map, Drop Route & Mode Drawer */}
      {drawer === 'map' && (
        <div className="absolute right-3 top-14 bottom-[74px] w-[310px] sm:w-[370px] z-20 rounded-2xl bg-[#0b1220f5] border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <MapIcon className="w-4 h-4" />
              <span>{bn ? 'ম্যাপ, মোড ও বট সেটআপ' : 'Map, Mode & Match Setup'}</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawer('none')}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3 overflow-y-auto space-y-3.5">
            {!isHost && (
              <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded-xl px-3 py-2">
                {bn ? 'শুধুমাত্র হোস্ট ম্যাপ ও মোড পরিবর্তন করতে পারবেন।' : 'Only the room host can change map and mode.'}
              </div>
            )}

            {/* Engine View / Mode */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Crosshair className="w-3 h-3 text-emerald-400" />
                <span>{bn ? 'গেম মোড' : 'Game Mode'}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: '3d', label: bn ? 'বিশাল 3D' : '3D World', mode: 'blitz' as RoyaleMode, view: '3d' as const },
                  { id: '2d', label: bn ? 'হালকা 2D' : '2D Lite', mode: 'blitz' as RoyaleMode, view: '2d' as const },
                  { id: 'tactics', label: 'Tactics', mode: 'tactics' as RoyaleMode, view: '2d' as const },
                ].map((opt) => {
                  const active =
                    opt.id === 'tactics'
                      ? royaleMode === 'tactics'
                      : royaleMode === 'blitz' && royaleView === opt.view;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        void handleUpdateRoomOptions({
                          royaleMode: opt.mode,
                          royaleView: opt.view,
                        })
                      }
                      className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-950/80 border-slate-800 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Map Grid */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                {bn ? 'ম্যাপ বাছাই করুন (৭টি)' : 'Select Map (7)'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ROYALE_MAP_LIST.map((m) => {
                  const active = mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => void handleUpdateRoomOptions({ mapId: m.id })}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-70 ${
                        active ? 'border-white ring-2 ring-emerald-400' : 'border-slate-800 opacity-85 hover:opacity-100'
                      }`}
                      style={{ background: m.previewGradient }}
                    >
                      <div className="text-xs font-bold text-white drop-shadow">
                        {bn ? m.nameBn : m.nameEn}
                      </div>
                      <div className="text-[9.5px] text-white/85 truncate">
                        {bn ? m.descBn : m.descEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Drop Route */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Compass className="w-3 h-3 text-emerald-400" />
                <span>{bn ? 'ড্রপ রুট (৫টি)' : 'Drop Route'}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ROYALE_ROUTE_LIST.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => void handleUpdateRoomOptions({ routeId: r.id })}
                    className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold truncate cursor-pointer disabled:opacity-60 ${
                      routeId === r.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400'
                    }`}
                  >
                    {bn ? r.nameBn : r.nameEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Team Format (Multiplayer) */}
            {isMultiRoom && (
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase">
                  {bn ? 'টিম ফরম্যাট' : 'Team Format'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ROYALE_TEAM_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => void handleUpdateRoomOptions({ teamFormat: fmt.id })}
                      className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold truncate cursor-pointer disabled:opacity-60 ${
                        teamFormat === fmt.id
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-950/80 border-slate-800 text-slate-400'
                      }`}
                    >
                      {bn ? fmt.bn : fmt.en}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bot Count & Difficulty */}
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400 flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1">
                    <Bot className="w-3 h-3 text-emerald-400" />
                    <span>{bn ? 'AI বট' : 'AI Bots'}</span>
                  </span>
                  {botCount === 0 && (
                    <span className="text-[9px] font-extrabold text-amber-300">
                      {bn ? 'শুধু মানুষ PvP' : 'PvP'}
                    </span>
                  )}
                </div>
                <div className="flex gap-1">
                  {[0, 2, 4, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!isHost}
                      onClick={() => void handleUpdateRoomOptions({ botCount: n })}
                      className={`flex-1 py-1 rounded text-[10.5px] font-mono font-bold cursor-pointer disabled:opacity-60 ${
                        botCount === n ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      {n === 0 ? (bn ? '০' : '0') : n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400">
                  {bn ? 'বট লেভেল' : 'Difficulty'}
                </div>
                <div className="flex gap-1">
                  {ROYALE_BOT_DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => void handleUpdateRoomOptions({ botDifficulty: d.id })}
                      className={`flex-1 py-1 rounded text-[10px] font-bold cursor-pointer disabled:opacity-60 ${
                        botDifficulty === d.id
                          ? 'bg-slate-700 text-emerald-300'
                          : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      {bn ? d.bn : d.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sensitivity & Controls Settings Modal */}
      {showSettings && (
        <RoyaleSettingsModal
          language={language}
          settings={settings}
          onChange={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
