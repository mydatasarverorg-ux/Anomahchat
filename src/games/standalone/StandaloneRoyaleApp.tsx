import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  Copy,
  Crosshair,
  Gamepad2,
  Globe,
  Loader2,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Shield,
  Skull,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { GameRoom, GameRoomSettings, GameTeamId } from '../../types/gaming';
import { AnomahRoyaleGame } from '../anomahRoyale/AnomahRoyaleGame';
import { AnomahRoyaleLobby } from '../miniRoyale3d/AnomahRoyaleLobby';
import { ROYALE_MAPS } from '../anomahRoyale/maps';
import { loadPlayerLoadout } from '../miniRoyale3d/loadoutAndSettings';
import { playGameSound } from '../soundFx';
import { enterGameLandscape, exitGameLandscape } from '../../utils/screenOrientation';
import {
  loadStandaloneProfile,
  recordStandaloneMatchStats,
  saveStandaloneProfile,
  toGameUserProfile,
  type StandalonePlayerProfile,
} from './localProfile';
import {
  StandaloneLanSession,
  buildLanQrPayload,
  connectToLanHostSession,
  createStandaloneRoyaleRoom,
  discoverNearbyLanRooms,
  isNativeLanAvailable,
  parseLanQrPayload,
  readLanNetworkInfo,
  type DiscoveredLanRoom,
} from './lanTransport';

const LANG_STORAGE_KEY = 'anomah_royale_standalone_lang_v1';

export default function StandaloneRoyaleApp() {
  const [language, setLanguage] = useState<'bn' | 'en'>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'bn') return saved;
    } catch {
      // Ignore
    }
    return 'bn';
  });
  const bn = language === 'bn';

  const [profile, setProfile] = useState<StandalonePlayerProfile>(() => loadStandaloneProfile());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [room, setRoom] = useState<GameRoom | null>(null);
  const [role, setRole] = useState<'solo' | 'host' | 'client'>('solo');
  const sessionRef = useRef<StandaloneLanSession | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Host LAN QR / IP Share Modal
  const [showHostShare, setShowHostShare] = useState(false);
  const [hostEndpoint, setHostEndpoint] = useState<{ ip: string; port: number }>({
    ip: '',
    port: 28491,
  });
  const [hostQrDataUrl, setHostQrDataUrl] = useState<string>('');
  const [copiedIp, setCopiedIp] = useState(false);

  // Join Nearby Modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [scanningLan, setScanningLan] = useState(false);
  const [discoveredRooms, setDiscoveredRooms] = useState<DiscoveredLanRoom[]>([]);
  const [manualIp, setManualIp] = useState('192.168.43.1');
  const [manualPort, setManualPort] = useState('28491');
  const [qrScanning, setQrScanning] = useState(false);
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrRafRef = useRef<number | null>(null);

  // Viewport orientation handling (mirrors GameArena.tsx cleanly)
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const statsRecordedMatchRef = useRef<string | null>(null);

  const currentUser = useMemo(() => toGameUserProfile(profile), [profile]);
  const nativeLanSupported = useMemo(() => isNativeLanAvailable(), []);

  useEffect(() => {
    document.title = 'Anomah Royale · 3D Battle Royale';
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore
    }
  }, [language]);

  useEffect(() => {
    const checkOrient = () => {
      if (typeof window === 'undefined') return;
      const minSide = Math.min(window.innerWidth, window.innerHeight);
      setIsPortraitMobile(window.innerWidth < window.innerHeight && minSide < 768);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

  const isInArenaOrLobby = Boolean(
    room && (room.status === 'waiting' || room.status === 'playing' || room.status === 'paused')
  );
  const useCssRotation = Boolean(
    room &&
      (room.status === 'waiting' || room.status === 'playing' || room.status === 'paused') &&
      isPortraitMobile
  );

  useEffect(() => {
    if (!isInArenaOrLobby) return;
    void enterGameLandscape(false);
    return () => {
      void exitGameLandscape();
    };
  }, [isInArenaOrLobby]);

  // Cleanup LAN session on unmount
  useEffect(() => {
    return () => {
      sessionRef.current?.dispose(profile.playerId);
      sessionRef.current = null;
    };
  }, [profile.playerId]);

  // Generate QR Code whenever Host endpoint or roomCode updates
  useEffect(() => {
    if (role !== 'host' || !room) {
      setHostQrDataUrl('');
      return;
    }
    const ip = hostEndpoint.ip || readLanNetworkInfo().ip || '192.168.43.1';
    const payload = buildLanQrPayload({
      ip,
      port: hostEndpoint.port || 28491,
      roomCode: room.roomCode,
      hostName: profile.displayName,
    });
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setHostQrDataUrl(url))
      .catch(() => {});
  }, [role, room?.roomCode, hostEndpoint.ip, hostEndpoint.port, profile.displayName]);

  // Record standalone match stats once when a match transitions to finished
  useEffect(() => {
    if (!room || room.status !== 'finished') return;
    const matchKey = `${room.id}_${room.finishedAt || room.stateVersion}`;
    if (statsRecordedMatchRef.current === matchKey) return;
    statsRecordedMatchRef.current = matchKey;

    const playersObj = (room.gameState?.players || {}) as Record<
      string,
      { kills?: number; team?: string; damageDealt?: number }
    >;
    const myFighter = playersObj[profile.playerId];
    const mySeat = room.playerProfiles[profile.playerId];
    const won =
      room.winnerUid === profile.playerId ||
      (Boolean(mySeat?.team) &&
        typeof room.winnerName === 'string' &&
        room.winnerName.toLowerCase().includes(mySeat?.team === 'bravo' ? 'bravo' : 'alpha') &&
        Boolean(room.settings.teamFormat !== 'ffa'));
    const nextStats = recordStandaloneMatchStats({
      won,
      kills: myFighter?.kills || 0,
      score: mySeat?.score || Math.round(myFighter?.damageDealt || 0),
    });
    setProfile(nextStats);
  }, [room, profile.playerId]);

  const stopQrCamera = useCallback(() => {
    setQrScanning(false);
    if (qrRafRef.current !== null) {
      cancelAnimationFrame(qrRafRef.current);
      qrRafRef.current = null;
    }
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopQrCamera();
  }, [stopQrCamera]);

  const closeActiveSession = useCallback(() => {
    sessionRef.current?.dispose(profile.playerId);
    sessionRef.current = null;
    setRoom(null);
    setRole('solo');
    setShowHostShare(false);
  }, [profile.playerId]);

  const handleSaveName = () => {
    const updated = saveStandaloneProfile({
      ...profile,
      displayName: nameDraft,
    });
    setProfile(updated);
    setNameDraft(updated.displayName);
    setEditingName(false);
    playGameSound('click', soundEnabled);
  };

  const handleStartSoloOffline = () => {
    if (busyAction) return;
    setStatusError(null);
    closeActiveSession();
    const loadout = loadPlayerLoadout();
    const initialRoom = createStandaloneRoyaleRoom({
      host: currentUser,
      isOfflineSolo: true,
      outfitId: loadout.outfitId,
      gunSkin: loadout.gunSkin,
    });
    const session = new StandaloneLanSession({
      role: 'solo',
      initialRoom,
      onRoomUpdate: (next) => setRoom(next),
    });
    sessionRef.current = session;
    setRole('solo');
    setRoom(initialRoom);
    playGameSound('join', soundEnabled);
  };

  const handleHostLanRoom = async () => {
    if (busyAction) return;
    setBusyAction('host');
    setStatusError(null);
    closeActiveSession();
    try {
      const loadout = loadPlayerLoadout();
      const initialRoom = createStandaloneRoyaleRoom({
        host: currentUser,
        isOfflineSolo: false,
        outfitId: loadout.outfitId,
        gunSkin: loadout.gunSkin,
      });
      const session = new StandaloneLanSession({
        role: 'host',
        initialRoom,
        onRoomUpdate: (next) => setRoom(next),
        onStatusMessage: (msg) => setStatusError(msg),
      });
      sessionRef.current = session;
      setRole('host');
      setRoom(initialRoom);
      const endpoint = await session.startHostServer();
      setHostEndpoint(endpoint);
      setShowHostShare(true);
      playGameSound('join', soundEnabled);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to start local LAN server.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleScanNearby = async () => {
    setScanningLan(true);
    setStatusError(null);
    try {
      const rooms = await discoverNearbyLanRooms();
      setDiscoveredRooms(rooms);
    } finally {
      setScanningLan(false);
    }
  };

  const handleOpenJoinModal = () => {
    setStatusError(null);
    setShowJoinModal(true);
    void handleScanNearby();
  };

  const handleConnectToHost = async (ip: string, port: number) => {
    if (busyAction) return;
    setBusyAction('join');
    setStatusError(null);
    stopQrCamera();
    try {
      const loadout = loadPlayerLoadout();
      const clientSession = await connectToLanHostSession({
        ip,
        port,
        user: currentUser,
        outfitId: loadout.outfitId,
        gunSkin: loadout.gunSkin,
        onRoomUpdate: (next) => setRoom(next),
        onRemoteClosed: () => {
          sessionRef.current = null;
          setRoom(null);
          setRole('solo');
          setStatusError(
            bn
              ? 'হোস্ট রুম বন্ধ করেছে অথবা সংযোগ বিচ্ছিন্ন হয়েছে।'
              : 'Host closed the room or connection dropped.'
          );
        },
      });
      sessionRef.current = clientSession;
      setRole('client');
      setRoom(clientSession.getRoom());
      setShowJoinModal(false);
      playGameSound('join', soundEnabled);
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : bn
          ? 'হোস্টের সাথে সংযোগ করা যায়নি।'
          : 'Could not connect to host.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const startQrScanner = async () => {
    setStatusError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusError(
        bn ? 'এই ডিভাইসে ক্যামেরা QR স্ক্যান সাপোর্ট করে না।' : 'Camera QR scanner not supported.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      qrStreamRef.current = stream;
      setQrScanning(true);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const tickScan = () => {
        const video = qrVideoRef.current;
        if (!video || !qrStreamRef.current) return;
        if (video.readyState >= 2 && video.videoWidth > 0 && ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height);
          if (code?.data) {
            const parsed = parseLanQrPayload(code.data);
            if (parsed) {
              void handleConnectToHost(parsed.ip, parsed.port);
              return;
            }
          }
        }
        qrRafRef.current = requestAnimationFrame(tickScan);
      };

      window.setTimeout(() => {
        if (qrVideoRef.current && qrStreamRef.current) {
          qrVideoRef.current.srcObject = qrStreamRef.current;
          void qrVideoRef.current.play().catch(() => {});
          qrRafRef.current = requestAnimationFrame(tickScan);
        }
      }, 80);
    } catch {
      setStatusError(
        bn ? 'ক্যামেরা অনুমতি পাওয়া যায়নি।' : 'Camera permission denied for QR scanner.'
      );
    }
  };

  // Callbacks wired into AnomahRoyaleLobby and AnomahRoyaleGame
  const handleStartMatch = async () => {
    if (!sessionRef.current || busyAction) return;
    setBusyAction('start');
    try {
      await sessionRef.current.startMatch();
      playGameSound('start', soundEnabled);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleReady = async () => {
    await sessionRef.current?.toggleReady(profile.playerId);
    playGameSound('click', soundEnabled);
  };

  const handleSwitchTeam = async (uid: string, nextTeam: GameTeamId) => {
    await sessionRef.current?.switchPlayerTeam(uid, nextTeam);
    playGameSound('click', soundEnabled);
  };

  const handleUpdateLoadout = async (uid: string, outfitId: string, gunSkin: string) => {
    await sessionRef.current?.updateLoadout(uid, outfitId, gunSkin);
  };

  const handleUpdateLobbySettings = async (patch: Partial<GameRoomSettings>) => {
    await sessionRef.current?.updateLobbySettings(patch);
  };

  const handlePatchFields = async (fields: Record<string, unknown>) => {
    await sessionRef.current?.patchGameFields(profile.playerId, fields);
  };

  const handleCommitState = async (params: {
    nextState: Record<string, unknown>;
    nextTurnUid?: string;
    nextRoundNumber?: number;
  }) => {
    await sessionRef.current?.commitFullState(
      params.nextState,
      params.nextTurnUid,
      params.nextRoundNumber
    );
  };

  const handleFinishMatch = async (params: {
    winnerUid?: string;
    winnerName?: string;
    finalScores?: Record<string, number>;
  }) => {
    await sessionRef.current?.finishMatch(params);
  };

  const handleReturnToLobby = async () => {
    await sessionRef.current?.returnToLobby();
  };

  const displayHostIp = hostEndpoint.ip || readLanNetworkInfo().ip || '192.168.43.1';

  // Fullscreen Landscape Lobby / Live Arena View
  if (room) {
    const isHost = room.hostUid === profile.playerId;

    return (
      <div className="fixed inset-0 z-50 bg-[#050914] text-white overflow-hidden select-none">
        <div
          className={useCssRotation ? 'fixed overflow-hidden' : 'relative w-full h-full'}
          style={
            useCssRotation
              ? {
                  width: '100vh',
                  height: '100vw',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%) rotate(90deg)',
                  transformOrigin: 'center center',
                }
              : undefined
          }
        >
          {/* Waiting Room: Full 3D Character Lobby */}
          {room.status === 'waiting' && (
            <div className="relative w-full h-full">
              {/* Top-right exit button cleanly spaced left of Sensitivity button */}
              <button
                type="button"
                onClick={closeActiveSession}
                className="absolute top-2.5 right-44 sm:right-48 z-30 h-9 px-3 rounded-xl bg-[#0b1220e6] hover:bg-slate-800 border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-300" />
                <span>{bn ? 'হোম' : 'Home'}</span>
              </button>

              <AnomahRoyaleLobby
                room={room}
                currentUser={currentUser}
                language={language}
                isHost={isHost}
                soundEnabled={soundEnabled}
                isCssRotated={useCssRotation}
                busyStart={busyAction === 'start'}
                onStartMatch={handleStartMatch}
                onToggleReady={handleToggleReady}
                onSwitchTeam={handleSwitchTeam}
                onOpenInvite={() => setShowHostShare(true)}
                onUpdateLoadout={handleUpdateLoadout}
                onUpdateLobbySettings={handleUpdateLobbySettings}
                hideInvite={role === 'solo'}
                inviteLabel={bn ? 'Wi-Fi QR' : 'LAN QR'}
              />
            </div>
          )}

          {/* Active Match: 3D Island / 2D Lite / Tactics */}
          {(room.status === 'playing' || room.status === 'paused') && (
            <AnomahRoyaleGame
              room={room}
              currentUser={currentUser}
              friendships={[]}
              language={language}
              isHost={isHost}
              isSpectator={false}
              soundEnabled={soundEnabled}
              isCssRotated={useCssRotation}
              onCommitState={handleCommitState}
              onPatchStateFields={handlePatchFields}
              onFinishMatch={handleFinishMatch}
              onPauseToggle={async () => {}}
              onLeaveRoom={async () => {
                if (role !== 'client') {
                  await handleReturnToLobby();
                } else {
                  closeActiveSession();
                }
              }}
            />
          )}

          {/* Finished Match Screen */}
          {room.status === 'finished' && (
            <div className="w-full h-full flex items-center justify-center p-4 bg-[#070d1b]">
              <div className="w-full max-w-md rounded-2xl bg-[#0f172a] border border-slate-800 p-6 shadow-2xl space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Trophy className="w-6 h-6 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-300">
                      {bn ? 'ম্যাচ সমাপ্ত' : 'Match Complete'}
                    </div>
                    <h2 className="text-lg font-extrabold text-white truncate">
                      {bn ? `বিজয়ী: ${room.winnerName || 'কেউ না'}` : `Winner: ${room.winnerName || 'Draw'}`}
                    </h2>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {room.playerIds
                    .map((uid) => ({ uid, seat: room.playerProfiles[uid] }))
                    .filter((x) => Boolean(x.seat))
                    .sort((a, b) => (b.seat.score || 0) - (a.seat.score || 0))
                    .map((entry, idx) => (
                      <div
                        key={entry.uid}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-slate-400">#{idx + 1}</span>
                          <span className="font-bold text-white truncate">
                            {entry.seat.displayName}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums">
                          {entry.seat.score} pts
                        </span>
                      </div>
                    ))}
                </div>

                <div className="flex items-center gap-2.5">
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => void handleReturnToLobby()}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{bn ? 'লবিতে ফিরুন' : 'Back to Lobby'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeActiveSession}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{bn ? 'হোম-এ যান' : 'Exit Home'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Host LAN Share / QR Code Overlay */}
          {showHostShare && role === 'host' && (
            <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-2xl bg-[#0f172a] border border-slate-700 p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-400">
                    <Wifi className="w-4 h-4" />
                    <span>{bn ? 'লোকাল Wi-Fi / হটস্পট জয়েন' : 'Local Wi-Fi / Hotspot Join'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHostShare(false)}
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {hostQrDataUrl && (
                  <div className="flex justify-center">
                    <div className="p-2.5 rounded-2xl bg-white shadow-lg">
                      <img
                        src={hostQrDataUrl}
                        alt="LAN Room QR"
                        className="w-44 h-44 object-contain"
                      />
                    </div>
                  </div>
                )}

                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">
                      {bn ? 'হোস্ট IP ও পোর্ট' : 'Host IP & Port'}
                    </div>
                    <div className="text-sm font-mono font-bold text-white truncate">
                      {displayHostIp}:{hostEndpoint.port || 28491}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(`${displayHostIp}:${hostEndpoint.port || 28491}`)
                        .catch(() => {});
                      setCopiedIp(true);
                      setTimeout(() => setCopiedIp(false), 1500);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedIp ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedIp ? (bn ? 'কপি' : 'Copied') : bn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {bn
                    ? 'একজনের ফোনের হটস্পট চালু করুন বা একই Wi-Fi-তে যুক্ত হোন। বন্ধুরা অ্যাপে "জয়েন লোকাল ম্যাচ" চেপে অটো স্ক্যান বা এই QR কোড স্ক্যান করে যোগ দিতে পারবে।'
                    : 'Connect all phones to the same Wi-Fi or one phone hotspot (no internet needed). Friends can auto-scan or scan this QR code.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Standalone Launcher Screen
  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow">
            <Crosshair className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
            Anomah Royale
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs text-slate-400 tabular-nums">
          <span>
            {bn ? `ম্যাচ: ${profile.matches}` : `Matches: ${profile.matches}`}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {bn ? `জয়: ${profile.wins}` : `Wins: ${profile.wins}`}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {bn ? `কিল: ${profile.kills}` : `Kills: ${profile.kills}`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => setLanguage((l) => (l === 'bn' ? 'en' : 'bn'))}
            className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            <span>{bn ? 'English' : 'বাংলা'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex flex-col gap-6">
        {statusError && (
          <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              className="p-1 rounded hover:bg-rose-900/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Player Profile & Callsign Card */}
        <section className="rounded-2xl bg-[#11192e] border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
              <Shield className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-400">
                {bn ? 'আপনার গেমার নাম (অফলাইন সেভ)' : 'Player Callsign (Saved Locally)'}
              </div>
              {editingName ? (
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={24}
                    className="h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm font-bold text-white outline-none focus:border-emerald-400 w-44"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveName();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    {bn ? 'সেভ' : 'Save'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-base sm:text-lg font-extrabold text-white truncate">
                    {profile.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(profile.displayName);
                      setEditingName(true);
                    }}
                    className="text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    {bn ? 'নাম বদলান' : 'Edit'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5 text-center sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-800/80">
            <div>
              <div className="text-[11px] text-slate-400">{bn ? 'মোট ম্যাচ' : 'Matches'}</div>
              <div className="text-base font-mono font-bold text-white tabular-nums">
                {profile.matches}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">{bn ? 'মোট জয়' : 'Wins'}</div>
              <div className="text-base font-mono font-bold text-amber-400 tabular-nums">
                {profile.wins}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">{bn ? 'মোট কিল' : 'Kills'}</div>
              <div className="text-base font-mono font-bold text-emerald-400 tabular-nums">
                {profile.kills}
              </div>
            </div>
          </div>
        </section>

        {/* Primary Focal Card: 3D Battle Royale Launch */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Card 1: Solo Offline */}
          <div className="rounded-2xl bg-[#11192e] border border-amber-500/35 p-5 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-amber-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Bot className="w-4 h-4" />
                  <span>{bn ? 'ইন্টারনেট ছাড়াই খেলুন' : 'Zero-Internet Mode'}</span>
                </span>
                <span>{bn ? '৭টি 3D ম্যাপ' : '7 3D Maps'}</span>
              </div>
              <h1 className="text-xl font-extrabold text-white">
                {bn ? 'সোলো অফলাইন ম্যাচ' : 'Solo Offline Match'}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                {bn
                  ? 'কোনো Wi-Fi বা মোবাইল ডেটা ছাড়াই সরাসরি ৩ডি লবিতে প্রবেশ করুন, ড্রেসআপ ও গান ঠিক করুন এবং স্মার্ট AI বটদের সাথে বড় ম্যাপে গাড়ি চালিয়ে যুদ্ধ করুন।'
                  : 'Enter the 3D lobby completely offline, customize outfits, choose from 7 large 3D islands with drivable vehicles, and battle smart AI bots.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartSoloOffline}
              className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>{bn ? 'অফলাইন লবি খুলুন' : 'Play Solo Offline'}</span>
            </button>
          </div>

          {/* Card 2: Host Local Wi-Fi / Hotspot */}
          <div className="rounded-2xl bg-[#11192e] border border-slate-800 p-5 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Wifi className="w-4 h-4" />
                  <span>{bn ? 'একই Wi-Fi / হটস্পট' : 'Wi-Fi / Hotspot Host'}</span>
                </span>
                <span>{bn ? '১–১০ জন প্লেয়ার' : 'Up to 10 Players'}</span>
              </div>
              <h2 className="text-xl font-extrabold text-white">
                {bn ? 'লোকাল ম্যাচ হোস্ট করুন' : 'Host Local Match'}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {bn
                  ? 'আপনার ফোনে লোকাল সার্ভার চালু করে বন্ধুদের যুক্ত করুন। দল ভাগ করে (Team vs Team বা সবাই মিলে) Firebase ছাড়াই একসাথে খেলুন।'
                  : 'Start a local server directly on your phone. Friends on the same Wi-Fi or your mobile hotspot join instantly with zero cloud limits.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction === 'host'}
              onClick={() => void handleHostLanRoom()}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
            >
              {busyAction === 'host' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Users className="w-4 h-4" />
              )}
              <span>{bn ? 'লোকাল রুম তৈরি করুন' : 'Host Wi-Fi Room'}</span>
            </button>
          </div>

          {/* Card 3: Join Nearby Host */}
          <div className="rounded-2xl bg-[#11192e] border border-slate-800 p-5 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-sky-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" />
                  <span>{bn ? 'অটো স্ক্যান বা QR কোড' : 'Auto Scan or QR'}</span>
                </span>
                <span>{bn ? 'সরাসরি সংযোগ' : 'Direct LAN'}</span>
              </div>
              <h2 className="text-xl font-extrabold text-white">
                {bn ? 'বন্ধুর রুমে জয়েন করুন' : 'Join Nearby Room'}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {bn
                  ? 'একই Wi-Fi বা হটস্পটে থাকা বন্ধুর রুম অটো খুঁজে নিন অথবা বন্ধুর স্ক্রিনের QR কোড স্ক্যান করে ১ ক্লিকে স্কোয়াডে যোগ দিন।'
                  : 'Auto-discover active rooms on the same Wi-Fi or hotspot, scan the host QR code, or enter the host IP directly.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenJoinModal}
              className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
            >
              <Gamepad2 className="w-4 h-4 text-sky-400" />
              <span>{bn ? 'রুম খুঁজুন ও জয়েন' : 'Find & Join Room'}</span>
            </button>
          </div>
        </section>

        {/* Quick Reference Row */}
        <section className="rounded-2xl bg-[#0e1629] border border-slate-800/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2 text-slate-300">
            <Skull className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {bn
                ? 'টিপস: সিমের ডেটা বা ইন্টারনেট বন্ধ রেখেও একজনের হটস্পটে সংযুক্ত হয়ে পুরো স্কোয়াড 3D গেম ও গাড়ি চালানো উপভোগ করতে পারবেন।'
                : 'Tip: You can keep mobile data turned off and play full 3D multiplayer with vehicles over one phone hotspot.'}
            </span>
          </div>
          {!nativeLanSupported && (
            <span className="text-amber-300/90 shrink-0">
              {bn
                ? 'ওয়েব প্রিভিউ মোড (ফোন-টু-ফোন Wi-Fi মাল্টিপ্লেয়ার APK-তে কাজ করবে)'
                : 'Web preview mode (phone-to-phone LAN runs in Android APK)'}
            </span>
          )}
        </section>
      </main>

      {/* Join Nearby Wi-Fi / Hotspot Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0f172a] border border-slate-700 p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-sky-300">
                <Wifi className="w-4 h-4" />
                <span>{bn ? 'কাছাকাছি লোকাল রুম খুঁজুন' : 'Find Nearby LAN Rooms'}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopQrCamera();
                  setShowJoinModal(false);
                }}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {statusError && (
              <div className="rounded-xl bg-rose-950/80 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
                {statusError}
              </div>
            )}

            {/* Scan Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={scanningLan}
                onClick={() => void handleScanNearby()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningLan ? 'animate-spin' : ''}`} />
                <span>{scanningLan ? (bn ? 'খুঁজছি...' : 'Scanning...') : bn ? 'পুনরায় স্ক্যান' : 'Scan Wi-Fi'}</span>
              </button>
              <button
                type="button"
                onClick={() => (qrScanning ? stopQrCamera() : void startQrScanner())}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  qrScanning
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{qrScanning ? (bn ? 'ক্যামেরা বন্ধ' : 'Stop Camera') : bn ? 'QR কোড স্ক্যান' : 'Scan Host QR'}</span>
              </button>
            </div>

            {qrScanning && (
              <div className="rounded-xl overflow-hidden border border-sky-500/40 bg-black aspect-video relative">
                <video
                  ref={qrVideoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2 inset-x-0 text-center text-[11px] font-semibold text-white bg-black/60 py-1">
                  {bn ? 'হোস্টের ফোনের QR কোডের দিকে ধরুন' : 'Point camera at host QR code'}
                </div>
              </div>
            )}

            {/* Discovered Rooms List */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">
                {bn ? 'পাওয়া রুমসমূহ' : 'Discovered Rooms'}
              </div>
              {discoveredRooms.length === 0 ? (
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 text-center text-xs text-slate-400">
                  {scanningLan
                    ? bn
                      ? 'একই Wi-Fi / হটস্পটে রুম খোঁজা হচ্ছে...'
                      : 'Searching same Wi-Fi / Hotspot...'
                    : bn
                    ? 'কোনো রুম পাওয়া যায়নি। হোস্ট কি "লোকাল রুম তৈরি" করেছেন? নিচে IP দিয়েও জয়েন করতে পারেন।'
                    : 'No rooms discovered yet. Make sure the host started a room, or connect via IP below.'}
                </div>
              ) : (
                discoveredRooms.map((item) => {
                  const mapTheme = ROYALE_MAPS[item.mapId] || ROYALE_MAPS.valley;
                  return (
                    <div
                      key={`${item.ip}:${item.port}:${item.roomCode}`}
                      className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {item.hostName} · #{item.roomCode}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {bn ? mapTheme.nameBn : mapTheme.nameEn} · {item.playerCount}/
                          {item.maxPlayers} · {item.ip}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction === 'join'}
                        onClick={() => void handleConnectToHost(item.ip, item.port)}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {busyAction === 'join' ? '...' : bn ? 'জয়েন' : 'Join'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Direct IP Fallback */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-semibold text-slate-400">
                {bn ? 'সরাসরি হোস্ট IP দিয়ে জয়েন' : 'Direct Host IP Connect'}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="192.168.43.1"
                  className="flex-1 h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-white outline-none focus:border-sky-400"
                />
                <input
                  type="text"
                  value={manualPort}
                  onChange={(e) => setManualPort(e.target.value)}
                  placeholder="28491"
                  className="w-20 h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-white outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  disabled={busyAction === 'join' || !manualIp.trim()}
                  onClick={() =>
                    void handleConnectToHost(
                      manualIp.trim(),
                      Number(manualPort.trim()) || 28491
                    )
                  }
                  className="h-9 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  {bn ? 'কানেক্ট' : 'Connect'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
