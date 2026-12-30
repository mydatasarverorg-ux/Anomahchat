import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  Edit3,
  Gamepad2,
  KeyRound,
  Loader2,
  Plus,
  Radio,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { isGameEngineReady, listRegisteredGameEngines } from '../../games/registry';
import { ensureBuiltInGamesRegistered } from '../../games/registerBuiltInGames';
import {
  deleteGameCatalogItem,
  deleteGameRoomByAdmin,
  saveGameCatalogItem,
  subscribeToAllGameRoomsForAdmin,
  subscribeToGameCatalog,
} from '../../services/gamingService';
import type {
  GameCatalogItem,
  GameCatalogStatus,
  GameCategory,
  GameRoom,
} from '../../types/gaming';

interface AdminGamingTabProps {
  language: string;
}

type AdminGamingSection = 'catalog' | 'rooms' | 'engines';

const CATEGORY_OPTIONS: Array<{ value: GameCategory; en: string; bn: string }> = [
  { value: 'board', en: 'Board', bn: 'বোর্ড' },
  { value: 'card', en: 'Card', bn: 'কার্ড' },
  { value: 'trivia', en: 'Trivia / Quiz', bn: 'কুইজ' },
  { value: 'puzzle', en: 'Puzzle', bn: 'পাজল' },
  { value: 'arcade', en: 'Arcade', bn: 'আর্কেড' },
  { value: 'strategy', en: 'Strategy', bn: 'স্ট্র্যাটেজি' },
];

const STATUS_OPTIONS: Array<{ value: GameCatalogStatus; en: string; bn: string }> = [
  { value: 'active', en: 'Active', bn: 'চালু' },
  { value: 'coming_soon', en: 'Coming Soon', bn: 'শীঘ্রই আসছে' },
  { value: 'maintenance', en: 'Maintenance', bn: 'মেইনটেন্যান্স' },
  { value: 'disabled', en: 'Disabled', bn: 'বন্ধ' },
];

interface DraftCatalogForm {
  id?: string;
  titleEn: string;
  titleBn: string;
  slug: string;
  engineKey: string;
  category: GameCategory;
  status: GameCatalogStatus;
  minPlayers: number;
  maxPlayers: number;
  accentColor: string;
  coverImageUrl: string;
  supportsSoloBot: boolean;
  supportsSpectators: boolean;
  sortOrder: number;
  descriptionEn: string;
  descriptionBn: string;
  createdAt?: string;
}

const EMPTY_FORM: DraftCatalogForm = {
  titleEn: '',
  titleBn: '',
  slug: '',
  engineKey: '',
  category: 'board',
  status: 'coming_soon',
  minPlayers: 2,
  maxPlayers: 4,
  accentColor: '#10b981',
  coverImageUrl: '',
  supportsSoloBot: false,
  supportsSpectators: true,
  sortOrder: 10,
  descriptionEn: '',
  descriptionBn: '',
};

export function AdminGamingTab({ language }: AdminGamingTabProps) {
  const bn = language === 'bn';
  const [section, setSection] = useState<AdminGamingSection>('catalog');
  const [catalog, setCatalog] = useState<GameCatalogItem[]>([]);
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<DraftCatalogForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteGameId, setConfirmDeleteGameId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  ensureBuiltInGamesRegistered();
  const registeredEngines = listRegisteredGameEngines();

  useEffect(() => {
    const unsubCatalog = subscribeToGameCatalog((items) => {
      setCatalog(items);
      setLoadingCatalog(false);
    });
    const unsubRooms = subscribeToAllGameRoomsForAdmin((items) => {
      setRooms(items);
      setLoadingRooms(false);
    });
    return () => {
      unsubCatalog();
      unsubRooms();
    };
  }, []);

  const openCreateForm = () => {
    setForm({ ...EMPTY_FORM, sortOrder: (catalog.length + 1) * 10 });
    setFormOpen(true);
    setNotice(null);
  };

  const openEditForm = (item: GameCatalogItem) => {
    setForm({
      id: item.id,
      titleEn: item.titleEn,
      titleBn: item.titleBn,
      slug: item.slug,
      engineKey: item.engineKey,
      category: item.category,
      status: item.status,
      minPlayers: item.minPlayers,
      maxPlayers: item.maxPlayers,
      accentColor: item.accentColor || '#10b981',
      coverImageUrl: item.coverImageUrl || '',
      supportsSoloBot: Boolean(item.supportsSoloBot),
      supportsSpectators: Boolean(item.supportsSpectators),
      sortOrder: Number(item.sortOrder || 0),
      descriptionEn: item.descriptionEn || '',
      descriptionBn: item.descriptionBn || '',
      createdAt: item.createdAt,
    });
    setFormOpen(true);
    setNotice(null);
  };

  const handleSaveGame = async (e: FormEvent) => {
    e.preventDefault();
    const titleEn = form.titleEn.trim();
    const engineKey = form.engineKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!titleEn || !engineKey) {
      setNotice({
        type: 'err',
        text: bn
          ? 'গেমের ইংরেজি নাম এবং engineKey আবশ্যিক।'
          : 'English title and engineKey are required.',
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      await saveGameCatalogItem({
        id: form.id,
        titleEn,
        titleBn: form.titleBn.trim() || titleEn,
        slug: form.slug.trim() || engineKey,
        engineKey,
        category: form.category,
        status: form.status,
        minPlayers: Math.max(1, Math.min(12, Number(form.minPlayers) || 2)),
        maxPlayers: Math.max(
          Math.max(1, Number(form.minPlayers) || 2),
          Math.min(12, Number(form.maxPlayers) || 4)
        ),
        accentColor: form.accentColor.trim() || '#10b981',
        coverImageUrl: form.coverImageUrl.trim(),
        supportsSoloBot: form.supportsSoloBot,
        supportsSpectators: form.supportsSpectators,
        sortOrder: Number(form.sortOrder) || 0,
        descriptionEn: form.descriptionEn.trim(),
        descriptionBn: form.descriptionBn.trim(),
        createdAt: form.createdAt,
      });
      setFormOpen(false);
      setNotice({
        type: 'ok',
        text: bn ? 'গেম ক্যাটালগে সংরক্ষিত হয়েছে!' : 'Game saved to catalog!',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save game.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGame = async (item: GameCatalogItem) => {
    setBusyId(item.id);
    setNotice(null);
    try {
      await deleteGameCatalogItem(item.id, item.titleEn);
      setConfirmDeleteGameId(null);
      setNotice({
        type: 'ok',
        text: bn ? `"${item.titleEn}" মুছে ফেলা হয়েছে।` : `Removed "${item.titleEn}".`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete game.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRoom = async (room: GameRoom) => {
    setBusyId(room.id);
    setNotice(null);
    try {
      await deleteGameRoomByAdmin(room);
      setConfirmDeleteRoomId(null);
      setNotice({
        type: 'ok',
        text: bn
          ? `রুম ${room.roomCode} বন্ধ ও মুছে ফেলা হয়েছে।`
          : `Room ${room.roomCode} closed and deleted.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete room.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const statusBadgeClass = (status: GameCatalogStatus) => {
    if (status === 'active') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    if (status === 'coming_soon') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    if (status === 'maintenance') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    return 'bg-slate-800 text-slate-400 border-slate-700';
  };

  const roomStatusLabel = (status: GameRoom['status']) => {
    if (status === 'waiting') return bn ? 'অপেক্ষমাণ' : 'Waiting';
    if (status === 'playing') return bn ? 'চলমান' : 'Playing';
    if (status === 'paused') return bn ? 'বিরতি' : 'Paused';
    if (status === 'finished') return bn ? 'সম্পন্ন' : 'Finished';
    return bn ? 'বাতিল' : 'Cancelled';
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-emerald-400" />
            <span>{bn ? 'গেমিং জোন ম্যানেজমেন্ট' : 'Gaming Zone Management'}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {bn
              ? 'গেম ক্যাটালগ স্লট তৈরি করুন, লাইভ রুম তদারকি করুন ও নিবন্ধিত ইঞ্জিন দেখুন।'
              : 'Manage game catalog slots, moderate live multiplayer rooms, and inspect registered engines.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{bn ? 'নতুন গেম স্লট যোগ করুন' : 'Add Game Slot'}</span>
        </button>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl">
          <div className="text-[11px] text-slate-400">{bn ? 'ক্যাটালগ গেম' : 'Catalog Games'}</div>
          <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {catalog.length}
          </div>
        </div>
        <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl">
          <div className="text-[11px] text-slate-400">{bn ? 'সক্রিয় রুম' : 'Live Rooms'}</div>
          <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {rooms.filter((r) => r.status === 'waiting' || r.status === 'playing' || r.status === 'paused').length}
          </div>
        </div>
        <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl">
          <div className="text-[11px] text-slate-400">{bn ? 'সংযুক্ত ইঞ্জিন' : 'Game Engines'}</div>
          <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {registeredEngines.length}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current/70 hover:text-current cursor-pointer shrink-0"
            aria-label={bn ? 'বন্ধ করুন' : 'Dismiss'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSection('catalog')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition ${
            section === 'catalog'
              ? 'bg-slate-800 border-emerald-500/50 text-white'
              : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>{bn ? 'গেম ক্যাটালগ' : 'Game Catalog'}</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">{catalog.length}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('rooms')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition ${
            section === 'rooms'
              ? 'bg-slate-800 border-emerald-500/50 text-white'
              : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{bn ? 'লাইভ রুম' : 'Live Rooms'}</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">{rooms.length}</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('engines')}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition ${
            section === 'engines'
              ? 'bg-slate-800 border-emerald-500/50 text-white'
              : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>{bn ? 'ইঞ্জিন রেজিস্ট্রি' : 'Engine Registry'}</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            {registeredEngines.length}
          </span>
        </button>
      </div>

      {/* Section: Catalog */}
      {section === 'catalog' && (
        <div className="space-y-3">
          {loadingCatalog ? (
            <div className="py-10 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{bn ? 'ক্যাটালগ লোড হচ্ছে...' : 'Loading catalog...'}</span>
            </div>
          ) : catalog.length === 0 ? (
            <div className="p-8 bg-slate-950/60 border border-slate-800 rounded-2xl text-center space-y-2.5">
              <Gamepad2 className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-white">
                {bn ? 'এখনো কোনো গেম যোগ করা হয়নি' : 'No games in catalog yet'}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {bn
                  ? 'গেমিং এনভায়রনমেন্ট প্রস্তুত আছে। নতুন গেম স্লট যোগ করতে উপরের বাটনে ক্লিক করুন অথবা প্রথমে কোন গেম ইঞ্জিন বানাতে চান সেটি নির্বাচন করুন।'
                  : 'The multiplayer environment is ready. Add a catalog slot now or wire up your first playable game engine.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {catalog.map((item) => {
                const engineReady = isGameEngineReady(item.engineKey);
                const confirming = confirmDeleteGameId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.accentColor || '#10b981' }}
                            />
                            <span className="truncate">{bn ? item.titleBn || item.titleEn : item.titleEn}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                            {item.engineKey} · {item.minPlayers}-{item.maxPlayers} {bn ? 'জন' : 'players'} ·{' '}
                            {item.category}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${statusBadgeClass(
                            item.status
                          )}`}
                        >
                          {STATUS_OPTIONS.find((s) => s.value === item.status)?.[bn ? 'bn' : 'en']}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span className={engineReady ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                          {engineReady
                            ? bn
                              ? 'ইঞ্জিন সংযুক্ত ও খেলার উপযোগী'
                              : 'Engine connected & playable'
                            : bn
                            ? 'ইঞ্জিন এখনো যুক্ত হয়নি'
                            : 'Awaiting engine plugin'}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">#{item.sortOrder}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGameId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                          >
                            {bn ? 'বাতিল' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleDeleteGame(item)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            {busyId === item.id && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{bn ? 'নিশ্চিত মুছুন' : 'Confirm'}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{bn ? 'এডিট' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGameId(item.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{bn ? 'মুছুন' : 'Delete'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Section: Live Rooms */}
      {section === 'rooms' && (
        <div className="space-y-2.5">
          {loadingRooms ? (
            <div className="py-10 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{bn ? 'রুম তালিকা লোড হচ্ছে...' : 'Loading rooms...'}</span>
            </div>
          ) : rooms.length === 0 ? (
            <div className="p-8 bg-slate-950/60 border border-slate-800 rounded-2xl text-center text-xs text-slate-400">
              {bn ? 'এই মুহূর্তে কোনো গেম রুম নেই।' : 'No game rooms exist right now.'}
            </div>
          ) : (
            rooms.map((room) => {
              const confirming = confirmDeleteRoomId === room.id;
              return (
                <div
                  key={room.id}
                  className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white truncate">{room.gameTitle}</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 text-emerald-300 font-mono text-[11px] font-bold">
                        <KeyRound className="w-3 h-3" />
                        {room.roomCode}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {roomStatusLabel(room.status)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
                      <span className="font-mono">{room.engineKey}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Users className="w-3 h-3" />
                        {room.playerIds.length}/{room.maxPlayers}
                      </span>
                      <span>·</span>
                      <span>{room.visibility}</span>
                      <span>·</span>
                      <span className="truncate">{bn ? `হোস্ট: ${room.hostName}` : `Host: ${room.hostName}`}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRoomId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                        >
                          {bn ? 'বাতিল' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === room.id}
                          onClick={() => handleDeleteRoom(room)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          {busyId === room.id && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{bn ? 'রুম মুছুন' : 'Confirm Close'}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoomId(room.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{bn ? 'বন্ধ করুন' : 'Force Close'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Section: Engines */}
      {section === 'engines' && (
        <div className="space-y-3">
          {registeredEngines.length === 0 ? (
            <div className="p-8 bg-slate-950/60 border border-slate-800 rounded-2xl text-center space-y-2">
              <Cpu className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-white">
                {bn ? 'এখনো কোনো গেম ইঞ্জিন প্লাগইন যুক্ত হয়নি' : '0 Game Engine Plugins Registered'}
              </div>
              <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                {bn
                  ? 'মাল্টিপ্লেয়ার লবি, ৬-অক্ষরের রুম কোড, ফ্রেন্ড ইনভাইট, রেডি চেক, লাইভ চ্যাট এবং ম্যাচ হিস্ট্রি সিস্টেম সম্পূর্ণ তৈরি আছে। আপনি যে গেমটি বানাতে চান সেটি বললে তার ইঞ্জিন প্লাগইন রেজিস্ট্রিতে যুক্ত করা হবে।'
                  : 'The multiplayer lobby, 6-character room codes, friend invites, ready checks, live chat, and match history are ready. Each playable game added later plugs directly into the registry by matching engineKey.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {registeredEngines.map((engine) => (
                <div
                  key={engine.engineKey}
                  className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1"
                >
                  <div className="text-sm font-bold text-white flex items-center justify-between gap-2">
                    <span>{bn ? engine.labelBn || engine.labelEn : engine.labelEn}</span>
                    <span className="text-[10px] font-mono text-emerald-400">{engine.engineKey}</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {engine.minPlayers}-{engine.maxPlayers} {bn ? 'জন' : 'players'} · {engine.category}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Catalog Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-emerald-400" />
                <span>
                  {form.id
                    ? bn
                      ? 'গেম স্লট সম্পাদনা'
                      : 'Edit Game Slot'
                    : bn
                    ? 'নতুন গেম স্লট তৈরি'
                    : 'Create Game Slot'}
                </span>
              </h4>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGame} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'নাম (English)*' : 'Title (English)*'}</span>
                  <input
                    type="text"
                    required
                    value={form.titleEn}
                    onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
                    placeholder="e.g. Tic-Tac-Toe"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'নাম (বাংলা)' : 'Title (Bengali)'}</span>
                  <input
                    type="text"
                    value={form.titleBn}
                    onChange={(e) => setForm((p) => ({ ...p, titleBn: e.target.value }))}
                    placeholder="যেমন: টিক-ট্যাক-টো"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">Engine Key*</span>
                  <input
                    type="text"
                    required
                    value={form.engineKey}
                    onChange={(e) => setForm((p) => ({ ...p, engineKey: e.target.value }))}
                    placeholder="e.g. tic_tac_toe"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">Slug</span>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                    placeholder="e.g. tic-tac-toe"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'ক্যাটাগরি' : 'Category'}</span>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as GameCategory }))}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {bn ? opt.bn : opt.en}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'স্ট্যাটাস' : 'Status'}</span>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value as GameCatalogStatus }))
                    }
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {bn ? opt.bn : opt.en}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'সর্বনিম্ন প্লেয়ার' : 'Min Players'}</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={form.minPlayers}
                    onChange={(e) => setForm((p) => ({ ...p, minPlayers: Number(e.target.value) || 2 }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'সর্বোচ্চ প্লেয়ার' : 'Max Players'}</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={form.maxPlayers}
                    onChange={(e) => setForm((p) => ({ ...p, maxPlayers: Number(e.target.value) || 4 }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-300 font-semibold">
                    {bn ? 'কভার ইমেজ URL (ঐচ্ছিক, HTTPS)' : 'Cover Image URL (Optional, HTTPS)'}
                  </span>
                  <input
                    type="url"
                    value={form.coverImageUrl}
                    onChange={(e) => setForm((p) => ({ ...p, coverImageUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-slate-300 font-semibold">{bn ? 'রঙ' : 'Color'}</span>
                    <input
                      type="text"
                      value={form.accentColor}
                      onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))}
                      className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300 font-semibold">{bn ? 'ক্রম' : 'Order'}</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={form.sortOrder}
                      onChange={(e) => setForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))}
                      className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'বিবরণ (English)' : 'Description (English)'}</span>
                  <textarea
                    rows={2}
                    value={form.descriptionEn}
                    onChange={(e) => setForm((p) => ({ ...p, descriptionEn: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white resize-none focus:outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300 font-semibold">{bn ? 'বিবরণ (বাংলা)' : 'Description (Bengali)'}</span>
                  <textarea
                    rows={2}
                    value={form.descriptionBn}
                    onChange={(e) => setForm((p) => ({ ...p, descriptionBn: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white resize-none focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.supportsSpectators}
                    onChange={(e) => setForm((p) => ({ ...p, supportsSpectators: e.target.checked }))}
                    className="accent-emerald-500"
                  />
                  <span>{bn ? 'দর্শক অনুমতি (Spectators)' : 'Allow Spectators'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.supportsSoloBot}
                    onChange={(e) => setForm((p) => ({ ...p, supportsSoloBot: e.target.checked }))}
                    className="accent-emerald-500"
                  />
                  <span>{bn ? 'সোলো / বট মোড' : 'Solo / Bot Support'}</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  {bn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{bn ? 'সংরক্ষণ করুন' : 'Save Game'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
