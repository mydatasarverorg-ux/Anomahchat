import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Gamepad2,
  Globe,
  History,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  Radio,
  Search,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import gamingHeroImg from '../assets/gaming_hub_hero.jpg';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { isGameEngineReady } from '../games/registry';
import { BUILT_IN_GAME_CATALOG, ensureBuiltInGamesRegistered } from '../games/registerBuiltInGames';
import { playGameSound } from '../games/soundFx';
import {
  computePlayerGameStats,
  createGameRoom,
  joinGameRoom,
  resolveRoomByCode,
  respondToGameInvite,
  startGameMatch,
  subscribeToGameCatalog,
  subscribeToGameRoom,
  subscribeToMyGameHistory,
  subscribeToMyGameRooms,
  subscribeToPublicGameRooms,
} from '../services/gamingService';
import { generateInitialAvatarDataUrl } from '../utils/avatarUtils';
import type { Friendship, UserProfile } from '../types/chat';
import type {
  GameCatalogItem,
  GameCategory,
  GameInvite,
  GameResultRecord,
  GameRoom,
} from '../types/gaming';
import { CreateRoomModal } from './gaming/CreateRoomModal';
import { GameArena } from './gaming/GameArena';

interface GamingWorkspaceProps {
  currentUser: UserProfile;
  friendships: Friendship[];
  pendingInvites: GameInvite[];
  onCloseMobile?: () => void;
  initialRoomId?: string | null;
  onClearInitialRoom?: () => void;
}

type HubTab = 'catalog' | 'rooms' | 'history';

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

export function GamingWorkspace({
  currentUser,
  friendships,
  pendingInvites,
  onCloseMobile,
  initialRoomId,
  onClearInitialRoom,
}: GamingWorkspaceProps) {
  const { language } = useLanguage();
  const { features } = usePlatform();
  const bn = language === 'bn';

  const [hubTab, setHubTab] = useState<HubTab>('catalog');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GameCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [catalog, setCatalog] = useState<GameCatalogItem[]>([]);
  const [publicRooms, setPublicRooms] = useState<GameRoom[]>([]);
  const [myRooms, setMyRooms] = useState<GameRoom[]>([]);
  const [history, setHistory] = useState<GameResultRecord[]>([]);

  const [activeRoomId, setActiveRoomId] = useState<string | null>(initialRoomId || null);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [createTargetGame, setCreateTargetGame] = useState<GameCatalogItem | null | undefined>(
    undefined
  );
  const [createQuickSolo, setCreateQuickSolo] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joiningBusy, setJoiningBusy] = useState(false);
  const [hubError, setHubError] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (initialRoomId) {
      setActiveRoomId(initialRoomId);
      onClearInitialRoom?.();
    }
  }, [initialRoomId, onClearInitialRoom]);

  useEffect(() => subscribeToGameCatalog(setCatalog), []);
  useEffect(() => subscribeToPublicGameRooms(setPublicRooms), []);
  useEffect(() => subscribeToMyGameRooms(currentUser.userId, setMyRooms), [currentUser.userId]);
  useEffect(() => subscribeToMyGameHistory(currentUser.userId, setHistory), [currentUser.userId]);

  useEffect(() => {
    if (!activeRoomId) {
      setActiveRoom(null);
      return;
    }
    return subscribeToGameRoom(activeRoomId, (room) => {
      if (!room) {
        setActiveRoom(null);
        setActiveRoomId(null);
      } else {
        setActiveRoom(room);
      }
    });
  }, [activeRoomId]);

  const stats = useMemo(
    () => computePlayerGameStats(history, currentUser.userId),
    [history, currentUser.userId]
  );

  ensureBuiltInGamesRegistered();

  const mergedCatalog = useMemo(() => {
    const byEngine = new Map<string, GameCatalogItem>();
    for (const item of BUILT_IN_GAME_CATALOG) {
      byEngine.set(item.engineKey.toLowerCase(), item);
    }
    for (const remote of catalog) {
      const key = remote.engineKey.toLowerCase();
      const builtIn = byEngine.get(key);
      if (builtIn) {
        byEngine.set(key, {
          ...builtIn,
          ...remote,
          coverImageUrl: remote.coverImageUrl || builtIn.coverImageUrl,
        });
      } else {
        byEngine.set(key, remote);
      }
    }
    return Array.from(byEngine.values()).sort((a, b) =>
      a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.titleEn.localeCompare(b.titleEn)
    );
  }, [catalog]);

  const publishedCatalog = useMemo(
    () =>
      mergedCatalog.filter(
        (g) =>
          g.status !== 'disabled' &&
          g.engineKey !== 'mini_royale_2d' &&
          g.engineKey !== 'zone_tactics_br'
      ),
    [mergedCatalog]
  );

  const handleQuickSoloPlay = async (game: GameCatalogItem) => {
    if (joiningBusy) return;
    if (game.engineKey === 'anomah_royale') {
      setJoiningBusy(true);
      setHubError(null);
      try {
        const room = await createGameRoom({
          host: currentUser,
          game,
          customTitle: bn ? 'Anomah Royale · সোলো লবি' : 'Anomah Royale · Solo Lobby',
          visibility: 'private',
          minPlayers: 1,
          maxPlayers: 1,
          settings: {
            isRanked: false,
            turnTimerSec: 0,
            allowSpectators: false,
            royaleMode: 'blitz',
            royaleView: '3d',
            teamFormat: 'ffa',
            mapId: 'valley',
            routeId: 'center',
            botCount: 5,
            botDifficulty: 'normal',
          },
        });
        setActiveRoomId(room.id);
        playGameSound('join', features.allowInAppSounds);
      } catch (err) {
        setHubError(
          err instanceof Error
            ? err.message
            : bn
            ? 'গেম লবি খোলা যায়নি।'
            : 'Could not open game lobby.'
        );
      } finally {
        setJoiningBusy(false);
      }
      return;
    }
    setJoiningBusy(true);
    setHubError(null);
    try {
      const room = await createGameRoom({
        host: currentUser,
        game,
        customTitle: `${bn ? game.titleBn || game.titleEn : game.titleEn} · Solo`,
        visibility: 'private',
        minPlayers: 1,
        maxPlayers: Math.min(game.maxPlayers, 4),
        settings: {
          isRanked: false,
          turnTimerSec: 0,
          allowSpectators: false,
        },
      });
      await startGameMatch(room);
      setActiveRoomId(room.id);
      playGameSound('start', features.allowInAppSounds);
    } catch (err) {
      setHubError(
        err instanceof Error
          ? err.message
          : bn
          ? 'সোলো ম্যাচ শুরু করা যায়নি।'
          : 'Could not launch solo match.'
      );
    } finally {
      setJoiningBusy(false);
    }
  };

  const visibleCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedCatalog.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (q) {
        const hay = `${g.titleEn} ${g.titleBn} ${g.descriptionEn} ${g.descriptionBn} ${g.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publishedCatalog, categoryFilter, searchQuery]);

  const availableCategories = useMemo(() => {
    const set = new Set<GameCategory>();
    publishedCatalog.forEach((g) => set.add(g.category));
    return ['all', ...Array.from(set)] as Array<'all' | GameCategory>;
  }, [publishedCatalog]);

  const activeMyRooms = useMemo(
    () => myRooms.filter((r) => r.status === 'waiting' || r.status === 'playing' || r.status === 'paused'),
    [myRooms]
  );

  const openPublicRooms = useMemo(
    () => publicRooms.filter((r) => !activeMyRooms.some((m) => m.id === r.id)),
    [publicRooms, activeMyRooms]
  );

  const totalLiveRooms = activeMyRooms.length + openPublicRooms.length;

  const myAvatar =
    currentUser.photoURL ||
    generateInitialAvatarDataUrl(currentUser.displayName || currentUser.email || 'P', {
      seed: currentUser.userId,
    });

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length !== 6 || joiningBusy) return;
    setJoiningBusy(true);
    setHubError(null);
    try {
      const room = await resolveRoomByCode(cleaned);
      if (!room) {
        setHubError(
          bn
            ? `কোড #${cleaned} দিয়ে কোনো সক্রিয় রুম পাওয়া যায়নি।`
            : `No active room found for code #${cleaned}.`
        );
        return;
      }
      if (!room.playerIds.includes(currentUser.userId)) {
        await joinGameRoom(room.id, currentUser);
      }
      setJoinCode('');
      setActiveRoomId(room.id);
      playGameSound('join', features.allowInAppSounds);
    } catch (err) {
      setHubError(
        err instanceof Error
          ? err.message
          : bn
          ? 'রুমে যোগ দেওয়া যায়নি।'
          : 'Could not join that room.'
      );
    } finally {
      setJoiningBusy(false);
    }
  };

  const handleJoinRoom = async (room: GameRoom) => {
    setJoiningBusy(true);
    setHubError(null);
    try {
      if (!room.playerIds.includes(currentUser.userId)) {
        await joinGameRoom(room.id, currentUser);
      }
      setActiveRoomId(room.id);
      playGameSound('join', features.allowInAppSounds);
    } catch (err) {
      setHubError(
        err instanceof Error
          ? err.message
          : bn
          ? 'রুমে যোগ দেওয়া যায়নি।'
          : 'Could not join this room.'
      );
    } finally {
      setJoiningBusy(false);
    }
  };

  const handleInviteDecision = async (invite: GameInvite, decision: 'accepted' | 'declined') => {
    setInviteBusyId(invite.id);
    setHubError(null);
    try {
      const joined = await respondToGameInvite(invite, decision, currentUser);
      if (decision === 'accepted' && joined) {
        setActiveRoomId(joined.id);
        playGameSound('join', features.allowInAppSounds);
      }
    } catch (err) {
      setHubError(
        err instanceof Error
          ? err.message
          : bn
          ? 'ইনভাইট গ্রহণ করা যায়নি।'
          : 'Could not respond to invite.'
      );
    } finally {
      setInviteBusyId(null);
    }
  };

  const categoryLabel = (cat: GameCategory | 'all') => {
    switch (cat) {
      case 'board':
        return bn ? 'বোর্ড' : 'Board';
      case 'card':
        return bn ? 'কার্ড' : 'Card';
      case 'trivia':
        return bn ? 'কুইজ' : 'Trivia';
      case 'puzzle':
        return bn ? 'পাজল' : 'Puzzle';
      case 'arcade':
        return bn ? 'আর্কেড' : 'Arcade';
      case 'strategy':
        return bn ? 'স্ট্র্যাটেজি' : 'Strategy';
      default:
        return bn ? 'সব গেম' : 'All Games';
    }
  };

  const roomStatusLabel = (status: GameRoom['status']) => {
    if (status === 'waiting') return bn ? 'অপেক্ষমাণ' : 'Waiting';
    if (status === 'playing') return bn ? 'খেলা চলছে' : 'In Match';
    if (status === 'paused') return bn ? 'বিরতি' : 'Paused';
    if (status === 'finished') return bn ? 'সমাপ্ত' : 'Finished';
    return bn ? 'বন্ধ' : 'Closed';
  };

  const visibilityIcon = (visibility: GameRoom['visibility']) => {
    if (visibility === 'private') return <Lock className="w-3 h-3" />;
    if (visibility === 'friends') return <Users className="w-3 h-3" />;
    return <Globe className="w-3 h-3" />;
  };

  const byGameEntries = useMemo(() => Object.entries(stats.byGame || {}), [stats.byGame]);

  if (activeRoomId && activeRoom) {
    return (
      <GameArena
        room={activeRoom}
        currentUser={currentUser}
        friendships={friendships}
        language={language}
        soundAllowed={features.allowInAppSounds}
        onExitArena={() => setActiveRoomId(null)}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-y-auto">
      {/* Top Bar (Clean, Unified Desktop + Mobile) */}
      <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden min-h-[38px] min-w-[38px] rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label={bn ? 'ফিরুন' : 'Back'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 hidden sm:flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate leading-tight">
              {bn ? 'গেমিং জোন' : 'Gaming Zone'}
            </h1>
            <p className="text-[11px] text-slate-400 tabular-nums hidden sm:block leading-tight">
              {totalLiveRooms} {bn ? 'টি লাইভ রুম' : 'live rooms'} · {publishedCatalog.length}{' '}
              {bn ? 'টি গেম' : 'games'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateQuickSolo(false);
            setCreateTargetGame(null);
          }}
          className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{bn ? 'রুম তৈরি করুন' : 'Create Room'}</span>
        </button>
      </header>

      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
        {/* Clean Editorial Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-slate-900 border border-slate-800">
          <img
            src={gamingHeroImg}
            alt={bn ? 'Anomah গেমিং জোন' : 'Anomah Gaming Zone'}
            referrerPolicy="no-referrer"
            className="w-full h-44 sm:h-52 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/65 to-slate-950/20 flex items-end sm:items-center p-5 sm:p-8">
            <div className="max-w-lg space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                <Radio className="w-3.5 h-3.5" />
                <span>{bn ? 'মাল্টিপ্লেয়ার অ্যারেনা' : 'Multiplayer Arena'}</span>
              </div>
              <h2 className="text-xl sm:text-3xl font-bold text-white tracking-tight text-balance leading-tight">
                {bn ? 'বন্ধুদের সাথে রিয়েল-টাইমে খেলুন' : 'Play Live With Friends'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md">
                {bn
                  ? 'এক ক্লিকে রুম খুলুন, ৬-অক্ষরের কোড শেয়ার করুন এবং খেলার সময়ই লাইভ চ্যাট করুন।'
                  : 'Host a room in seconds, share a 6-character code, and chat live inside every match.'}
              </p>
            </div>
          </div>
        </section>

        {/* Structured Quick Action Dock: Join by Code + Player Snapshot */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Quick Join Card */}
          <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{bn ? 'রুম কোড দিয়ে যোগ দিন' : 'Join With Room Code'}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {bn
                    ? 'বন্ধুর পাঠানো ৬-অক্ষরের কোড লিখে সরাসরি রুমে প্রবেশ করুন।'
                    : 'Enter a friend’s 6-character room code to jump straight into their lobby.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleJoinByCode} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                }
                placeholder="A7K9M2"
                aria-label={bn ? '৬-অক্ষরের রুম কোড' : '6-character room code'}
                className="flex-1 min-h-[46px] px-4 bg-slate-950 border border-slate-700 rounded-xl text-base font-mono font-bold tracking-[0.3em] text-center sm:text-left uppercase text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition"
              />
              <button
                type="submit"
                disabled={joinCode.length !== 6 || joiningBusy}
                className="min-h-[46px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {joiningBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>{bn ? 'রুমে ঢুকুন' : 'Join Room'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Player Snapshot Card */}
          <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={myAvatar}
                  alt={currentUser.displayName || 'Player'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-slate-700 bg-slate-800 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {currentUser.displayName || (bn ? 'খেলোয়াড়' : 'Player')}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {activeMyRooms.length > 0
                      ? bn
                        ? `${activeMyRooms.length}টি সক্রিয় রুমে আছেন`
                        : `In ${activeMyRooms.length} active room${activeMyRooms.length > 1 ? 's' : ''}`
                      : bn
                      ? 'খেলার জন্য প্রস্তুত'
                      : 'Ready for a match'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHubTab('history')}
                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {bn ? 'সব রেকর্ড' : 'View Stats'}
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-950/60 border border-slate-800 rounded-xl py-2.5">
              <div className="px-2 text-center">
                <div className="text-base font-bold text-white font-mono tabular-nums">
                  {stats.totalMatches}
                </div>
                <div className="text-[10px] text-slate-400">{bn ? 'ম্যাচ' : 'Matches'}</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-base font-bold text-emerald-400 font-mono tabular-nums">
                  {stats.wins}
                </div>
                <div className="text-[10px] text-slate-400">{bn ? 'জয়' : 'Wins'}</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-base font-bold text-white font-mono tabular-nums">
                  {stats.winRate}%
                </div>
                <div className="text-[10px] text-slate-400">{bn ? 'উইন রেট' : 'Win Rate'}</div>
              </div>
            </div>
          </div>
        </section>

        {hubError && (
          <div className="px-4 py-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{hubError}</span>
            <button
              type="button"
              onClick={() => setHubError(null)}
              className="text-rose-300 hover:text-white cursor-pointer shrink-0"
              aria-label={bn ? 'বন্ধ করুন' : 'Dismiss'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Incoming Live Invitations */}
        {pendingInvites.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{bn ? 'আগত গেম ইনভাইট' : 'Incoming Invitations'}</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  ({pendingInvites.length})
                </span>
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingInvites.map((inv) => {
                const invAvatar =
                  inv.senderPhoto ||
                  generateInitialAvatarDataUrl(inv.senderName || 'F', { seed: inv.senderUid });
                return (
                  <div
                    key={inv.id}
                    className="p-3.5 rounded-2xl bg-slate-900 border border-emerald-500/40 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={invAvatar}
                        alt={inv.senderName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{inv.gameTitle}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                          {inv.senderName} ·{' '}
                          <span className="font-mono text-emerald-400">#{inv.roomCode}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={inviteBusyId === inv.id}
                        onClick={() => handleInviteDecision(inv, 'accepted')}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{bn ? 'যোগ দিন' : 'Join'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={inviteBusyId === inv.id}
                        onClick={() => handleInviteDecision(inv, 'declined')}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                        aria-label={bn ? 'বাতিল করুন' : 'Decline'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Continue Playing Strip (Visible right away if user is in a live room) */}
        {activeMyRooms.length > 0 && hubTab !== 'rooms' && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-200">
              {bn ? 'আপনার চলমান রুম' : 'Continue Playing'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeMyRooms.map((room) => (
                <div
                  key={room.id}
                  className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/35 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <span className="text-sm font-bold text-white truncate">{room.gameTitle}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 tabular-nums flex-wrap">
                      <span className="font-mono text-emerald-400">#{room.roomCode}</span>
                      <span>·</span>
                      <span>{roomStatusLabel(room.status)}</span>
                      <span>·</span>
                      <span>
                        {room.playerIds.length}/{room.maxPlayers} {bn ? 'জন' : 'Players'}
                      </span>
                      {room.settings?.teamFormat === 'team_vs_team' && (
                        <>
                          <span>·</span>
                          <span className="text-sky-400 font-semibold">
                            {bn ? '২ দল লড়াই' : 'Team Battle'}
                          </span>
                        </>
                      )}
                      {room.settings?.teamFormat === 'squad_vs_bots' && (
                        <>
                          <span>·</span>
                          <span className="text-sky-400 font-semibold">
                            {bn ? 'স্কোয়াড বনাম AI' : 'Squad vs AI'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveRoomId(room.id)}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {bn ? 'রুমে ফিরুন' : 'Rejoin'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Primary Section Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            {(
              [
                { id: 'catalog', icon: Gamepad2, label: bn ? 'গেমস' : 'Games', count: publishedCatalog.length },
                { id: 'rooms', icon: Users, label: bn ? 'লাইভ রুম' : 'Live Rooms', count: totalLiveRooms },
                { id: 'history', icon: History, label: bn ? 'হিস্ট্রি' : 'History', count: history.length },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = hubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHubTab(tab.id)}
                  className={`min-h-[40px] px-3 sm:px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      className={`font-mono tabular-nums text-[10px] ${
                        active ? 'text-white/85' : 'text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {hubTab === 'catalog' && publishedCatalog.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bn ? 'গেম খুঁজুন...' : 'Search games...'}
                className="w-full min-h-[40px] pl-9 pr-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}
        </div>

        {/* TAB 1: GAMES CATALOG */}
        {hubTab === 'catalog' && (
          <section className="space-y-5">
            {publishedCatalog.length === 0 ? (
              <div className="space-y-4">
                {/* Clean Player-Facing Ready Banner */}
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex items-start gap-4 max-w-xl">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                      <Gamepad2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-white">
                        {bn ? 'গেম ক্যাটালগ এখনো খালি আছে' : 'Games Coming Soon'}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {bn
                          ? 'মাল্টিপ্লেয়ার রুম, ৬-অক্ষরের কোড, ইনভাইট ও লাইভ চ্যাট সিস্টেম পুরোপুরি চালু আছে। নতুন গেম যুক্ত হলে সেগুলো এখানে দেখাবে—চাইলে এখনই একটি ওপেন লবি খুলে টেস্ট করতে পারেন।'
                          : 'Multiplayer rooms, 6-character codes, friend invites, and live chat are live. Published games will appear right here—meanwhile, feel free to launch an open lobby.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateTargetGame(null)}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{bn ? 'ওপেন রুম খুলুন' : 'Open Lobby'}</span>
                  </button>
                </div>

                {/* Clear 3-Step Visual Guide */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    {
                      step: '01',
                      icon: Plus,
                      title: bn ? 'রুম তৈরি করুন' : 'Create a Room',
                      desc: bn
                        ? 'পাবলিক, বন্ধু বা প্রাইভেট রুম খুলে প্লেয়ার সংখ্যা ও টাইমার ঠিক করুন।'
                        : 'Pick visibility, seats, and turn timer to generate your unique 6-character code.',
                    },
                    {
                      step: '02',
                      icon: UserPlus,
                      title: bn ? 'বন্ধুদের ডাকুন' : 'Invite Friends',
                      desc: bn
                        ? 'সরাসরি ইনভাইট পাঠান অথবা ৬-অক্ষরের কোড কপি করে শেয়ার করুন।'
                        : 'Send one-tap invites or share your code so friends can join instantly.',
                    },
                    {
                      step: '03',
                      icon: MessageSquare,
                      title: bn ? 'খেলুন ও চ্যাট করুন' : 'Play & Chat Live',
                      desc: bn
                        ? 'সবাই রেডি হলে ম্যাচ শুরু করুন, লাইভ চ্যাট করুন এবং স্কোর সংরক্ষণ করুন।'
                        : 'Ready up, chat in real time inside the arena, and record every match result.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.step}
                        className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="w-9 h-9 rounded-xl bg-slate-800 text-emerald-400 flex items-center justify-center">
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-600">
                            {item.step}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white">{item.title}</div>
                        <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {availableCategories.length > 2 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {availableCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer border ${
                          categoryFilter === cat
                            ? 'bg-slate-800 text-white border-emerald-500/50'
                            : 'bg-slate-900 text-slate-400 hover:text-white border-slate-800'
                        }`}
                      >
                        {categoryLabel(cat)}
                      </button>
                    ))}
                  </div>
                )}

                {visibleCatalog.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 py-10 px-4 text-center text-xs text-slate-400">
                    {bn ? 'আপনার সার্চ অনুযায়ী কোনো গেম পাওয়া যায়নি।' : 'No games match your search.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleCatalog.map((game) => {
                      const ready = isGameEngineReady(game.engineKey);
                      const canCreate = game.status === 'active' || game.status === 'coming_soon';
                      return (
                        <article
                          key={game.id}
                          className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col justify-between transition hover:border-slate-700"
                        >
                          <div>
                            <div className="relative h-36 bg-slate-950 flex items-center justify-center overflow-hidden border-b border-slate-800/80">
                              {game.coverImageUrl ? (
                                <img
                                  src={game.coverImageUrl}
                                  alt={bn ? game.titleBn || game.titleEn : game.titleEn}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                                  <Gamepad2
                                    className="w-7 h-7"
                                    style={{ color: game.accentColor || '#10b981' }}
                                  />
                                </div>
                              )}
                            </div>
                            <div className="p-4 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-bold text-white truncate">
                                  {bn ? game.titleBn || game.titleEn : game.titleEn}
                                </h3>
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    game.status === 'maintenance'
                                      ? 'bg-amber-400'
                                      : ready
                                      ? 'bg-emerald-400'
                                      : 'bg-sky-400'
                                  }`}
                                  title={ready ? 'Playable' : 'Coming Soon'}
                                />
                              </div>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                {categoryLabel(game.category)} · {game.minPlayers}–
                                {game.engineKey === 'anomah_royale'
                                  ? Math.max(game.maxPlayers, 10)
                                  : game.maxPlayers}{' '}
                                {bn ? 'জন' : 'Players'} ·{' '}
                                {game.status === 'maintenance'
                                  ? bn
                                    ? 'রক্ষণাবেক্ষণ'
                                    : 'Maintenance'
                                  : ready
                                  ? bn
                                    ? 'খেলার জন্য প্রস্তুত'
                                    : 'Ready to play'
                                  : bn
                                  ? 'শীঘ্রই আসছে'
                                  : 'Coming Soon'}
                              </p>
                              {(bn ? game.descriptionBn || game.descriptionEn : game.descriptionEn) && (
                                <p className="text-xs text-slate-400 line-clamp-2 pt-1 leading-relaxed">
                                  {bn ? game.descriptionBn || game.descriptionEn : game.descriptionEn}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="px-4 pb-4 flex items-center gap-2">
                            {ready && game.supportsSoloBot && game.status === 'active' && (
                              <button
                                type="button"
                                disabled={joiningBusy}
                                onClick={() => void handleQuickSoloPlay(game)}
                                className="flex-1 min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                              >
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                                <span>{bn ? 'একা (AI)' : 'Solo'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!canCreate}
                              onClick={() => {
                                setCreateQuickSolo(false);
                                setCreateTargetGame(game);
                              }}
                              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                ready && game.supportsSoloBot && game.status === 'active'
                                  ? 'flex-1 bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                  : 'w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white'
                              }`}
                            >
                              {ready && game.supportsSoloBot && game.status === 'active' && (
                                <Users className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {game.status === 'maintenance'
                                  ? bn
                                    ? 'বন্ধ আছে'
                                    : 'Unavailable'
                                  : ready && game.supportsSoloBot && game.status === 'active'
                                  ? bn
                                    ? 'দল / ২ দল লড়াই'
                                    : 'Squad / Teams'
                                  : bn
                                  ? 'রুম তৈরি করুন'
                                  : 'Create Room'}
                              </span>
                              {canCreate && !(ready && game.supportsSoloBot && game.status === 'active') && (
                                <ArrowRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 2: LIVE ROOMS */}
        {hubTab === 'rooms' && (
          <section className="space-y-6">
            {activeMyRooms.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-200">
                  {bn ? 'আপনার চলমান রুম' : 'Your Active Rooms'} ({activeMyRooms.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeMyRooms.map((room) => {
                    const fillPct = Math.min(
                      100,
                      Math.round((room.playerIds.length / Math.max(1, room.maxPlayers)) * 100)
                    );
                    return (
                      <div
                        key={room.id}
                        className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/40 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                              <span className="truncate">{room.gameTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                              <span className="font-mono font-semibold text-emerald-400">
                                #{room.roomCode}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                {visibilityIcon(room.visibility)}
                                {roomStatusLabel(room.status)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveRoomId(room.id)}
                            className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {bn ? 'রুমে ফিরুন' : 'Rejoin'}
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                            <span>{bn ? 'খেলোয়াড় আসন' : 'Seats filled'}</span>
                            <span className="font-mono text-white">
                              {room.playerIds.length}/{room.maxPlayers}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-200">
                  {bn ? 'পাবলিক লাইভ রুম' : 'Public Lobbies'} ({openPublicRooms.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateTargetGame(null)}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{bn ? 'নতুন রুম' : 'Host Room'}</span>
                </button>
              </div>

              {openPublicRooms.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 py-12 px-4 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-white">
                      {bn ? 'কোনো পাবলিক রুম খোলা নেই' : 'No open public rooms right now'}
                    </div>
                    <p className="text-xs text-slate-400">
                      {bn
                        ? 'প্রথম রুমটি তৈরি করুন অথবা প্রাইভেট রুম কোড দিয়ে যোগ দিন।'
                        : 'Host the first lobby or join a friend’s private room with their code.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateTargetGame(null)}
                    className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{bn ? 'নতুন রুম খুলুন' : 'Create Room'}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {openPublicRooms.map((room) => {
                    const isFull = room.playerIds.length >= room.maxPlayers;
                    const joinable = room.status === 'waiting' && !isFull;
                    const fillPct = Math.min(
                      100,
                      Math.round((room.playerIds.length / Math.max(1, room.maxPlayers)) * 100)
                    );
                    return (
                      <div
                        key={room.id}
                        className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">
                              {room.gameTitle}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                              <span className="truncate">{room.hostName}</span>
                              <span>·</span>
                              <span className="font-mono text-emerald-400">#{room.roomCode}</span>
                              <span>·</span>
                              <span>{roomStatusLabel(room.status)}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!joinable || joiningBusy}
                            onClick={() => handleJoinRoom(room)}
                            className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {joinable
                              ? bn
                                ? 'যোগ দিন'
                                : 'Join'
                              : isFull
                              ? bn
                                ? 'পূর্ণ'
                                : 'Full'
                              : bn
                              ? 'চলছে'
                              : 'Live'}
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                            <span>{bn ? 'আসন' : 'Seats'}</span>
                            <span className="font-mono text-slate-200">
                              {room.playerIds.length}/{room.maxPlayers}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isFull ? 'bg-slate-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: HISTORY & STATS */}
        {hubTab === 'history' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: bn ? 'মোট ম্যাচ' : 'Matches', val: stats.totalMatches, accent: false },
                { label: bn ? 'জয়' : 'Wins', val: stats.wins, accent: true },
                { label: bn ? 'জয়ের হার' : 'Win Rate', val: `${stats.winRate}%`, accent: false },
                { label: bn ? 'মোট পয়েন্ট' : 'Total Points', val: stats.totalPoints, accent: false },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1"
                >
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      stat.accent ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {stat.val}
                  </div>
                </div>
              ))}
            </div>

            {byGameEntries.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-200">
                  {bn ? 'গেম অনুযায়ী পরিসংখ্যান' : 'By Game Breakdown'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {byGameEntries.map(([gameId, info]) => (
                    <div
                      key={gameId}
                      className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{info.gameTitle}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          {info.played} {bn ? 'ম্যাচ' : 'played'} · {info.wins}{' '}
                          {bn ? 'জয়' : 'wins'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                          {info.bestScore}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {bn ? 'সেরা স্কোর' : 'Best'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-200">
                {bn ? 'সাম্প্রতিক ম্যাচসমূহ' : 'Recent Matches'}
              </h3>
              {history.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 py-12 px-4 text-center space-y-2">
                  <Trophy className="w-7 h-7 text-slate-600 mx-auto" />
                  <div className="text-sm font-semibold text-white">
                    {bn ? 'এখনো কোনো ম্যাচ রেকর্ড নেই' : 'No completed matches yet'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {bn
                      ? 'যেকোনো ম্যাচ শেষ হলে আপনার জয়, পরাজয় ও স্কোর স্বয়ংক্রিয়ভাবে এখানে সংরক্ষিত হবে।'
                      : 'Finish a match with friends and your score and results will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl overflow-hidden bg-slate-900">
                  {history.map((rec) => {
                    const won = rec.winnerUid === currentUser.userId;
                    const draw = !rec.winnerUid;
                    const myScore = rec.scores?.[currentUser.userId] ?? 0;
                    return (
                      <div
                        key={rec.id}
                        className="px-4 py-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              won
                                ? 'bg-amber-500/15 text-amber-400'
                                : draw
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{rec.gameTitle}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 tabular-nums flex-wrap">
                              <span
                                className={
                                  won
                                    ? 'text-emerald-400 font-semibold'
                                    : draw
                                    ? 'text-slate-400'
                                    : 'text-rose-300'
                                }
                              >
                                {won
                                  ? bn
                                    ? 'বিজয়ী'
                                    : 'Victory'
                                  : draw
                                  ? bn
                                    ? 'ড্র'
                                    : 'Draw'
                                  : rec.winnerName
                                  ? `${bn ? 'জয়ী:' : 'Winner:'} ${rec.winnerName}`
                                  : bn
                                  ? 'পরাজয়'
                                  : 'Defeat'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDuration(rec.durationSec)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                          {myScore} {bn ? 'পয়েন্ট' : 'pts'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {createTargetGame !== undefined && (
        <CreateRoomModal
          currentUser={currentUser}
          game={createTargetGame}
          language={language}
          quickSolo={createQuickSolo}
          onClose={() => {
            setCreateTargetGame(undefined);
            setCreateQuickSolo(false);
          }}
          onCreated={(room) => {
            const wasSolo = createQuickSolo;
            setCreateTargetGame(undefined);
            setCreateQuickSolo(false);
            setActiveRoomId(room.id);
            playGameSound(wasSolo ? 'start' : 'join', features.allowInAppSounds);
          }}
        />
      )}
    </div>
  );
}
