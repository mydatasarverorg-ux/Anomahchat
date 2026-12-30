import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Footprints,
  Heart,
  Shield,
  SkipForward,
  Skull,
  Sparkles,
  Trees,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameEngineProps } from '../../types/gaming';
import { playGameSound } from '../soundFx';
import {
  ROYALE_MAPS,
  ROYALE_ROUTES,
  ROYALE_TEAM_META,
  isSameTeam,
  resolveBotDifficulty,
  resolveRoyaleMap,
  resolveRoyaleRoute,
  resolveTeamFormat,
  type RoyaleTeamId,
} from '../anomahRoyale/maps';
import {
  ZT_GRID,
  ZT_WEAPONS,
  computeShotDamage,
  hasLineOfSight,
  isInSafeZone,
  manhattan,
  tileIndex,
  type ZTFighter,
  type ZTWeaponId,
  type ZoneTacticsState,
} from './types';

type ActionMode = 'move' | 'attack';

function isValidZTState(raw: Record<string, unknown> | undefined): raw is Record<string, unknown> & ZoneTacticsState {
  return Boolean(
    raw &&
      Array.isArray(raw.tiles) &&
      raw.fighters &&
      Array.isArray(raw.turnOrder) &&
      typeof raw.activeFighterId === 'string'
  );
}

export function ZoneTacticsGame({
  room,
  currentUser,
  language,
  isHost,
  soundEnabled,
  isCssRotated = false,
  onCommitState,
  onFinishMatch,
  onLeaveRoom,
}: GameEngineProps) {
  const bn = language === 'bn';
  const gs = isValidZTState(room.gameState) ? room.gameState : null;
  const mapId = resolveRoyaleMap(gs?.mapId ?? room.settings?.mapId);
  const routeId = resolveRoyaleRoute(gs?.routeId ?? room.settings?.routeId);
  const teamFormat = resolveTeamFormat(gs?.teamFormat ?? room.settings?.teamFormat);
  const isTeamMode = teamFormat !== 'ffa';
  const botDifficulty = resolveBotDifficulty(gs?.botDifficulty ?? room.settings?.botDifficulty);
  const mapTheme = ROYALE_MAPS[mapId];
  const routeDef = ROYALE_ROUTES[routeId];
  const [mode, setMode] = useState<ActionMode>('move');
  const [busy, setBusy] = useState(false);
  const [flashTargetId, setFlashTargetId] = useState<string | null>(null);
  const botRunningRef = useRef(false);
  const finishedRef = useRef(false);

  const activeFighter = gs ? gs.fighters[gs.activeFighterId] : null;
  const myFighter = gs ? gs.fighters[currentUser.userId] : null;
  const isMyTurn = Boolean(
    gs && activeFighter && !activeFighter.isBot && activeFighter.id === currentUser.userId && activeFighter.alive && room.status === 'playing'
  );

  const aliveFighters = useMemo(
    () => (gs ? Object.values(gs.fighters).filter((f) => f.alive) : []),
    [gs]
  );

  const alphaAlive = useMemo(
    () => aliveFighters.filter((f) => f.team === 'alpha').length,
    [aliveFighters]
  );
  const bravoAlive = useMemo(
    () => aliveFighters.filter((f) => f.team === 'bravo').length,
    [aliveFighters]
  );

  const winningTeam: RoyaleTeamId | null = useMemo(() => {
    if (!isTeamMode || !gs || Object.keys(gs.fighters).length < 2) return null;
    const teams = new Set(
      aliveFighters.map((f) => f.team).filter((t): t is RoyaleTeamId => Boolean(t))
    );
    if (teams.size === 1) return Array.from(teams)[0];
    return null;
  }, [isTeamMode, gs, aliveFighters]);

  const winner = isTeamMode
    ? winningTeam
      ? aliveFighters.find((f) => f.team === winningTeam) || null
      : null
    : aliveFighters.length === 1
    ? aliveFighters[0]
    : null;

  useEffect(() => {
    if (!gs?.lastAction) return;
    if (gs.lastAction.kind === 'attack') {
      const target = Object.values(gs.fighters).find(
        (f) => f.r === gs.lastAction?.toR && f.c === gs.lastAction?.toC
      );
      if (target) {
        setFlashTargetId(target.id);
        const timer = setTimeout(() => setFlashTargetId(null), 420);
        return () => clearTimeout(timer);
      }
    }
  }, [gs?.lastAction?.id]);

  // Compute valid move tiles & attackable enemies for the active player
  const reachableTiles = useMemo(() => {
    if (!gs || !activeFighter || !isMyTurn || activeFighter.ap <= 0) return new Set<string>();
    const occupied = new Set(
      Object.values(gs.fighters)
        .filter((f) => f.alive)
        .map((f) => `${f.r},${f.c}`)
    );
    const out = new Set<string>();
    for (let r = 0; r < ZT_GRID; r++) {
      for (let c = 0; c < ZT_GRID; c++) {
        const d = manhattan(activeFighter.r, activeFighter.c, r, c);
        if (d >= 1 && d <= 2 && gs.tiles[tileIndex(r, c)] !== 'rock' && !occupied.has(`${r},${c}`)) {
          out.add(`${r},${c}`);
        }
      }
    }
    return out;
  }, [gs, activeFighter, isMyTurn]);

  const attackableTargets = useMemo(() => {
    if (!gs || !activeFighter || !isMyTurn || activeFighter.ap <= 0) return new Set<string>();
    const range = ZT_WEAPONS[activeFighter.weapon]?.range ?? 3;
    const out = new Set<string>();
    for (const f of Object.values(gs.fighters)) {
      if (!f.alive || f.id === activeFighter.id) continue;
      if (isSameTeam(activeFighter.team, f.team, teamFormat)) continue;
      if (
        manhattan(activeFighter.r, activeFighter.c, f.r, f.c) <= range &&
        hasLineOfSight(gs.tiles, activeFighter.r, activeFighter.c, f.r, f.c)
      ) {
        out.add(f.id);
      }
    }
    return out;
  }, [gs, activeFighter, isMyTurn, teamFormat]);

  const commitNext = async (next: ZoneTacticsState, nextTurnUid?: string, nextRound?: number) => {
    const scoreUpdates: Record<string, number> = {};
    for (const uid of room.playerIds) {
      const f = next.fighters[uid];
      if (f) {
        scoreUpdates[uid] = f.kills * 100 + f.damageDealt + (f.alive ? 50 : 0);
      }
    }

    const aliveNow = Object.values(next.fighters).filter((f) => f.alive);
    const aliveTeamsNow = isTeamMode
      ? new Set(aliveNow.map((f) => f.team).filter((t): t is RoyaleTeamId => Boolean(t)))
      : null;
    const matchOver = isTeamMode
      ? aliveTeamsNow !== null && aliveTeamsNow.size <= 1
      : aliveNow.length <= 1;

    if (matchOver && !finishedRef.current) {
      finishedRef.current = true;
      const winTeamNow = isTeamMode && aliveTeamsNow ? Array.from(aliveTeamsNow)[0] : undefined;
      const winFighter = winTeamNow
        ? aliveNow.find((f) => f.team === winTeamNow) || null
        : aliveNow[0] || null;
      const myNow = next.fighters[currentUser.userId];
      const didIWin = winTeamNow
        ? myNow?.team === winTeamNow
        : winFighter?.id === currentUser.userId;
      if (didIWin) {
        playGameSound('victory', soundEnabled);
      } else {
        playGameSound('defeat', soundEnabled);
      }
      const winnerLabel = winTeamNow
        ? bn
          ? ROYALE_TEAM_META[winTeamNow].nameBn
          : ROYALE_TEAM_META[winTeamNow].nameEn
        : winFighter?.name || 'Draw';
      const humanTeamWinner = winTeamNow
        ? Object.values(next.fighters).find((f) => !f.isBot && f.team === winTeamNow)
        : undefined;
      await onCommitState({
        nextState: next as unknown as Record<string, unknown>,
        nextTurnUid: winFighter?.id,
        nextRoundNumber: next.round,
        scoreUpdates,
      });
      await onFinishMatch({
        winnerUid: winTeamNow
          ? humanTeamWinner?.id
          : winFighter && !winFighter.isBot
          ? winFighter.id
          : undefined,
        winnerName: winnerLabel,
        finalScores: scoreUpdates,
      });
      return;
    }

    await onCommitState({
      nextState: next as unknown as Record<string, unknown>,
      nextTurnUid,
      nextRoundNumber: nextRound ?? next.round,
      scoreUpdates,
    });
  };

  const cloneState = (s: ZoneTacticsState): ZoneTacticsState => ({
    ...s,
    tiles: [...s.tiles],
    turnOrder: [...s.turnOrder],
    log: [...s.log],
    fighters: Object.fromEntries(
      Object.entries(s.fighters).map(([k, v]) => [k, { ...v }])
    ),
  });

  const advanceTurn = (s: ZoneTacticsState): ZoneTacticsState => {
    const next = cloneState(s);
    const curIdx = next.turnOrder.indexOf(next.activeFighterId);
    let nextId = next.activeFighterId;
    let wrapped = false;

    for (let step = 1; step <= next.turnOrder.length; step++) {
      const idx = (curIdx + step) % next.turnOrder.length;
      if (idx === 0) wrapped = true;
      const candidateId = next.turnOrder[idx];
      if (next.fighters[candidateId]?.alive) {
        nextId = candidateId;
        break;
      }
    }

    if (wrapped) {
      next.round += 1;
      next.roundsUntilShrink -= 1;
      if (next.roundsUntilShrink <= 0 && next.safeMin < next.safeMax - 1) {
        next.safeMin += 1;
        next.safeMax -= 1;
        next.roundsUntilShrink = 2;
        next.log = [
          bn ? `রাউন্ড ${next.round}: স্টর্ম জোন ছোট হয়েছে!` : `Round ${next.round}: Storm zone shrank!`,
          ...next.log,
        ].slice(0, 6);
        playGameSound('zone', soundEnabled);
      }

      // Storm tick on any fighter outside safe box
      for (const f of Object.values(next.fighters)) {
        if (!f.alive) continue;
        if (!isInSafeZone(f.r, f.c, next.safeMin, next.safeMax)) {
          const stormDmg = 20;
          f.hp = Math.max(0, f.hp - stormDmg);
          if (f.hp <= 0) {
            f.alive = false;
            next.log = [
              bn ? `${f.name} স্টর্মে বাদ পড়েছে` : `${f.name} eliminated by storm`,
              ...next.log,
            ].slice(0, 6);
          } else {
            next.log = [
              bn ? `${f.name} স্টর্ম থেকে -${stormDmg} HP` : `${f.name} took -${stormDmg} storm damage`,
              ...next.log,
            ].slice(0, 6);
          }
        }
      }
    }

    // Re-pick if wrapped storm eliminated nextId
    if (!next.fighters[nextId]?.alive) {
      const fallback = next.turnOrder.find((id) => next.fighters[id]?.alive);
      if (fallback) nextId = fallback;
    }

    next.activeFighterId = nextId;
    const active = next.fighters[nextId];
    if (active) {
      active.ap = active.maxAp;
      active.bracing = false;
    }
    return next;
  };

  const applyMove = (s: ZoneTacticsState, fId: string, tr: number, tc: number): ZoneTacticsState => {
    const next = cloneState(s);
    const f = next.fighters[fId];
    if (!f || !f.alive || f.ap <= 0) return next;
    const fr = f.r;
    const fc = f.c;
    f.r = tr;
    f.c = tc;
    f.ap -= 1;

    let msg = bn ? `${f.name} নড়েছে` : `${f.name} moved`;
    if (next.tiles[tileIndex(tr, tc)] === 'supply') {
      next.tiles[tileIndex(tr, tc)] = 'grass';
      const roll = (tr * 7 + tc * 13 + next.round) % 3;
      if (roll === 0) {
        f.weapon = 'sniper';
        msg = bn ? `${f.name} Sniper পেয়েছে!` : `${f.name} looted a Sniper!`;
      } else if (roll === 1) {
        f.weapon = 'shotgun';
        msg = bn ? `${f.name} Shotgun পেয়েছে!` : `${f.name} looted a Shotgun!`;
      } else {
        f.medkits += 1;
        f.shield = Math.min(f.maxShield, f.shield + 20);
        msg = bn ? `${f.name} Medkit + Shield পেয়েছে!` : `${f.name} looted Medkit + Shield!`;
      }
      playGameSound('loot', soundEnabled);
    } else {
      playGameSound('step', soundEnabled);
    }

    next.lastAction = {
      id: `act_${Date.now()}_${Math.random()}`,
      fromR: fr,
      fromC: fc,
      toR: tr,
      toC: tc,
      kind: 'move',
      text: msg,
    };
    next.log = [msg, ...next.log].slice(0, 6);
    return next;
  };

  const applyAttack = (s: ZoneTacticsState, attackerId: string, targetId: string): ZoneTacticsState => {
    const next = cloneState(s);
    const att = next.fighters[attackerId];
    const def = next.fighters[targetId];
    if (!att || !def || !att.alive || !def.alive || att.ap <= 0) return next;

    const { damage, inCover } = computeShotDamage(att, def, next.tiles);
    let rem = damage;
    if (def.shield > 0) {
      const ab = Math.min(def.shield, rem);
      def.shield -= ab;
      rem -= ab;
    }
    def.hp = Math.max(0, def.hp - rem);
    att.damageDealt += damage;
    att.ap -= 1;

    let msg = `${att.name} → ${def.name} (-${damage}${inCover ? (bn ? ', কভার' : ', cover') : ''})`;
    if (def.hp <= 0) {
      def.alive = false;
      att.kills += 1;
      msg = bn ? `${att.name} বাদ দিয়েছে ${def.name}-কে!` : `${att.name} eliminated ${def.name}!`;
      playGameSound('kill', soundEnabled);
    } else {
      playGameSound(att.weapon === 'sniper' ? 'sniper' : att.weapon === 'shotgun' ? 'shotgun' : 'hit', soundEnabled);
    }

    next.lastAction = {
      id: `act_${Date.now()}_${Math.random()}`,
      fromR: att.r,
      fromC: att.c,
      toR: def.r,
      toC: def.c,
      kind: 'attack',
      text: msg,
      dmg: damage,
    };
    next.log = [msg, ...next.log].slice(0, 6);
    return next;
  };

  const executePlayerAction = async (next: ZoneTacticsState) => {
    setBusy(true);
    try {
      const cur = next.fighters[next.activeFighterId];
      const finalState = cur && cur.ap <= 0 ? advanceTurn(next) : next;
      const nextTurnFighter = finalState.fighters[finalState.activeFighterId];
      await commitNext(
        finalState,
        nextTurnFighter && !nextTurnFighter.isBot ? nextTurnFighter.id : currentUser.userId
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTileClick = async (r: number, c: number) => {
    if (!gs || !isMyTurn || !activeFighter || busy) return;

    const targetFighter = Object.values(gs.fighters).find(
      (f) => f.alive && f.r === r && f.c === c && f.id !== activeFighter.id
    );

    if (targetFighter && attackableTargets.has(targetFighter.id)) {
      const next = applyAttack(gs, activeFighter.id, targetFighter.id);
      await executePlayerAction(next);
      return;
    }

    if (mode === 'move' && reachableTiles.has(`${r},${c}`)) {
      const next = applyMove(gs, activeFighter.id, r, c);
      await executePlayerAction(next);
    }
  };

  const handleHeal = async () => {
    if (!gs || !isMyTurn || !activeFighter || busy || activeFighter.ap <= 0 || activeFighter.medkits <= 0) return;
    const next = cloneState(gs);
    const f = next.fighters[activeFighter.id];
    f.medkits -= 1;
    f.hp = Math.min(f.maxHp, f.hp + 30);
    f.ap -= 1;
    const msg = bn ? `${f.name} +30 HP হিল করেছে` : `${f.name} healed +30 HP`;
    next.log = [msg, ...next.log].slice(0, 6);
    next.lastAction = {
      id: `act_${Date.now()}`,
      fromR: f.r,
      fromC: f.c,
      toR: f.r,
      toC: f.c,
      kind: 'heal',
      text: msg,
    };
    playGameSound('loot', soundEnabled);
    await executePlayerAction(next);
  };

  const handleShield = async () => {
    if (!gs || !isMyTurn || !activeFighter || busy || activeFighter.ap <= 0) return;
    const next = cloneState(gs);
    const f = next.fighters[activeFighter.id];
    f.shield = Math.min(f.maxShield, f.shield + 20);
    f.ap -= 1;
    const msg = bn ? `${f.name} +20 শিল্ড নিয়েছে` : `${f.name} gained +20 Shield`;
    next.log = [msg, ...next.log].slice(0, 6);
    next.lastAction = {
      id: `act_${Date.now()}`,
      fromR: f.r,
      fromC: f.c,
      toR: f.r,
      toC: f.c,
      kind: 'shield',
      text: msg,
    };
    playGameSound('shield', soundEnabled);
    await executePlayerAction(next);
  };

  const handleBrace = async () => {
    if (!gs || !isMyTurn || !activeFighter || busy || activeFighter.ap <= 0) return;
    const next = cloneState(gs);
    const f = next.fighters[activeFighter.id];
    f.bracing = true;
    f.ap -= 1;
    const msg = bn ? `${f.name} ডিফেন্সে গেছে (-30% ড্যামেজ)` : `${f.name} braced (-30% dmg)`;
    next.log = [msg, ...next.log].slice(0, 6);
    playGameSound('ready', soundEnabled);
    await executePlayerAction(next);
  };

  const handleEndTurn = async () => {
    if (!gs || !isMyTurn || busy) return;
    setBusy(true);
    try {
      const next = advanceTurn(gs);
      const nextF = next.fighters[next.activeFighterId];
      await commitNext(next, nextF && !nextF.isBot ? nextF.id : currentUser.userId);
    } finally {
      setBusy(false);
    }
  };

  // Host executes AI Bot turns automatically with readable pacing
  useEffect(() => {
    if (!gs || !isHost || room.status !== 'playing' || !activeFighter || !activeFighter.isBot) return;
    if (botRunningRef.current || finishedRef.current || aliveFighters.length <= 1) return;

    botRunningRef.current = true;
    const timer = setTimeout(async () => {
      try {
        let cur = cloneState(gs);
        const bot = cur.fighters[cur.activeFighterId];
        if (!bot || !bot.alive || !bot.isBot) return;

        // Bot takes 1 tactical decision per tick so players can watch it move/attack
        const enemies = Object.values(cur.fighters).filter(
          (f) => f.alive && f.id !== bot.id && !isSameTeam(bot.team, f.team, teamFormat)
        );
        const range = ZT_WEAPONS[bot.weapon]?.range ?? 3;

        const targetInRange = enemies
          .filter(
            (e) =>
              manhattan(bot.r, bot.c, e.r, e.c) <= range &&
              hasLineOfSight(cur.tiles, bot.r, bot.c, e.r, e.c)
          )
          .sort((a, b) => a.hp - b.hp)[0];

        if (bot.hp <= (botDifficulty === 'pro' ? 50 : botDifficulty === 'easy' ? 25 : 40) && bot.medkits > 0) {
          bot.medkits -= 1;
          bot.hp = Math.min(bot.maxHp, bot.hp + 30);
          bot.ap -= 1;
          cur.log = [bn ? `${bot.name} হিল করেছে` : `${bot.name} healed +30 HP`, ...cur.log].slice(0, 6);
        } else if (!isInSafeZone(bot.r, bot.c, cur.safeMin, cur.safeMax)) {
          // Move urgently toward center
          const occupied = new Set(Object.values(cur.fighters).filter((f) => f.alive).map((f) => `${f.r},${f.c}`));
          const center = (ZT_GRID - 1) / 2;
          let bestPos: [number, number] | null = null;
          let bestDist = Infinity;
          for (let r = 0; r < ZT_GRID; r++) {
            for (let c = 0; c < ZT_GRID; c++) {
              const d = manhattan(bot.r, bot.c, r, c);
              if (d >= 1 && d <= 2 && cur.tiles[tileIndex(r, c)] !== 'rock' && !occupied.has(`${r},${c}`)) {
                const cd = Math.abs(r - center) + Math.abs(c - center);
                if (cd < bestDist) {
                  bestDist = cd;
                  bestPos = [r, c];
                }
              }
            }
          }
          if (bestPos) cur = applyMove(cur, bot.id, bestPos[0], bestPos[1]);
          else bot.ap = 0;
        } else if (targetInRange) {
          cur = applyAttack(cur, bot.id, targetInRange.id);
        } else if (enemies.length > 0) {
          // Advance toward closest enemy or nearby supply crate
          const occupied = new Set(Object.values(cur.fighters).filter((f) => f.alive).map((f) => `${f.r},${f.c}`));
          const goal = enemies.sort(
            (a, b) => manhattan(bot.r, bot.c, a.r, a.c) - manhattan(bot.r, bot.c, b.r, b.c)
          )[0];
          let bestPos: [number, number] | null = null;
          let bestScore = Infinity;
          for (let r = 0; r < ZT_GRID; r++) {
            for (let c = 0; c < ZT_GRID; c++) {
              const d = manhattan(bot.r, bot.c, r, c);
              if (d >= 1 && d <= 2 && cur.tiles[tileIndex(r, c)] !== 'rock' && !occupied.has(`${r},${c}`)) {
                const ed = manhattan(r, c, goal.r, goal.c);
                const coverBonus = botDifficulty === 'pro' ? -1.4 : botDifficulty === 'easy' ? 0 : -0.5;
                const bonus = cur.tiles[tileIndex(r, c)] === 'supply' ? -2.4 : cur.tiles[tileIndex(r, c)] === 'forest' ? coverBonus : 0;
                const penalty = isInSafeZone(r, c, cur.safeMin, cur.safeMax) ? 0 : 8;
                const score = ed + bonus + penalty;
                if (score < bestScore) {
                  bestScore = score;
                  bestPos = [r, c];
                }
              }
            }
          }
          if (bestPos) cur = applyMove(cur, bot.id, bestPos[0], bestPos[1]);
          else bot.ap = 0;
        } else {
          bot.ap = 0;
        }

        const nextState = cur.fighters[bot.id]?.ap > 0 && cur.fighters[bot.id]?.alive ? cur : advanceTurn(cur);
        const nf = nextState.fighters[nextState.activeFighterId];
        await commitNext(nextState, nf && !nf.isBot ? nf.id : currentUser.userId);
      } finally {
        botRunningRef.current = false;
      }
    }, botDifficulty === 'pro' ? 520 : botDifficulty === 'easy' ? 880 : 680);

    return () => {
      clearTimeout(timer);
      botRunningRef.current = false;
    };
  }, [gs, isHost, room.status, activeFighter?.id, activeFighter?.ap, aliveFighters.length, botDifficulty]);

  if (!gs) return null;

  const fighterByCoord = new Map<string, ZTFighter>();
  for (const f of Object.values(gs.fighters)) {
    if (f.alive) fighterByCoord.set(`${f.r},${f.c}`, f);
  }

  const weaponSpec = ZT_WEAPONS[(myFighter?.weapon || 'carbine') as ZTWeaponId];

  return (
    <div
      className={`w-full h-full min-h-0 flex ${
        isCssRotated ? 'flex-row' : 'flex-col landscape:flex-row lg:flex-row'
      } gap-2.5 p-2.5 sm:p-3 overflow-hidden bg-slate-950`}
    >
      {/* Left/Center: Tactical 8x8 Board (Fills full available height!) */}
      <div className="flex-1 min-h-0 min-w-0 flex items-center justify-center">
        <div
          className="relative h-full max-h-full aspect-square max-w-full rounded-2xl bg-slate-900 border border-slate-800 p-1.5 sm:p-2 shadow-2xl flex items-center justify-center"
        >
          <div
            className="grid gap-1 w-full h-full"
            style={{ gridTemplateColumns: `repeat(${ZT_GRID}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: ZT_GRID * ZT_GRID }).map((_, idx) => {
              const r = Math.floor(idx / ZT_GRID);
              const c = idx % ZT_GRID;
              const kind = gs.tiles[idx];
              const occupant = fighterByCoord.get(`${r},${c}`);
              const safe = isInSafeZone(r, c, gs.safeMin, gs.safeMax);
              const canMove = mode === 'move' && reachableTiles.has(`${r},${c}`);
              const canAttack = Boolean(occupant && attackableTargets.has(occupant.id));
              const previewDmg =
                canAttack && activeFighter && occupant
                  ? computeShotDamage(activeFighter, occupant, gs.tiles)
                  : null;
              const isFlashing = occupant && flashTargetId === occupant.id;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={busy || (!canMove && !canAttack)}
                  onClick={() => void handleTileClick(r, c)}
                  className={`relative w-full h-full min-h-0 rounded-lg border flex flex-col items-center justify-center transition select-none ${
                    kind === 'rock'
                      ? `${mapTheme.tacticsRockClass} cursor-default`
                      : kind === 'forest'
                      ? mapTheme.tacticsCoverClass
                      : kind === 'supply'
                      ? mapTheme.tacticsSupplyClass
                      : mapTheme.tacticsGrassClass
                  } ${
                    !safe ? 'ring-1 ring-inset ring-rose-500/70 bg-rose-950/40' : ''
                  } ${
                    canAttack
                      ? 'border-rose-400 ring-2 ring-rose-500/65 cursor-pointer hover:scale-[1.03]'
                      : canMove
                      ? 'border-emerald-400/80 bg-emerald-900/35 cursor-pointer hover:bg-emerald-800/45'
                      : ''
                  } ${isFlashing ? 'animate-pulse bg-rose-500/40' : ''}`}
                >
                  {/* Terrain Icon */}
                  {!occupant && kind === 'rock' && (
                    <div className="w-[56%] h-[42%] rounded-sm bg-slate-400/35 border border-white/20" />
                  )}
                  {!occupant && kind === 'forest' && (
                    <Trees className="w-4 h-4 text-emerald-400/80" />
                  )}
                  {!occupant && kind === 'supply' && (
                    <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                  )}

                  {/* Fighter Token */}
                  {occupant && (
                    <div className="relative flex flex-col items-center justify-center w-full h-full">
                      <div
                        className={`w-[62%] h-[62%] max-w-[34px] max-h-[34px] rounded-full border-2 flex items-center justify-center text-[10px] sm:text-xs font-extrabold text-slate-950 shadow-md ${
                          occupant.id === gs.activeFighterId
                            ? 'border-white scale-110 ring-2 ring-emerald-400/65'
                            : 'border-slate-950'
                        }`}
                        style={{ backgroundColor: occupant.color }}
                      >
                        {occupant.name.slice(0, 1).toUpperCase()}
                      </div>
                      {/* Compact HP bar */}
                      <div className="w-[80%] h-1 rounded-full bg-slate-950/90 mt-0.5 overflow-hidden">
                        <div
                          className={`h-full ${
                            occupant.hp > 50 ? 'bg-emerald-400' : occupant.hp > 25 ? 'bg-amber-400' : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(0, (occupant.hp / occupant.maxHp) * 100)}%` }}
                        />
                      </div>
                      {previewDmg && (
                        <span className="absolute -top-1 -right-1 px-1 rounded bg-rose-600 text-white text-[9px] font-mono font-bold shadow">
                          -{previewDmg.damage}
                        </span>
                      )}
                    </div>
                  )}

                  {!occupant && canMove && (
                    <span className="absolute w-2 h-2 rounded-full bg-emerald-400/90" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Victory Overlay */}
          {winner && (
            <div className="absolute inset-0 rounded-2xl bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-full max-w-xs rounded-3xl bg-slate-900 border border-slate-700 p-5 text-center space-y-3 shadow-2xl">
                <div
                  className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center ${
                    winner.id === currentUser.userId
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {winner.id === currentUser.userId ? (
                    <Trophy className="w-6 h-6" />
                  ) : (
                    <Skull className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">
                    {winningTeam
                      ? bn
                        ? `${ROYALE_TEAM_META[winningTeam].nameBn} জয়ী!`
                        : `${ROYALE_TEAM_META[winningTeam].nameEn} Wins!`
                      : winner.id === currentUser.userId
                      ? bn
                        ? 'বিজয়! অ্যানোমাহ ট্যাকটিক্স চ্যাম্পিয়ন'
                        : 'Tactical Victory!'
                      : bn
                      ? `বিজয়ী: ${winner.name}`
                      : `Winner: ${winner.name}`}
                  </h3>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {winner.kills} {bn ? 'কিল' : 'Kills'} · {winner.damageDealt}{' '}
                    {bn ? 'ড্যামেজ' : 'DMG'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onLeaveRoom()}
                  className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  {bn ? 'গেমিং জোনে ফিরুন' : 'Back to Gaming Zone'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Side Tactical Command Rail (Compact, Scroll-Free in Landscape!) */}
      <aside
        className={`shrink-0 ${
          isCssRotated ? 'w-64' : 'w-full landscape:w-64 lg:w-76'
        } flex flex-col gap-2 min-h-0 overflow-y-auto`}
      >
        {/* Map + Round Card */}
        <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-white truncate">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: mapTheme.accent }}
              />
              {bn ? mapTheme.nameBn : mapTheme.nameEn}
            </span>
            <span className="text-slate-400 truncate">{bn ? routeDef.nameBn : routeDef.nameEn}</span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-slate-200 tabular-nums">
              {bn ? `রাউন্ড ${gs.round}` : `Round ${gs.round}`}
            </span>
            {isTeamMode ? (
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="inline-flex items-center gap-1 text-sky-400">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  {alphaAlive}
                </span>
                <span className="text-slate-500">vs</span>
                <span className="inline-flex items-center gap-1 text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  {bravoAlive}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-300 tabular-nums">
                <Users className="w-3 h-3 text-emerald-400" />
                {aliveFighters.length} {bn ? 'জীবিত' : 'Alive'}
              </span>
            )}
            <span className="text-rose-300 tabular-nums">
              {gs.safeMin < gs.safeMax - 1
                ? `${gs.roundsUntilShrink}r`
                : bn
                ? 'ফাইনাল!'
                : 'Final!'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] font-semibold">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeFighter?.color || '#10b981' }}
            />
            <span className="text-white truncate">
              {isMyTurn
                ? bn
                  ? `আপনার চাল (${activeFighter?.ap} AP)`
                  : `Your Turn (${activeFighter?.ap} AP)`
                : bn
                ? `${activeFighter?.name || ''} খেলছে...`
                : `${activeFighter?.name || ''}'s turn...`}
            </span>
          </div>
        </div>

        {/* Player Vitals + 2x3 Action Pad */}
        {myFighter && (
          <div className="p-2.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                <Heart className="w-3.5 h-3.5" />
                {myFighter.hp}/{myFighter.maxHp}
              </span>
              <span className="inline-flex items-center gap-1 text-sky-400 font-bold">
                <Shield className="w-3.5 h-3.5" />
                {myFighter.shield}
              </span>
              <span className="font-mono font-bold truncate" style={{ color: weaponSpec.color }}>
                {bn ? weaponSpec.labelBn : weaponSpec.labelEn}
              </span>
            </div>

            <div
              className={`grid ${
                isCssRotated ? 'grid-cols-2' : 'grid-cols-3 landscape:grid-cols-2 lg:grid-cols-2'
              } gap-1.5`}
            >
              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={() => setMode('move')}
                className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer border transition ${
                  mode === 'move' && isMyTurn
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 disabled:opacity-40'
                }`}
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>{bn ? 'মুভ' : 'Move'}</span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={() => setMode('attack')}
                className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer border transition ${
                  mode === 'attack' && isMyTurn
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 disabled:opacity-40'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{bn ? 'আক্রমণ' : 'Attack'}</span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || busy || myFighter.medkits <= 0}
                onClick={() => void handleHeal()}
                className="min-h-[38px] px-2 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>
                  {bn ? 'হিল' : 'Heal'} ({myFighter.medkits})
                </span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={() => void handleShield()}
                className="min-h-[38px] px-2 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-sky-400 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{bn ? 'শিল্ড' : 'Shield'}</span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={() => void handleBrace()}
                className="min-h-[38px] px-2 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>{bn ? 'ডিফেন্স' : 'Brace'}</span>
              </button>

              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={() => void handleEndTurn()}
                className="min-h-[38px] px-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>{bn ? 'স্কিপ' : 'End'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Combat Log */}
        <div
          className={`flex-1 min-h-0 p-2.5 rounded-2xl bg-slate-900/70 border border-slate-800 ${
            isCssRotated ? 'flex' : 'hidden sm:flex landscape:flex'
          } flex-col gap-1 overflow-y-auto`}
        >
          <div className="text-[10px] font-bold text-slate-400">
            {bn ? 'কমব্যাট লগ' : 'Combat Log'}
          </div>
          <div className="space-y-1 text-[10.5px] text-slate-300">
            {gs.log.slice(0, 5).map((line, i) => (
              <div key={`${line}-${i}`} className="truncate">
                {line}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
