import { useMemo, useState, type FormEvent } from 'react';
import {
  Bot,
  Clock,
  Compass,
  Crosshair,
  Eye,
  Gamepad2,
  Globe,
  Grid2x2,
  Loader2,
  Lock,
  Map as MapIcon,
  Play,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../types/chat';
import type { GameCatalogItem, GameRoom, GameRoomVisibility } from '../../types/gaming';
import { createGameRoom, startGameMatch } from '../../services/gamingService';
import {
  ROYALE_BOT_DIFFICULTIES,
  ROYALE_MAP_LIST,
  ROYALE_ROUTE_LIST,
  ROYALE_TEAM_FORMATS,
  type RoyaleBotDifficulty,
  type RoyaleMapId,
  type RoyaleMode,
  type RoyaleRouteId,
  type RoyaleTeamFormat,
} from '../../games/anomahRoyale/maps';

interface CreateRoomModalProps {
  currentUser: UserProfile;
  game: GameCatalogItem | null;
  language: 'en' | 'bn';
  quickSolo?: boolean;
  onClose: () => void;
  onCreated: (room: GameRoom) => void;
}

const TIMER_OPTIONS = [0, 15, 30, 60] as const;

export function CreateRoomModal({
  currentUser,
  game,
  language,
  quickSolo = false,
  onClose,
  onCreated,
}: CreateRoomModalProps) {
  const bn = language === 'bn';
  const isRoyale =
    game?.engineKey === 'anomah_royale' ||
    game?.engineKey === 'mini_royale_2d' ||
    game?.engineKey === 'zone_tactics_br';

  const minAllowed = game?.minPlayers ?? 1;
  const maxAllowed = isRoyale ? Math.max(game?.maxPlayers ?? 10, 10) : game?.maxPlayers ?? 8;

  const [customTitle, setCustomTitle] = useState(
    game
      ? quickSolo
        ? `${bn ? game.titleBn || game.titleEn : game.titleEn} · Solo`
        : bn
        ? game.titleBn || game.titleEn
        : game.titleEn
      : bn
      ? 'বন্ধুদের গেম রুম'
      : 'Friends Lobby'
  );
  const [visibility, setVisibility] = useState<GameRoomVisibility>(quickSolo ? 'private' : 'public');
  const [maxPlayers, setMaxPlayers] = useState<number>(
    quickSolo ? 1 : isRoyale ? 8 : Math.min(maxAllowed, Math.max(minAllowed, 4))
  );
  const [turnTimerSec, setTurnTimerSec] = useState<number>(0);
  const [allowSpectators, setAllowSpectators] = useState<boolean>(
    quickSolo ? false : Boolean(game ? game.supportsSpectators : true)
  );

  // Unified Anomah Royale setup state
  const [royaleMode, setRoyaleMode] = useState<RoyaleMode>('blitz');
  const [royaleView, setRoyaleView] = useState<'3d' | '2d'>('3d');
  const [teamFormat, setTeamFormat] = useState<RoyaleTeamFormat>(
    quickSolo ? 'ffa' : 'team_vs_team'
  );
  const [mapId, setMapId] = useState<RoyaleMapId>('valley');
  const [routeId, setRouteId] = useState<RoyaleRouteId>('center');
  const [botCount, setBotCount] = useState<number>(quickSolo ? 5 : 0);
  const [botDifficulty, setBotDifficulty] = useState<RoyaleBotDifficulty>('normal');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playerPresets = useMemo(() => {
    if (isRoyale) return [2, 4, 5, 6, 8, 10];
    const out: number[] = [];
    for (let n = minAllowed; n <= maxAllowed; n++) out.push(n);
    return out;
  }, [isRoyale, minAllowed, maxAllowed]);

  const botPresets = useMemo(() => {
    if (isRoyale && !quickSolo && teamFormat === 'team_vs_team') return [0, 2, 4, 6];
    if (isRoyale && !quickSolo && teamFormat === 'squad_vs_bots') return [3, 4, 5, 6];
    return royaleMode === 'tactics' ? [1, 2, 3, 4, 5] : [3, 5, 7, 9];
  }, [isRoyale, quickSolo, teamFormat, royaleMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const clampedBots = royaleMode === 'tactics' ? Math.min(5, botCount) : botCount;
      const room = await createGameRoom({
        host: currentUser,
        game,
        customTitle:
          customTitle.trim() ||
          (isRoyale
            ? royaleMode === 'blitz'
              ? 'Anomah Blitz'
              : 'Anomah Tactics'
            : undefined),
        visibility: quickSolo ? 'private' : visibility,
        minPlayers: quickSolo ? 1 : Math.min(minAllowed, maxPlayers),
        maxPlayers: quickSolo ? 1 : maxPlayers,
        settings: {
          isRanked: false,
          turnTimerSec: quickSolo ? 0 : turnTimerSec,
          allowSpectators: quickSolo ? false : allowSpectators,
          ...(isRoyale
            ? {
                royaleMode,
                royaleView: royaleMode === 'blitz' ? royaleView : '2d',
                teamFormat: quickSolo ? 'ffa' : teamFormat,
                mapId,
                routeId,
                botCount: clampedBots,
                botDifficulty,
              }
            : {}),
        },
      });
      if (quickSolo) {
        // Attempt landscape lock right on user gesture when entering match
        try {
          const el = document.documentElement;
          if (el.requestFullscreen && window.innerWidth < 900) {
            void el.requestFullscreen().catch(() => {});
          }
          const orient = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
          if (orient?.lock && window.innerWidth < 900) {
            void orient.lock('landscape').catch(() => {});
          }
        } catch {
          // Graceful fallback on browsers that disallow orientation lock
        }
        await startGameMatch(room);
      }
      onCreated(room);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
          ? 'রুম তৈরি করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not create room. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const visibilityOptions: Array<{
    id: GameRoomVisibility;
    icon: typeof Globe;
    label: string;
    hint: string;
  }> = [
    { id: 'public', icon: Globe, label: bn ? 'পাবলিক' : 'Public', hint: bn ? 'সবাই দেখবে' : 'Open listing' },
    { id: 'friends', icon: Users, label: bn ? 'বন্ধু' : 'Friends', hint: bn ? 'ইনভাইট-ভিত্তিক' : 'Invite only' },
    { id: 'private', icon: Lock, label: bn ? 'প্রাইভেট' : 'Private', hint: bn ? 'শুধু কোডে' : 'Code only' },
  ];

  const selectedMap = ROYALE_MAP_LIST.find((m) => m.id === mapId) || ROYALE_MAP_LIST[0];
  const selectedRoute = ROYALE_ROUTE_LIST.find((r) => r.id === routeId) || ROYALE_ROUTE_LIST[0];

  const selectedTeamFormat =
    ROYALE_TEAM_FORMATS.find((f) => f.id === teamFormat) || ROYALE_TEAM_FORMATS[0];

  const summaryText = isRoyale
    ? `${royaleMode === 'blitz' ? (royaleView === '3d' ? 'Anomah 3D' : 'Anomah 2D') : 'Anomah Tactics'} · ${
        quickSolo ? (bn ? 'সোলো' : 'Solo') : bn ? selectedTeamFormat.bn : selectedTeamFormat.en
      } · ${bn ? selectedMap.nameBn : selectedMap.nameEn} · ${botCount} ${bn ? 'বট' : 'Bots'}`
    : `${visibility === 'public' ? (bn ? 'পাবলিক' : 'Public') : visibility === 'friends' ? (bn ? 'শুধু বন্ধু' : 'Friends') : bn ? 'প্রাইভেট' : 'Private'} · ${maxPlayers} ${bn ? 'জন' : 'Players'} · ${turnTimerSec > 0 ? `${turnTimerSec}s` : bn ? 'টাইমার বন্ধ' : 'No timer'}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="w-full max-w-xl bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="create-room-title" className="text-sm font-bold text-white truncate">
                {quickSolo
                  ? bn
                    ? 'ম্যাচ সেটআপ (ল্যান্ডস্কেপ মোড)'
                    : 'Match Setup (Landscape)'
                  : bn
                  ? 'নতুন গেম রুম তৈরি করুন'
                  : 'Create Multiplayer Room'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                {game
                  ? `${bn ? game.titleBn || game.titleEn : game.titleEn}`
                  : bn
                  ? 'ওপেন লবি · ৬-অক্ষরের রুম কোড অটো তৈরি হবে'
                  : 'Open lobby · 6-character code generated automatically'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Unified Anomah Royale Mode, Maps, Drop Routes & Bots */}
          {isRoyale && (
            <div className="space-y-4">
              {/* Mode Switcher */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-200 block">
                  {bn ? 'গেম মোড নির্বাচন করুন' : 'Battle Royale Mode'}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRoyaleMode('blitz');
                      if (botCount < 3) setBotCount(5);
                    }}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                      royaleMode === 'blitz'
                        ? 'bg-emerald-500/12 border-emerald-500/70 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Crosshair className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Anomah 3D</span>
                    </div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      {bn ? 'বিশাল 3D ম্যাপ ও লাইভ অ্যাকশন' : 'Expansive 3D island combat'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRoyaleMode('tactics');
                      if (botCount > 5) setBotCount(5);
                    }}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                      royaleMode === 'tactics'
                        ? 'bg-amber-500/12 border-amber-500/70 text-white'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Grid2x2 className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Anomah Tactics</span>
                    </div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      {bn ? '০-ল্যাগ টার্ন-ভিত্তিক কৌশল লড়াই' : '0-lag turn-based grid strategy'}
                    </p>
                  </button>
                </div>

                {royaleMode === 'blitz' && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                    <span className="text-[11px] font-medium text-slate-300">
                      {bn ? 'ভিউ ইঞ্জিন' : 'Engine View'}
                    </span>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setRoyaleView('3d')}
                        className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition cursor-pointer ${
                          royaleView === '3d'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {bn ? 'বিশাল 3D' : '3D World'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRoyaleView('2d')}
                        className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition cursor-pointer ${
                          royaleView === '2d'
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {bn ? 'হালকা 2D' : '2D Lite'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Team Format Picker (Multiplayer rooms only) */}
              {!quickSolo && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    <span>{bn ? 'টিম ফরম্যাট (দল নির্বাচন)' : 'Team Format'}</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {ROYALE_TEAM_FORMATS.map((fmt) => {
                      const active = teamFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => {
                            setTeamFormat(fmt.id);
                            if (fmt.id === 'team_vs_team') {
                              if (maxPlayers < 4) setMaxPlayers(8);
                              if (botCount > 4) setBotCount(0);
                            } else if (fmt.id === 'squad_vs_bots') {
                              if (maxPlayers > 5) setMaxPlayers(4);
                              if (botCount < 3) setBotCount(5);
                            } else if (botCount === 0) {
                              setBotCount(3);
                            }
                          }}
                          className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-sky-500/12 border-sky-400/70 text-white'
                              : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="text-[11.5px] font-bold text-white leading-tight">
                            {bn ? fmt.bn : fmt.en}
                          </div>
                          <div className="text-[9.5px] text-slate-400 mt-0.5 leading-snug">
                            {bn ? fmt.hintBn : fmt.hintEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Map Picker */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <MapIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{bn ? 'ম্যাপ নির্বাচন করুন (৪টি)' : 'Select Map (4)'}</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {ROYALE_MAP_LIST.map((m) => {
                    const active = mapId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMapId(m.id)}
                        className={`relative overflow-hidden rounded-2xl border p-3 text-left transition cursor-pointer ${
                          active
                            ? 'border-white ring-2 ring-emerald-500/60'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                        style={{ background: m.previewGradient }}
                      >
                        <div className="relative z-10 space-y-0.5">
                          <div className="text-xs font-bold text-white drop-shadow">
                            {bn ? m.nameBn : m.nameEn}
                          </div>
                          <div className="text-[10px] text-white/80 line-clamp-1">
                            {bn ? m.descBn : m.descEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Drop Route Picker */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{bn ? 'ড্রপ রুট (৫টি)' : 'Drop Route (5)'}</span>
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ROYALE_ROUTE_LIST.map((r) => {
                    const active = routeId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRouteId(r.id)}
                        className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/65 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">
                          {bn ? r.nameBn : r.nameEn}
                        </div>
                        <div className="text-[9.5px] text-slate-400 truncate">
                          {bn ? r.hintBn : r.hintEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bots Count + Difficulty */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {!quickSolo && teamFormat === 'squad_vs_bots'
                        ? bn
                          ? 'শত্রু AI সংখ্যা'
                          : 'Enemy Bots'
                        : !quickSolo && teamFormat === 'team_vs_team'
                        ? bn
                          ? 'অতিরিক্ত বট (০ = শুধু বন্ধু)'
                          : 'Extra Bots (0 = Friends)'
                        : bn
                        ? 'বট সংখ্যা'
                        : 'AI Bots'}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {botPresets.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setBotCount(n)}
                        className={`flex-1 min-h-[34px] rounded-lg border text-xs font-mono font-bold transition cursor-pointer ${
                          botCount === n
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-200 block">
                    {bn ? 'বট লেভেল' : 'Bot Difficulty'}
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {ROYALE_BOT_DIFFICULTIES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setBotDifficulty(d.id)}
                        className={`min-h-[34px] px-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          botDifficulty === d.id
                            ? 'bg-slate-800 border-emerald-500/60 text-emerald-400'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {bn ? d.bn : d.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Multiplayer Room Options (Hidden in Quick Solo launch) */}
          {!quickSolo && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="room-name-input" className="text-xs font-semibold text-slate-200 block">
                  {bn ? 'রুমের নাম' : 'Room Name'}
                </label>
                <input
                  id="room-name-input"
                  type="text"
                  maxLength={80}
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={bn ? 'যেমন: রাতের আড্ডা ম্যাচ' : 'e.g. Weekend Match'}
                  className="w-full min-h-[44px] px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-200 block">
                  {bn ? 'রুমের গোপনীয়তা' : 'Room Visibility'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {visibilityOptions.map((opt) => {
                    const Icon = opt.icon;
                    const active = visibility === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVisibility(opt.id)}
                        className={`min-h-[64px] px-2.5 py-2 rounded-2xl border flex flex-col items-center justify-center gap-1 text-center transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500/12 border-emerald-500/60 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                        <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                        <span className="text-[10px] text-slate-500 leading-tight">{opt.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{bn ? 'খেলোয়াড় সংখ্যা' : 'Max Players'}</span>
                  </span>
                  <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                    {maxPlayers} {bn ? 'জন' : 'Seats'}
                  </span>
                </div>

                {playerPresets.length <= 8 ? (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {playerPresets.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxPlayers(n)}
                        className={`min-h-[40px] rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                          maxPlayers === n
                            ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type="number"
                    min={minAllowed}
                    max={maxAllowed}
                    value={maxPlayers}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (Number.isFinite(val)) {
                        setMaxPlayers(Math.max(minAllowed, Math.min(maxAllowed, val)));
                      }
                    }}
                    className="w-full min-h-[44px] px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                  />
                )}
              </div>

              {(!isRoyale || royaleMode === 'tactics') && (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{bn ? 'প্রতি চালের সময়সীমা' : 'Turn Timer'}</span>
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                    {TIMER_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTurnTimerSec(sec)}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition cursor-pointer font-mono ${
                          turnTimerSec === sec
                            ? 'bg-slate-800 text-emerald-400 border border-emerald-500/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {sec === 0 ? (bn ? 'সীমাহীন' : 'Off') : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Eye className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      {bn ? 'দর্শক অনুমতি (Spectators)' : 'Allow Spectators'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowSpectators}
                  onClick={() => setAllowSpectators((prev) => !prev)}
                  className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer ${
                    allowSpectators ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 bg-white rounded-full shadow transition-transform ${
                      allowSpectators ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </>
          )}

          {/* Live Summary & Launch CTA */}
          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[11px] text-slate-400 tabular-nums text-center sm:text-left truncate">
              {summaryText}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm whitespace-nowrap"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : quickSolo ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>
                  {quickSolo ? (bn ? 'খেলা শুরু করুন' : 'Start Match') : bn ? 'রুম খুলুন' : 'Create Room'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
