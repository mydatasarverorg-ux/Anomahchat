import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Heart,
  RotateCw,
  Shield,
  Skull,
  Trophy,
  Users,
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
  MINI_WEAPONS,
  MR_MAP_H,
  MR_MAP_W,
  MR_MATCH_ZONE_MIN_R,
  MR_PICKUP_RADIUS,
  MR_PLAYER_RADIUS,
  generateMiniRoyaleMap,
  pointHitsObstacle,
  resolveCircleObstacles,
  type MiniFighter,
  type MiniKillEvent,
  type MiniLootItem,
  type MiniRoyaleState,
  type MiniWeaponId,
} from './types';

interface Bullet {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  lifeMs: number;
  color: string;
  radius: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

function isValidState(raw: Record<string, unknown> | undefined): raw is Record<string, unknown> & MiniRoyaleState {
  return Boolean(
    raw &&
      typeof raw.seed === 'number' &&
      raw.players &&
      typeof raw.players === 'object' &&
      raw.zone &&
      Array.isArray(raw.loot)
  );
}

const LOOT_COLORS: Record<MiniLootItem['kind'], string> = {
  medkit: '#22c55e',
  shield: '#38bdf8',
  speed: '#facc15',
  smg: '#38bdf8',
  shotgun: '#f59e0b',
  sniper: '#a855f7',
};

const LOOT_LABELS: Record<MiniLootItem['kind'], string> = {
  medkit: '+',
  shield: 'S',
  speed: '⚡',
  smg: 'SMG',
  shotgun: 'SG',
  sniper: 'SR',
};

export function MiniRoyaleGame({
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialState = isValidState(room.gameState) ? room.gameState : null;
  const seed = initialState?.seed ?? 123456;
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
  const mapData = useMemo(() => generateMiniRoyaleMap(seed, mapId), [seed, mapId]);

  // Mutable live simulation refs for silky 60FPS loop
  const playersRef = useRef<Record<string, MiniFighter>>({});
  const lootRef = useRef<MiniLootItem[]>([]);
  const zoneRef = useRef(
    initialState?.zone ?? {
      cx: MR_MAP_W / 2,
      cy: MR_MAP_H / 2,
      radius: 540,
      targetRadius: 340,
      phase: 1,
      nextShrinkAt: Date.now() + 12000,
    }
  );
  const killFeedRef = useRef<MiniKillEvent[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatTextsRef = useRef<FloatingText[]>([]);
  const bulletSeqRef = useRef(1);
  const shakeRef = useRef(0);
  const muzzleFlashRef = useRef<Record<string, number>>({});

  // Input refs
  const keysRef = useRef<Set<string>>(new Set());
  const mouseWorldRef = useRef({ x: MR_MAP_W / 2, y: MR_MAP_H / 2, active: false });
  const fireHeldRef = useRef(false);
  const touchJoyRef = useRef({ active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 });
  const ammoRef = useRef(MINI_WEAPONS.pistol.magSize);
  const reloadUntilRef = useRef(0);
  const lastLocalShotRef = useRef(0);
  const dashCooldownUntilRef = useRef(0);
  const dashUntilRef = useRef(0);
  const botThinkRef = useRef<Record<string, { targetAngle: number; nextChange: number; nextShot: number }>>({});
  const finishedSentRef = useRef(false);
  const lastSelfSyncRef = useRef(0);
  const lastHostSyncRef = useRef(0);
  const stateVersionRef = useRef(room.stateVersion || 1);
  const pausedRef = useRef(room.status === 'paused');
  const soundEnabledRef = useRef(soundEnabled);
  const isCssRotatedRef = useRef(isCssRotated);

  pausedRef.current = room.status === 'paused';
  soundEnabledRef.current = soundEnabled;
  isCssRotatedRef.current = isCssRotated;
  stateVersionRef.current = Math.max(stateVersionRef.current, room.stateVersion || 1);

  // Synced lightweight HUD state (updated ~8Hz max, never every frame)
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
    killFeed: [] as MiniKillEvent[],
    winnerId: '' as string,
    winnerName: '' as string,
    winnerTeam: '' as RoyaleTeamId | '',
    placement: 1,
    damageDealt: 0,
  }));

  const [joyKnob, setJoyKnob] = useState({ active: false, x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768)
    );
  }, []);

  // Hydrate initial state and pull remote updates from Firestore carefully
  useEffect(() => {
    if (!isValidState(room.gameState)) return;
    const gs = room.gameState;

    if (Object.keys(playersRef.current).length === 0) {
      playersRef.current = JSON.parse(JSON.stringify(gs.players));
      lootRef.current = JSON.parse(JSON.stringify(gs.loot));
      zoneRef.current = { ...gs.zone };
      killFeedRef.current = Array.isArray(gs.killFeed) ? [...gs.killFeed] : [];
      return;
    }

    // Remote player merge (never overwrite our own live local position/HP unless dead)
    for (const [id, remote] of Object.entries(gs.players)) {
      const local = playersRef.current[id];
      if (!local) {
        playersRef.current[id] = { ...remote };
        continue;
      }
      if (id === currentUser.userId && !isSpectator) {
        if (!remote.alive && local.alive) {
          local.alive = false;
          local.hp = 0;
        }
        continue;
      }
      if (isHost && remote.isBot) continue;
      if (remote.updatedAt >= local.updatedAt - 50) {
        // Detect if remote player just fired
        if ((remote.lastShotAt || 0) > (local.lastShotAt || 0)) {
          spawnBulletVisual(remote, false);
        }
        playersRef.current[id] = { ...remote };
      }
    }

    if (!isHost) {
      zoneRef.current = { ...gs.zone };
      lootRef.current = JSON.parse(JSON.stringify(gs.loot));
      killFeedRef.current = Array.isArray(gs.killFeed) ? [...gs.killFeed] : [];
    }
  }, [room.gameState, currentUser.userId, isHost, isSpectator]);

  const spawnParticles = (x: number, y: number, color: string, count = 8, speed = 130) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        size: 2.5 + Math.random() * 3.5,
      });
    }
  };

  const addFloatText = (x: number, y: number, text: string, color: string) => {
    floatTextsRef.current.push({ x, y, text, color, life: 0.85 });
  };

  const addKillFeed = (text: string) => {
    killFeedRef.current = [{ id: `k_${Date.now()}_${Math.random()}`, text, ts: Date.now() }, ...killFeedRef.current].slice(0, 4);
  };

  const spawnBulletVisual = (shooter: MiniFighter, playSound: boolean) => {
    const spec = MINI_WEAPONS[shooter.weapon] || MINI_WEAPONS.pistol;
    const muzzleX = shooter.x + Math.cos(shooter.angle) * (MR_PLAYER_RADIUS + 10);
    const muzzleY = shooter.y + Math.sin(shooter.angle) * (MR_PLAYER_RADIUS + 10);
    muzzleFlashRef.current[shooter.id] = Date.now() + 70;

    for (let i = 0; i < spec.pellets; i++) {
      const offset = (Math.random() - 0.5) * spec.spreadRad;
      const a = shooter.angle + offset;
      bulletsRef.current.push({
        id: bulletSeqRef.current++,
        ownerId: shooter.id,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * spec.bulletSpeed,
        vy: Math.sin(a) * spec.bulletSpeed,
        damage: spec.damage,
        lifeMs: spec.bulletLifeMs,
        color: spec.color,
        radius: spec.id === 'sniper' ? 4 : 3,
      });
    }

    if (playSound) {
      if (spec.id === 'shotgun') playGameSound('shotgun', soundEnabledRef.current);
      else if (spec.id === 'sniper') playGameSound('sniper', soundEnabledRef.current);
      else playGameSound('shoot', soundEnabledRef.current);
    }
  };

  const tryReload = () => {
    const me = playersRef.current[currentUser.userId];
    if (!me || !me.alive) return;
    const spec = MINI_WEAPONS[me.weapon];
    if (ammoRef.current >= spec.magSize || reloadUntilRef.current > Date.now()) return;
    reloadUntilRef.current = Date.now() + spec.reloadMs;
    playGameSound('click', soundEnabledRef.current);
  };

  const triggerDash = () => {
    const now = Date.now();
    const me = playersRef.current[currentUser.userId];
    if (!me || !me.alive || now < dashCooldownUntilRef.current || pausedRef.current) return;
    dashUntilRef.current = now + 180;
    dashCooldownUntilRef.current = now + 2600;
    playGameSound('dash', soundEnabledRef.current);
    spawnParticles(me.x, me.y, me.color, 10, 110);
  };

  const pushLocalPatch = (force = false) => {
    if (isSpectator || finishedSentRef.current) return;
    const now = Date.now();
    if (!force && now - lastSelfSyncRef.current < 340) return;
    const me = playersRef.current[currentUser.userId];
    if (!me) return;
    // Skip network traffic completely in solo-only room with no other human players
    if (room.playerIds.length <= 1) return;

    lastSelfSyncRef.current = now;
    me.updatedAt = now;
    const fields = { [`gameState.players.${currentUser.userId}`]: { ...me } };
    if (onPatchStateFields) {
      onPatchStateFields(fields).catch(() => {});
    } else {
      void import('../../services/gamingService')
        .then((m) => m.patchGameEngineFields(room.id, stateVersionRef.current, fields))
        .catch(() => {});
    }
  };

  const pushHostWorldPatch = (force = false) => {
    if (!isHost || finishedSentRef.current) return;
    if (room.playerIds.length <= 1) return;
    const now = Date.now();
    if (!force && now - lastHostSyncRef.current < 620) return;
    lastHostSyncRef.current = now;

    const dotFields: Record<string, unknown> = {
      'gameState.zone': { ...zoneRef.current },
      'gameState.loot': lootRef.current.map((l) => ({ ...l })),
      'gameState.killFeed': killFeedRef.current.slice(0, 4),
      'gameState.updatedAtMs': now,
    };
    for (const [id, f] of Object.entries(playersRef.current)) {
      if (f.isBot) {
        dotFields[`gameState.players.${id}`] = { ...f };
      }
    }
    if (onPatchStateFields) {
      onPatchStateFields(dotFields).catch(() => {});
    } else {
      void import('../../services/gamingService')
        .then((m) => m.patchGameEngineFields(room.id, stateVersionRef.current, dotFields))
        .catch(() => {});
    }
  };

  const finishWithWinner = (
    winner: MiniFighter | null,
    winningTeam?: RoyaleTeamId
  ) => {
    if (finishedSentRef.current) return;
    finishedSentRef.current = true;
    const finalScores: Record<string, number> = {};
    for (const uid of room.playerIds) {
      const f = playersRef.current[uid];
      const teamWinBonus = winningTeam && f?.team === winningTeam ? 150 : 0;
      finalScores[uid] = f
        ? f.kills * 100 + Math.round(f.damageDealt) + (winningTeam ? teamWinBonus : f.alive ? 150 : 0)
        : 0;
    }
    const me = playersRef.current[currentUser.userId];
    const didIWin = winningTeam ? me?.team === winningTeam : winner?.id === currentUser.userId;
    if (didIWin) {
      playGameSound('victory', soundEnabledRef.current);
    } else {
      playGameSound('defeat', soundEnabledRef.current);
    }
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
      const humanTeamWinner = winningTeam
        ? Object.values(playersRef.current).find((f) => !f.isBot && f.team === winningTeam)
        : undefined;
      void onFinishMatch({
        winnerUid: winningTeam
          ? humanTeamWinner?.id
          : winner && !winner.isBot
          ? winner.id
          : undefined,
        winnerName: winnerLabel,
        finalScores,
      });
    }
  };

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
      if (k === ' ') fireHeldRef.current = true;
      if (k === 'r') tryReload();
      if (k === 'shift') triggerDash();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === ' ') fireHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60FPS Game Loop + Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let lastHudTs = 0;

    const resize = () => {
      const el = containerRef.current;
      if (!el) return;
      // Use clientWidth/clientHeight so CSS rotate(90deg) does not swap canvas dimensions.
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(320, Math.floor(w * dpr));
      canvas.height = Math.max(220, Math.floor(h * dpr));
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    const stepSimulation = (dt: number, now: number) => {
      if (pausedRef.current || finishedSentRef.current) return;

      // 1. Update Safe Zone (Host authoritative, or local solo)
      const zone = zoneRef.current;
      if (isHost || room.playerIds.length <= 1) {
        if (now >= zone.nextShrinkAt && zone.radius > zone.targetRadius) {
          zone.radius = Math.max(zone.targetRadius, zone.radius - 24 * dt);
          if (zone.radius <= zone.targetRadius + 1 && zone.targetRadius > MR_MATCH_ZONE_MIN_R) {
            zone.phase += 1;
            zone.targetRadius = Math.max(MR_MATCH_ZONE_MIN_R, zone.targetRadius - 95);
            zone.nextShrinkAt = now + 9000;
            playGameSound('zone', soundEnabledRef.current);
          }
        }
      }

      // 2. Local Player Movement & Shooting
      const me = playersRef.current[currentUser.userId];
      let movedOrActed = false;
      if (me && me.alive && !isSpectator) {
        let vx = 0;
        let vy = 0;
        if (keysRef.current.has('w') || keysRef.current.has('arrowup')) vy -= 1;
        if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) vy += 1;
        if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) vx -= 1;
        if (keysRef.current.has('d') || keysRef.current.has('arrowright')) vx += 1;

        if (touchJoyRef.current.active) {
          vx = touchJoyRef.current.dx;
          vy = touchJoyRef.current.dy;
        }

        const len = Math.hypot(vx, vy);
        const speedBoost = (me.speedBoostUntil || 0) > now ? 1.32 : 1;
        const dashMult = dashUntilRef.current > now ? 2.45 : 1;
        const moveSpeed = 195 * speedBoost * dashMult;

        if (len > 0.05) {
          const nx = vx / Math.max(1, len);
          const ny = vy / Math.max(1, len);
          const next = resolveCircleObstacles(
            me.x + nx * moveSpeed * dt,
            me.y + ny * moveSpeed * dt,
            MR_PLAYER_RADIUS,
            mapData.obstacles
          );
          me.x = next.x;
          me.y = next.y;
          movedOrActed = true;

          // On touch joystick without explicit mouse aim, face movement direction
          if (touchJoyRef.current.active && !mouseWorldRef.current.active) {
            me.angle = Math.atan2(ny, nx);
          }
        }

        if (mouseWorldRef.current.active) {
          me.angle = Math.atan2(mouseWorldRef.current.y - me.y, mouseWorldRef.current.x - me.x);
        }

        // Reload completion
        const spec = MINI_WEAPONS[me.weapon];
        if (reloadUntilRef.current > 0 && now >= reloadUntilRef.current) {
          reloadUntilRef.current = 0;
          ammoRef.current = spec.magSize;
        }

        // Auto-aim slight assist on touch devices when firing
        if (fireHeldRef.current && reloadUntilRef.current <= 0) {
          if (ammoRef.current <= 0) {
            reloadUntilRef.current = now + spec.reloadMs;
          } else if (now - lastLocalShotRef.current >= spec.fireRateMs) {
            if (isTouchDevice && !mouseWorldRef.current.active) {
              let best: MiniFighter | null = null;
              let bestDist = spec.range * 1.15;
              for (const other of Object.values(playersRef.current)) {
                if (other.id === me.id || !other.alive) continue;
                if (isSameTeam(me.team, other.team, teamFormat)) continue;
                const d = Math.hypot(other.x - me.x, other.y - me.y);
                if (d < bestDist) {
                  bestDist = d;
                  best = other;
                }
              }
              if (best) {
                me.angle = Math.atan2(best.y - me.y, best.x - me.x);
              }
            }
            lastLocalShotRef.current = now;
            ammoRef.current -= 1;
            me.lastShotAt = now;
            spawnBulletVisual(me, true);
            shakeRef.current = Math.min(8, shakeRef.current + (me.weapon === 'shotgun' || me.weapon === 'sniper' ? 5 : 2));
            movedOrActed = true;
            if (ammoRef.current <= 0) {
              reloadUntilRef.current = now + spec.reloadMs;
            }
          }
        }

        // Loot pickup
        for (const item of lootRef.current) {
          if (item.taken) continue;
          if (Math.hypot(item.x - me.x, item.y - me.y) <= MR_PICKUP_RADIUS + MR_PLAYER_RADIUS) {
            item.taken = true;
            playGameSound(item.kind === 'shield' ? 'shield' : 'loot', soundEnabledRef.current);
            if (item.kind === 'medkit') {
              me.hp = Math.min(me.maxHp, me.hp + 38);
              addFloatText(me.x, me.y - 22, '+38 HP', '#4ade80');
            } else if (item.kind === 'shield') {
              me.shield = Math.min(me.maxShield, me.shield + 30);
              addFloatText(me.x, me.y - 22, '+30 SHD', '#38bdf8');
            } else if (item.kind === 'speed') {
              me.speedBoostUntil = now + 7000;
              addFloatText(me.x, me.y - 22, 'SPEED!', '#facc15');
            } else {
              me.weapon = item.kind;
              ammoRef.current = MINI_WEAPONS[item.kind].magSize;
              reloadUntilRef.current = 0;
              addFloatText(me.x, me.y - 22, MINI_WEAPONS[item.kind].labelEn.toUpperCase(), MINI_WEAPONS[item.kind].color);
            }
            spawnParticles(item.x, item.y, LOOT_COLORS[item.kind], 10, 95);
            movedOrActed = true;
            pushHostWorldPatch(true);
          }
        }
      }

      if (movedOrActed) {
        pushLocalPatch(false);
      }

      // 3. Smart AI Bots (Host runs bots cleanly)
      if (isHost || room.playerIds.length <= 1) {
        for (const bot of Object.values(playersRef.current)) {
          if (!bot.isBot || !bot.alive) continue;
          let ai = botThinkRef.current[bot.id];
          if (!ai) {
            ai = { targetAngle: Math.random() * Math.PI * 2, nextChange: now + 900, nextShot: now + 700 };
            botThinkRef.current[bot.id] = ai;
          }

          // Nearest living enemy
          let nearestEnemy: MiniFighter | null = null;
          let nearestDist = Infinity;
          for (const other of Object.values(playersRef.current)) {
            if (other.id === bot.id || !other.alive) continue;
            if (isSameTeam(bot.team, other.team, teamFormat)) continue;
            const d = Math.hypot(other.x - bot.x, other.y - bot.y);
            if (d < nearestDist) {
              nearestDist = d;
              nearestEnemy = other;
            }
          }

          const distToCenter = Math.hypot(bot.x - zone.cx, bot.y - zone.cy);
          const outsideSafe = distToCenter > zone.radius - 38;
          let moveAngle = ai.targetAngle;

          if (outsideSafe) {
            moveAngle = Math.atan2(zone.cy - bot.y, zone.cx - bot.x);
          } else if (now >= ai.nextChange) {
            if (nearestEnemy && nearestDist < 280) {
              // Strafe tangentially around enemy
              const toEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
              moveAngle = toEnemy + (Math.random() > 0.5 ? 1.15 : -1.15);
            } else {
              moveAngle = Math.atan2(zone.cy - bot.y, zone.cx - bot.x) + (Math.random() - 0.5) * 1.4;
            }
            ai.targetAngle = moveAngle;
            ai.nextChange = now + 700 + Math.random() * 800;
          }

          const botSpeed = 132 * botSpec.speedMult;
          const nextPos = resolveCircleObstacles(
            bot.x + Math.cos(moveAngle) * botSpeed * dt,
            bot.y + Math.sin(moveAngle) * botSpeed * dt,
            MR_PLAYER_RADIUS,
            mapData.obstacles
          );
          bot.x = nextPos.x;
          bot.y = nextPos.y;
          bot.updatedAt = now;

          // Bot loot pickup
          for (const item of lootRef.current) {
            if (item.taken) continue;
            if (Math.hypot(item.x - bot.x, item.y - bot.y) < MR_PICKUP_RADIUS + MR_PLAYER_RADIUS) {
              item.taken = true;
              if (item.kind === 'medkit') bot.hp = Math.min(bot.maxHp, bot.hp + 35);
              else if (item.kind === 'shield') bot.shield = Math.min(bot.maxShield, bot.shield + 25);
              else if (item.kind !== 'speed') bot.weapon = item.kind;
            }
          }

          // Bot aim & shoot (scaled by difficulty)
          if (nearestEnemy) {
            const rawAim = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
            const aim = rawAim + (Math.random() - 0.5) * botSpec.aimSpreadRad;
            bot.angle = aim;
            const spec = MINI_WEAPONS[bot.weapon];
            if (nearestDist <= spec.range * 1.05 && now >= ai.nextShot) {
              ai.nextShot =
                now +
                Math.max(360, spec.fireRateMs * 2.0 * botSpec.fireDelayMult) +
                Math.random() * 260;
              bot.lastShotAt = now;
              spawnBulletVisual(bot, false);
            }
          }
        }
      }

      // 4. Storm Damage
      const allFighters = Object.values(playersRef.current);
      for (const f of allFighters) {
        if (!f.alive) continue;
        const dist = Math.hypot(f.x - zone.cx, f.y - zone.cy);
        if (dist > zone.radius) {
          const dps = 5.5 + zone.phase * 1.5;
          const canApply = f.id === currentUser.userId || ((isHost || room.playerIds.length <= 1) && f.isBot);
          if (canApply) {
            f.hp -= dps * dt;
            if (f.hp <= 0) {
              f.hp = 0;
              f.alive = false;
              spawnParticles(f.x, f.y, '#ef4444', 18, 170);
              addKillFeed(bn ? `${f.name} স্টর্মে বাদ পড়েছে` : `${f.name} eliminated by storm`);
              if (f.id === currentUser.userId) {
                playGameSound('defeat', soundEnabledRef.current);
                pushLocalPatch(true);
              }
            }
          }
        }
      }

      // 5. Update Bullets & Hit Detection
      const nextBullets: Bullet[] = [];
      for (const b of bulletsRef.current) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.lifeMs -= dt * 1000;

        if (b.lifeMs <= 0 || b.x < 8 || b.x > MR_MAP_W - 8 || b.y < 8 || b.y > MR_MAP_H - 8) {
          continue;
        }
        if (pointHitsObstacle(b.x, b.y, mapData.obstacles)) {
          spawnParticles(b.x, b.y, '#cbd5e1', 4, 80);
          continue;
        }

        let hitSomething = false;
        for (const target of allFighters) {
          if (!target.alive || target.id === b.ownerId) continue;
          const shooterObj = playersRef.current[b.ownerId];
          if (shooterObj && isSameTeam(shooterObj.team, target.team, teamFormat)) continue;
          if (Math.hypot(target.x - b.x, target.y - b.y) <= MR_PLAYER_RADIUS + b.radius) {
            hitSomething = true;
            spawnParticles(b.x, b.y, b.color, 6, 110);

            const canResolveDamage =
              b.ownerId === currentUser.userId ||
              ((isHost || room.playerIds.length <= 1) && playersRef.current[b.ownerId]?.isBot);

            if (canResolveDamage || target.id === currentUser.userId) {
              let rem = b.damage;
              if (target.shield > 0) {
                const absorbed = Math.min(target.shield, rem);
                target.shield -= absorbed;
                rem -= absorbed;
              }
              target.hp = Math.max(0, target.hp - rem);
              target.updatedAt = now;

              const attacker = playersRef.current[b.ownerId];
              if (attacker) {
                attacker.damageDealt += b.damage;
              }

              addFloatText(target.x, target.y - 18, `-${b.damage}`, target.id === currentUser.userId ? '#fb7185' : '#fef08a');
              if (b.ownerId === currentUser.userId || target.id === currentUser.userId) {
                playGameSound('hit', soundEnabledRef.current);
              }
              if (target.id === currentUser.userId) {
                shakeRef.current = Math.min(10, shakeRef.current + 4);
              }

              if (target.hp <= 0 && target.alive) {
                target.alive = false;
                spawnParticles(target.x, target.y, target.color, 22, 200);
                if (attacker) {
                  attacker.kills += 1;
                  addKillFeed(`${attacker.name} → ${target.name}`);
                  if (attacker.id === currentUser.userId) {
                    playGameSound('kill', soundEnabledRef.current);
                  }
                } else {
                  addKillFeed(`${target.name} eliminated`);
                }
                pushHostWorldPatch(true);
                pushLocalPatch(true);
              }
            }
            break;
          }
        }
        if (!hitSomething) nextBullets.push(b);
      }
      bulletsRef.current = nextBullets;

      // 6. Particles & Floating Texts
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.life -= dt;
        return p.life > 0;
      });
      floatTextsRef.current = floatTextsRef.current.filter((ft) => {
        ft.y -= 28 * dt;
        ft.life -= dt;
        return ft.life > 0;
      });
      shakeRef.current = Math.max(0, shakeRef.current - dt * 28);

      // 7. Victory check (Team survival in Team/Squad modes, last standing in FFA)
      const aliveFighters = allFighters.filter((f) => f.alive);
      if (allFighters.length >= 2 && !finishedSentRef.current) {
        if (isTeamMode) {
          const aliveTeams = new Set(
            aliveFighters.map((f) => f.team).filter((t): t is RoyaleTeamId => Boolean(t))
          );
          if (aliveTeams.size <= 1) {
            const winTeam = Array.from(aliveTeams)[0];
            finishWithWinner(aliveFighters[0] || null, winTeam);
          }
        } else if (aliveFighters.length <= 1) {
          finishWithWinner(aliveFighters[0] || null);
        }
      }

      // 8. Periodic host sync
      pushHostWorldPatch(false);
    };

    const drawFrame = (now: number) => {
      const cw = canvas.width;
      const ch = canvas.height;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vw = cw / dpr;
      const vh = ch / dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Map background ocean
      ctx.fillStyle = mapTheme.oceanBg;
      ctx.fillRect(0, 0, vw, vh);

      // Camera centers on local player (or first alive player if spectating/eliminated)
      const me = playersRef.current[currentUser.userId];
      const focus =
        me && me.alive
          ? me
          : Object.values(playersRef.current).find((f) => f.alive) || {
              x: MR_MAP_W / 2,
              y: MR_MAP_H / 2,
            };

      const shakeX = shakeRef.current > 0 ? (Math.random() - 0.5) * shakeRef.current : 0;
      const shakeY = shakeRef.current > 0 ? (Math.random() - 0.5) * shakeRef.current : 0;

      const camX = Math.max(0, Math.min(MR_MAP_W - vw, focus.x - vw / 2));
      const camY = Math.max(0, Math.min(MR_MAP_H - vh, focus.y - vh / 2));
      const offsetX = vw >= MR_MAP_W ? (vw - MR_MAP_W) / 2 : -camX;
      const offsetY = vh >= MR_MAP_H ? (vh - MR_MAP_H) / 2 : -camY;

      ctx.save();
      ctx.translate(offsetX + shakeX, offsetY + shakeY);

      // Map turf
      ctx.fillStyle = mapTheme.groundBg;
      ctx.fillRect(0, 0, MR_MAP_W, MR_MAP_H);

      // Subtle tactical grid
      ctx.strokeStyle = mapTheme.gridLine;
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= MR_MAP_W; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, MR_MAP_H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= MR_MAP_H; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(MR_MAP_W, gy);
        ctx.stroke();
      }

      // Flight / Drop Route dashed guide + anchor marker
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(routeDef.line[0] * MR_MAP_W, routeDef.line[1] * MR_MAP_H);
      ctx.lineTo(routeDef.line[2] * MR_MAP_W, routeDef.line[3] * MR_MAP_H);
      ctx.stroke();
      ctx.setLineDash([]);
      if (routeId !== 'random') {
        const ax = routeDef.anchor[0] * MR_MAP_W;
        const ay = routeDef.anchor[1] * MR_MAP_H;
        ctx.strokeStyle = `${mapTheme.accent}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 36, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Subtle POI labels on terrain
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      for (const poi of mapTheme.landmarks) {
        ctx.fillText(
          (bn ? poi.bn : poi.en).toUpperCase(),
          poi.nx * MR_MAP_W,
          poi.ny * MR_MAP_H
        );
      }
      ctx.restore();

      // Island border shoreline
      ctx.strokeStyle = mapTheme.borderColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, MR_MAP_W - 8, MR_MAP_H - 8);

      // Loot items
      for (const item of lootRef.current) {
        if (item.taken) continue;
        const pulse = 1 + Math.sin(now / 260) * 0.12;
        const col = LOOT_COLORS[item.kind];
        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.fillStyle = `${col}26`;
        ctx.beginPath();
        ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = 'bold 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(LOOT_LABELS[item.kind], 0, 0.5);
        ctx.restore();
      }

      // Obstacles (rocks & crates)
      for (const o of mapData.obstacles) {
        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.roundRect(o.x + 4, o.y + 6, o.w, o.h, 8);
        ctx.fill();

        if (o.kind === 'crate') {
          ctx.fillStyle = mapTheme.crateFill;
          ctx.strokeStyle = mapTheme.crateStroke;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 6);
          ctx.fill();
          ctx.stroke();
          // Crate cross strap
          ctx.strokeStyle = mapTheme.crateDetail;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(o.x + 6, o.y + 6);
          ctx.lineTo(o.x + o.w - 6, o.y + o.h - 6);
          ctx.stroke();
        } else {
          ctx.fillStyle = mapTheme.rockFill;
          ctx.strokeStyle = mapTheme.rockStroke;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = mapTheme.rockInner;
          ctx.beginPath();
          ctx.roundRect(o.x + 6, o.y + 6, o.w - 14, o.h - 14, 8);
          ctx.fill();
        }
      }

      // Bullets
      for (const b of bulletsRef.current) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.radius * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fighters
      for (const f of Object.values(playersRef.current)) {
        if (!f.alive) continue;
        ctx.save();
        ctx.translate(f.x, f.y);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(0, 6, MR_PLAYER_RADIUS, MR_PLAYER_RADIUS * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();

        // Weapon barrel
        ctx.save();
        ctx.rotate(f.angle);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(4, -4, 21, 8);
        ctx.fillStyle = MINI_WEAPONS[f.weapon]?.color || '#cbd5e1';
        ctx.fillRect(10, -2.5, 13, 5);
        if ((muzzleFlashRef.current[f.id] || 0) > now) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(28, 0, 6 + Math.random() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Fighter body
        ctx.fillStyle = f.color;
        ctx.strokeStyle = f.id === currentUser.userId ? '#ffffff' : '#0f172a';
        ctx.lineWidth = f.id === currentUser.userId ? 3 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, MR_PLAYER_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Shield halo
        if (f.shield > 0) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, MR_PLAYER_RADIUS + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Diegetic Name + Ally Tag + HP/Shield bar
        const myTeam = playersRef.current[currentUser.userId]?.team;
        const isAlly = f.id !== currentUser.userId && isSameTeam(myTeam, f.team, teamFormat);
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isAlly ? '#7dd3fc' : '#e2e8f0';
        ctx.fillText(isAlly ? `★ ${f.name}` : f.name, 0, -29);

        const bw = 38;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-bw / 2, -24, bw, 5);
        ctx.fillStyle = f.hp > 50 ? '#22c55e' : f.hp > 25 ? '#f59e0b' : '#ef4444';
        ctx.fillRect(-bw / 2, -24, (bw * Math.max(0, f.hp)) / f.maxHp, 5);
        if (f.shield > 0) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-bw / 2, -26.5, (bw * Math.min(f.shield, f.maxShield)) / f.maxShield, 2);
        }

        ctx.restore();
      }

      // Canopy Trees (translucent when player stands beneath)
      for (const t of mapData.trees) {
        const under = me && me.alive && Math.hypot(me.x - t.x, me.y - t.y) < t.r + 16;
        ctx.save();
        ctx.globalAlpha = under ? 0.42 : 0.9;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(t.x + 5, t.y + 7, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mapTheme.treeOuter;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mapTheme.treeInner;
        ctx.beginPath();
        ctx.arc(t.x - 4, t.y - 4, t.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Particles & Floating Damage Numbers
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      for (const ft of floatTextsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // Storm Zone Overlay (outside safe circle)
      const zone = zoneRef.current;
      ctx.save();
      ctx.fillStyle = mapTheme.stormTint;
      ctx.beginPath();
      ctx.rect(-200, -200, MR_MAP_W + 400, MR_MAP_H + 400);
      ctx.arc(zone.cx, zone.cy, Math.max(10, zone.radius), 0, Math.PI * 2, true);
      ctx.fill();
      // Pulsing safe zone edge
      ctx.strokeStyle = mapTheme.stormRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(zone.cx, zone.cy, Math.max(10, zone.radius), 0, Math.PI * 2);
      ctx.stroke();
      // Next target dashed ring
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(zone.cx, zone.cy, Math.max(10, zone.targetRadius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // camera transform

      // Compact Corner Minimap (shows flight route + safe ring + fighters)
      const mmW = vw < 560 ? 96 : 132;
      const mmH = Math.round((mmW * MR_MAP_H) / MR_MAP_W);
      const mmX = vw - mmW - 10;
      const mmY = 10;
      const sx = mmW / MR_MAP_W;
      const sy = mmH / MR_MAP_H;

      ctx.save();
      ctx.translate(mmX, mmY);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(0, 0, mmW, mmH, 8);
      ctx.fill();
      ctx.stroke();
      // Route line on minimap
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(routeDef.line[0] * mmW, routeDef.line[1] * mmH);
      ctx.lineTo(routeDef.line[2] * mmW, routeDef.line[3] * mmH);
      ctx.stroke();
      ctx.restore();
      // Zone ring on minimap
      ctx.strokeStyle = mapTheme.stormRing;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(zone.cx * sx, zone.cy * sy, Math.max(2, zone.radius * sx), 0, Math.PI * 2);
      ctx.stroke();
      // Player dots
      for (const f of Object.values(playersRef.current)) {
        if (!f.alive) continue;
        ctx.fillStyle = f.id === currentUser.userId ? '#ffffff' : f.color;
        ctx.beginPath();
        ctx.arc(f.x * sx, f.y * sy, f.id === currentUser.userId ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();
    };

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const now = Date.now();
      stepSimulation(dt, now);
      drawFrame(now);

      if (ts - lastHudTs > 120) {
        lastHudTs = ts;
        const all = Object.values(playersRef.current);
        const aliveList = all.filter((f) => f.alive);
        const me = playersRef.current[currentUser.userId];
        const spec = MINI_WEAPONS[me?.weapon || 'pistol'];
        const zone = zoneRef.current;
        const inStorm =
          Boolean(me && me.alive && Math.hypot(me.x - zone.cx, me.y - zone.cy) > zone.radius);
        const dashRem = Math.max(0, dashCooldownUntilRef.current - now);

        const alphaAlive = aliveList.filter((f) => f.team === 'alpha').length;
        const bravoAlive = aliveList.filter((f) => f.team === 'bravo').length;

        setHud((prev) => ({
          ...prev,
          aliveCount: aliveList.length,
          totalCount: all.length,
          alphaAlive,
          bravoAlive,
          hp: Math.round(me?.hp ?? 0),
          shield: Math.round(me?.shield ?? 0),
          kills: me?.kills ?? 0,
          alive: Boolean(me?.alive),
          weapon: me?.weapon || 'pistol',
          ammo: ammoRef.current,
          maxAmmo: spec.magSize,
          reloading: reloadUntilRef.current > now,
          dashReadyPct: Math.round(100 - (dashRem / 2600) * 100),
          zoneSec: Math.max(0, Math.ceil((zone.nextShrinkAt - now) / 1000)),
          zonePhase: zone.phase,
          inStorm,
          killFeed: killFeedRef.current.slice(0, 3),
          placement: me?.alive ? aliveList.length : aliveList.length + 1,
          damageDealt: Math.round(me?.damageDealt ?? 0),
        }));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
    };
  }, [mapData, mapTheme, routeDef, routeId, teamFormat, isTeamMode, botSpec, currentUser.userId, isHost, isSpectator, isTouchDevice, isCssRotated, room.id, room.playerIds.length, bn]);

  const updateMouseAim = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    let vw = rect.width;
    let vh = rect.height;
    let lx = clientX - rect.left;
    let ly = clientY - rect.top;
    if (isCssRotatedRef.current) {
      // Inverse transform for CSS rotate(90deg) clockwise stage
      vw = rect.height;
      vh = rect.width;
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      lx = sy;
      ly = rect.width - sx;
    }
    const me = playersRef.current[currentUser.userId];
    const focus = me && me.alive ? me : { x: MR_MAP_W / 2, y: MR_MAP_H / 2 };
    const camX = Math.max(0, Math.min(MR_MAP_W - vw, focus.x - vw / 2));
    const camY = Math.max(0, Math.min(MR_MAP_H - vh, focus.y - vh / 2));
    const offsetX = vw >= MR_MAP_W ? (vw - MR_MAP_W) / 2 : -camX;
    const offsetY = vh >= MR_MAP_H ? (vh - MR_MAP_H) / 2 : -camY;
    mouseWorldRef.current = {
      x: lx - offsetX,
      y: ly - offsetY,
      active: true,
    };
  };

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    touchJoyRef.current = {
      active: true,
      id: t.identifier,
      ox: rect.left + rect.width / 2,
      oy: rect.top + rect.height / 2,
      dx: 0,
      dy: 0,
    };
    setJoyKnob({ active: true, x: 0, y: 0 });
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchJoyRef.current.active) return;
    const t = Array.from(e.changedTouches).find((item) => item.identifier === touchJoyRef.current.id);
    if (!t) return;
    const maxR = 38;
    const screenDX = t.clientX - touchJoyRef.current.ox;
    const screenDY = t.clientY - touchJoyRef.current.oy;
    // Inverse mapping for CSS rotate(90deg) CW stage so thumb movement matches game directions
    const rawX = isCssRotatedRef.current ? screenDY : screenDX;
    const rawY = isCssRotatedRef.current ? -screenDX : screenDY;
    const dist = Math.hypot(rawX, rawY);
    const scale = dist > maxR ? maxR / dist : 1;
    const cx = rawX * scale;
    const cy = rawY * scale;
    touchJoyRef.current.dx = cx / maxR;
    touchJoyRef.current.dy = cy / maxR;
    setJoyKnob({ active: true, x: cx, y: cy });
  };

  const handleJoyEnd = () => {
    touchJoyRef.current = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
    setJoyKnob({ active: false, x: 0, y: 0 });
  };

  const weaponSpec = MINI_WEAPONS[hud.weapon];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-0 overflow-hidden bg-slate-950 select-none touch-none"
    >
      {/* Full-Viewport Live 60FPS Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-crosshair"
        onMouseMove={(e) => updateMouseAim(e.clientX, e.clientY)}
        onMouseDown={(e) => {
          updateMouseAim(e.clientX, e.clientY);
          fireHeldRef.current = true;
        }}
        onMouseUp={() => {
          fireHeldRef.current = false;
        }}
        onMouseLeave={() => {
          fireHeldRef.current = false;
          mouseWorldRef.current.active = false;
        }}
      />

      {/* Top-Left Floating HUD: Alive / Kills / Zone + Kill Feed */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col gap-1.5 max-w-[240px]">
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-sm border border-white/10 text-[11px] font-bold text-white shadow-lg">
          {isTeamMode ? (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span className="inline-flex items-center gap-1 text-sky-400">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                {hud.alphaAlive}
              </span>
              <span className="text-slate-500">vs</span>
              <span className="inline-flex items-center gap-1 text-rose-400">
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                {hud.bravoAlive}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              {hud.aliveCount}/{hud.totalCount}
            </span>
          )}
          <span className="text-slate-600">·</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Skull className="w-3.5 h-3.5 text-rose-400" />
            {hud.kills}
          </span>
          <span className="text-slate-600">·</span>
          <span
            className={`tabular-nums ${
              hud.inStorm ? 'text-sky-400 animate-pulse' : 'text-slate-200'
            }`}
          >
            {hud.inStorm
              ? bn
                ? 'স্টর্ম!'
                : 'STORM!'
              : `Z${hud.zonePhase} ${hud.zoneSec}s`}
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/60 border border-white/5 text-[10px] text-slate-300">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: mapTheme.accent }}
          />
          <span className="truncate font-semibold">
            {bn ? mapTheme.nameBn : mapTheme.nameEn}
          </span>
          <span className="text-slate-500">·</span>
          <span className="truncate">{bn ? routeDef.nameBn : routeDef.nameEn}</span>
        </div>

        {hud.killFeed.length > 0 && (
          <div className="space-y-1">
            {hud.killFeed.map((ev) => (
              <div
                key={ev.id}
                className="px-2 py-0.5 rounded-lg bg-slate-950/70 border border-white/10 text-[10px] font-medium text-slate-100 truncate"
              >
                {ev.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-Center Floating Health / Shield / Weapon Bar */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-slate-950/80 backdrop-blur-sm border border-white/10 shadow-xl max-w-[92vw]">
        <div className="flex flex-col gap-1 w-28 sm:w-40">
          <div className="flex items-center gap-1.5">
            <Heart className="w-3 h-3 text-emerald-400 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-rose-500'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.hp))}%` }}
              />
            </div>
            <span className="text-[10px] font-mono font-bold text-white w-6 text-right tabular-nums">
              {hud.hp}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-sky-400 shrink-0" />
            <div className="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-400 transition-all"
                style={{
                  width: `${Math.max(0, Math.min(100, Math.round((hud.shield / 60) * 100)))}%`,
                }}
              />
            </div>
            <span className="text-[10px] font-mono font-bold text-sky-300 w-6 text-right tabular-nums">
              {hud.shield}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={tryReload}
          className="h-9 px-2.5 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-emerald-500/50 text-[11px] font-mono text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          title={bn ? 'রিলোড (R)' : 'Reload (R)'}
        >
          <span style={{ color: weaponSpec.color }} className="font-bold">
            {bn ? weaponSpec.labelBn : weaponSpec.labelEn}
          </span>
          <span className="text-slate-300 tabular-nums">
            {hud.reloading ? '...' : `${hud.ammo}/${hud.maxAmmo}`}
          </span>
          <RotateCw className={`w-3 h-3 text-slate-400 ${hud.reloading ? 'animate-spin' : ''}`} />
        </button>

        {!isTouchDevice && (
          <button
            type="button"
            onClick={triggerDash}
            disabled={hud.dashReadyPct < 100 || !hud.alive}
            className="h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-sky-300 text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{bn ? 'ড্যাশ' : 'Dash'}</span>
          </button>
        )}
      </div>

      {/* Landscape Touch Controls (Left Joystick + Right Action Cluster) */}
      {isTouchDevice && hud.alive && !hud.winnerId && !isSpectator && (
        <>
          <div
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
            className="absolute bottom-4 left-4 w-28 h-28 rounded-full bg-slate-900/50 border-2 border-white/25 flex items-center justify-center touch-none backdrop-blur-xs"
          >
            <div
              className="w-11 h-11 rounded-full bg-emerald-500/85 border border-white/60 shadow-lg transition-transform duration-75"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
            />
          </div>

          <div className="absolute bottom-4 right-4 flex items-end gap-2.5 touch-none">
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                tryReload();
              }}
              onClick={tryReload}
              className="w-11 h-11 rounded-full bg-slate-900/75 border border-amber-400/50 text-amber-300 flex items-center justify-center shadow-lg active:scale-95"
              aria-label="Reload"
            >
              <RotateCw className={`w-4 h-4 ${hud.reloading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                triggerDash();
              }}
              onClick={triggerDash}
              className="w-13 h-13 rounded-full bg-slate-900/75 border border-sky-400/50 text-sky-300 flex items-center justify-center shadow-lg active:scale-95"
              aria-label="Dash"
            >
              <Zap className="w-5 h-5" />
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                fireHeldRef.current = true;
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                fireHeldRef.current = false;
              }}
              onTouchCancel={() => {
                fireHeldRef.current = false;
              }}
              className="w-20 h-20 rounded-full bg-rose-600/88 active:bg-rose-500 border-2 border-white/45 text-white flex items-center justify-center shadow-xl active:scale-95"
              aria-label="Fire"
            >
              <Crosshair className="w-8 h-8" />
            </button>
          </div>
        </>
      )}

      {/* Match End / Eliminated Overlay */}
      {(hud.winnerId || (!hud.alive && !isSpectator)) && (
        <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-20">
          <div className="w-full max-w-xs rounded-3xl bg-slate-900 border border-slate-700 p-6 text-center space-y-4 shadow-2xl">
            <div
              className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center ${
                hud.winnerId === currentUser.userId
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {hud.winnerId === currentUser.userId ? (
                <Trophy className="w-7 h-7" />
              ) : (
                <Skull className="w-7 h-7" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">
                {hud.winnerTeam
                  ? bn
                    ? `${ROYALE_TEAM_META[hud.winnerTeam].nameBn} জয়ী!`
                    : `${ROYALE_TEAM_META[hud.winnerTeam].nameEn} Wins!`
                  : hud.winnerId === currentUser.userId
                  ? bn
                    ? 'বিজয়! অ্যানোমাহ চ্যাম্পিয়ন'
                    : 'Victory Royale!'
                  : hud.winnerId
                  ? bn
                    ? `বিজয়ী: ${hud.winnerName}`
                    : `Winner: ${hud.winnerName}`
                  : bn
                  ? 'আপনি বাদ পড়েছেন'
                  : 'Eliminated'}
              </h3>
              <p className="text-xs text-slate-400 tabular-nums">
                #{hud.placement} · {hud.kills} {bn ? 'কিল' : 'Kills'} · {hud.damageDealt}{' '}
                {bn ? 'ড্যামেজ' : 'DMG'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onLeaveRoom()}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition"
            >
              {bn ? 'গেমিং জোনে ফিরুন' : 'Back to Gaming Zone'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
