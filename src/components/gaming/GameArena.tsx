import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gamepad2,
  Loader2,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Search,
  Send,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Friendship, UserProfile } from '../../types/chat';
import type { GameRoom, GameRoomMessage, GameTeamId } from '../../types/gaming';
import { getGameEngine } from '../../games/registry';
import { AnomahRoyaleLobby } from '../../games/miniRoyale3d/AnomahRoyaleLobby';
import { ROYALE_TEAM_META, resolveTeamFormat } from '../../games/anomahRoyale/maps';
import { playGameSound } from '../../games/soundFx';
import { generateInitialAvatarDataUrl } from '../../utils/avatarUtils';
import {
  enterGameLandscape,
  exitGameLandscape,
  hasNativeOrientationLock,
} from '../../utils/screenOrientation';
import {
  commitGameEngineState,
  finishGameMatch,
  kickGamePlayer,
  leaveGameRoom,
  pauseOrResumeGameMatch,
  sendGameInvite,
  sendGameRoomMessage,
  startGameMatch,
  subscribeToGameRoomMessages,
  switchGamePlayerTeam,
  toggleGamePlayerReady,
} from '../../services/gamingService';

interface GameArenaProps {
  room: GameRoom;
  currentUser: UserProfile;
  friendships: Friendship[];
  language: 'en' | 'bn';
  soundAllowed: boolean;
  onExitArena: () => void;
}

export function GameArena({
  room,
  currentUser,
  friendships,
  language,
  soundAllowed,
  onExitArena,
}: GameArenaProps) {
  const bn = language === 'bn';
  const isHost = room.hostUid === currentUser.userId;
  const isJoined = room.playerIds.includes(currentUser.userId);
  const mySeat = room.playerProfiles[currentUser.userId];
  const engine = getGameEngine(room.engineKey);

  const [soundEnabled, setSoundEnabled] = useState(soundAllowed);
  const [rightTab, setRightTab] = useState<'players' | 'chat'>('players');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [invitedSet, setInvitedSet] = useState<Set<string>>(() => new Set(room.invitedUids || []));
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedWinnerUid, setSelectedWinnerUid] = useState<string>('');
  const [confirmCloseHost, setConfirmCloseHost] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [forceCssLandscape, setForceCssLandscape] = useState(true);

  const isRoyaleLandscapeLobby = Boolean(
    engine &&
      room.engineKey === 'anomah_royale' &&
      room.status === 'waiting' &&
      isJoined
  );
  const isLiveFullscreenMatch = Boolean(
    engine &&
      (room.status === 'playing' || room.status === 'paused' || isRoyaleLandscapeLobby)
  );

  useEffect(() => {
    const checkOrient = () => {
      if (typeof window === 'undefined') return;
      const minSide = Math.min(window.innerWidth, window.innerHeight);
      setIsPortraitMobile(window.innerWidth < window.innerHeight && minSide < 768);
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    document.addEventListener('fullscreenchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
      document.removeEventListener('fullscreenchange', checkOrient);
    };
  }, []);

  // Automatically enter true landscape on APK (sensor landscape + immersive bars)
  // and attempt web orientation lock when entering/exiting a live match.
  useEffect(() => {
    if (!isLiveFullscreenMatch) return;
    void enterGameLandscape(false);
    return () => {
      void exitGameLandscape();
    };
  }, [isLiveFullscreenMatch]);

  const toggleLandscapeFullscreen = async () => {
    try {
      if (hasNativeOrientationLock()) {
        await enterGameLandscape(false);
        return;
      }
      if (!document.fullscreenElement) {
        await enterGameLandscape(true);
      } else {
        await exitGameLandscape();
      }
    } catch {
      // Orientation lock is optional on desktop/iOS browsers
    }
  };

  // Automatic Free Fire-style horizontal stage on portrait phones even when Auto-Rotate is OFF
  const useCssRotation = isLiveFullscreenMatch && isPortraitMobile && forceCssLandscape;

  const [messages, setMessages] = useState<GameRoomMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevStatusRef = useRef(room.status);
  const prevPlayerCountRef = useRef(room.playerIds.length);
  const seenMsgCountRef = useRef(0);
  const chatVisibleRef = useRef(false);

  const isChatVisible =
    rightTab === 'chat' &&
    (mobilePanelOpen ||
      (!isLiveFullscreenMatch && typeof window !== 'undefined' && window.innerWidth >= 1024));

  useEffect(() => {
    chatVisibleRef.current = isChatVisible;
    if (isChatVisible) {
      setUnreadChatCount(0);
      seenMsgCountRef.current = messages.length;
    }
  }, [isChatVisible, messages.length]);

  useEffect(() => {
    if (!isJoined) {
      setMessages([]);
      return;
    }
    return subscribeToGameRoomMessages(room.id, (nextMsgs) => {
      setMessages(nextMsgs);
      if (chatVisibleRef.current) {
        seenMsgCountRef.current = nextMsgs.length;
        setUnreadChatCount(0);
      } else if (nextMsgs.length > seenMsgCountRef.current) {
        const added = nextMsgs
          .slice(seenMsgCountRef.current)
          .filter((m) => m.kind === 'chat' && m.senderUid !== currentUser.userId).length;
        if (added > 0) {
          setUnreadChatCount((prev) => prev + added);
        }
        seenMsgCountRef.current = nextMsgs.length;
      }
    });
  }, [room.id, isJoined, currentUser.userId]);

  useEffect(() => {
    if (rightTab === 'chat' || mobilePanelOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, rightTab, mobilePanelOpen]);

  useEffect(() => {
    setInvitedSet(new Set(room.invitedUids || []));
  }, [room.invitedUids]);

  useEffect(() => {
    if (room.playerIds.length > prevPlayerCountRef.current) {
      playGameSound('join', soundEnabled);
    }
    prevPlayerCountRef.current = room.playerIds.length;
  }, [room.playerIds.length, soundEnabled]);

  useEffect(() => {
    if (prevStatusRef.current !== room.status) {
      if (room.status === 'playing' && prevStatusRef.current === 'waiting') {
        playGameSound('start', soundEnabled);
      } else if (room.status === 'finished') {
        playGameSound('finish', soundEnabled);
      }
      prevStatusRef.current = room.status;
    }
  }, [room.status, soundEnabled]);

  const acceptedFriends = useMemo(() => {
    const q = inviteSearch.trim().toLowerCase();
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const isRequester = f.requesterId === currentUser.userId;
        const otherUid = isRequester ? f.receiverId : f.requesterId;
        const preview = isRequester ? f.receiverProfile : f.requesterProfile;
        return {
          uid: otherUid,
          displayName: preview?.displayName || 'Friend',
          photoURL: preview?.photoURL,
        };
      })
      .filter((fr) => !room.playerIds.includes(fr.uid))
      .filter((fr) => (!q ? true : fr.displayName.toLowerCase().includes(q)));
  }, [friendships, currentUser.userId, room.playerIds, inviteSearch]);

  const orderedPlayers = useMemo(() => {
    return room.playerIds
      .map((uid) => ({
        uid,
        profile: room.playerProfiles[uid],
      }))
      .filter((p) => Boolean(p.profile))
      .sort((a, b) => a.profile.seat - b.profile.seat);
  }, [room.playerIds, room.playerProfiles]);

  const readyCount = useMemo(
    () => orderedPlayers.filter((p) => p.profile.isReady || p.profile.isHost).length,
    [orderedPlayers]
  );

  const readyPercent = Math.min(
    100,
    orderedPlayers.length > 0 ? Math.round((readyCount / orderedPlayers.length) * 100) : 0
  );

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopiedCode(true);
    playGameSound('click', soundEnabled);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleToggleReady = async () => {
    if (!mySeat || busyAction) return;
    setBusyAction('ready');
    setActionError(null);
    try {
      await toggleGamePlayerReady(room, currentUser.userId, !mySeat.isReady);
      playGameSound('ready', soundEnabled);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update ready state.');
    } finally {
      setBusyAction(null);
    }
  };

  const teamFormat = resolveTeamFormat(room.settings?.teamFormat);
  const isTeamMode = teamFormat === 'team_vs_team' || teamFormat === 'squad_vs_bots';

  const handleSwitchTeam = async (targetUid: string, nextTeam: GameTeamId) => {
    if (busyAction || room.status !== 'waiting') return;
    setBusyAction(`team_${targetUid}`);
    setActionError(null);
    try {
      await switchGamePlayerTeam(room, targetUid, nextTeam);
      playGameSound('click', soundEnabled);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not switch team.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStart = async () => {
    if (!isHost || busyAction) return;
    setBusyAction('start');
    setActionError(null);
    try {
      await startGameMatch(room);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not start match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePauseToggle = async (pause: boolean) => {
    if (!isHost || busyAction) return;
    setBusyAction('pause');
    setActionError(null);
    try {
      await pauseOrResumeGameMatch(room, pause);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update match state.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinishMatchManual = async () => {
    if (!isHost || busyAction) return;
    setBusyAction('finish');
    setActionError(null);
    try {
      const winnerUid = selectedWinnerUid || undefined;
      const winnerName = winnerUid ? room.playerProfiles[winnerUid]?.displayName : undefined;
      await finishGameMatch(room, { winnerUid, winnerName });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not finish match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveConfirmed = async () => {
    if (busyAction) return;
    setBusyAction('leave');
    setActionError(null);
    try {
      await leaveGameRoom(room, currentUser);
      setConfirmCloseHost(false);
      onExitArena();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not leave room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveClick = () => {
    if (isHost && room.status !== 'finished' && room.status !== 'cancelled') {
      setConfirmCloseHost(true);
    } else {
      void handleLeaveConfirmed();
    }
  };

  const handleInviteFriend = async (friendUid: string, friendName: string) => {
    setInvitingUid(friendUid);
    setActionError(null);
    try {
      await sendGameInvite({
        room,
        sender: currentUser,
        recipientUid: friendUid,
        recipientName: friendName,
      });
      setInvitedSet((prev) => new Set(prev).add(friendUid));
      playGameSound('invite', soundEnabled);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send invite.');
    } finally {
      setInvitingUid(null);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat || !isJoined) return;
    setSendingChat(true);
    setChatInput('');
    try {
      await sendGameRoomMessage(room.id, currentUser, text);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to send message.');
      setChatInput(text);
    } finally {
      setSendingChat(false);
    }
  };

  const statusLabel =
    room.status === 'waiting'
      ? bn
        ? 'অপেক্ষমাণ লবি'
        : 'Waiting Lobby'
      : room.status === 'playing'
      ? bn
        ? 'খেলা চলছে'
        : 'In Match'
      : room.status === 'paused'
      ? bn
        ? 'বিরতি'
        : 'Paused'
      : room.status === 'finished'
      ? bn
        ? 'সমাপ্ত'
        : 'Finished'
      : bn
      ? 'বন্ধ'
      : 'Closed';

  const sidePanelContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-2.5 border-b border-slate-800 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setRightTab('players')}
            className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              rightTab === 'players'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {bn ? 'খেলোয়াড়' : 'Players'} ({orderedPlayers.length}/{room.maxPlayers})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRightTab('chat');
              setUnreadChatCount(0);
            }}
            className={`relative min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              rightTab === 'chat'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{bn ? 'চ্যাট' : 'Chat'}</span>
            {unreadChatCount > 0 && rightTab !== 'chat' && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {rightTab === 'players' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {orderedPlayers.map(({ uid, profile }) => {
            const avatar =
              profile.photoURL ||
              generateInitialAvatarDataUrl(profile.displayName, { seed: uid });
            const isTurn = room.status === 'playing' && room.currentTurnUid === uid;
            return (
              <div
                key={uid}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${
                  isTurn
                    ? 'bg-emerald-950/30 border-emerald-500/40'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={avatar}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover bg-slate-800"
                    />
                    {room.status === 'waiting' && (profile.isReady || profile.isHost) && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-950 flex items-center justify-center">
                        <Check className="w-2 h-2 text-slate-950 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isTeamMode && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              (profile.team || 'alpha') === 'bravo'
                                ? ROYALE_TEAM_META.bravo.color
                                : ROYALE_TEAM_META.alpha.color,
                          }}
                        />
                      )}
                      <span className="text-xs font-semibold text-white truncate">
                        {profile.displayName}
                      </span>
                      {profile.isHost && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 tabular-nums">
                      <span>#{profile.seat}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          room.status === 'waiting' && (profile.isReady || profile.isHost)
                            ? 'text-emerald-400'
                            : isTurn
                            ? 'text-emerald-400 font-semibold'
                            : ''
                        }
                      >
                        {profile.status === 'left'
                          ? bn
                            ? 'বেরিয়েছেন'
                            : 'Left'
                          : room.status === 'waiting'
                          ? profile.isHost
                            ? bn
                              ? 'হোস্ট'
                              : 'Host'
                            : profile.isReady
                            ? bn
                              ? 'প্রস্তুত'
                              : 'Ready'
                            : bn
                            ? 'অপেক্ষায়'
                            : 'Waiting'
                          : isTurn
                          ? bn
                            ? 'এখন চাল'
                            : 'Your turn'
                          : bn
                          ? 'সংযুক্ত'
                          : 'Joined'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                    {profile.score}
                  </span>
                  {isHost && uid !== currentUser.userId && room.status === 'waiting' && (
                    <button
                      type="button"
                      onClick={() => kickGamePlayer(room, uid)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                      title={bn ? 'রুম থেকে সরান' : 'Remove player'}
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {room.status === 'waiting' && room.playerIds.length < room.maxPlayers && (
            <button
              type="button"
              onClick={() => {
                setInviteSearch('');
                setShowInviteModal(true);
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500/60 text-xs font-semibold text-slate-300 hover:text-white flex items-center justify-center gap-1.5 transition cursor-pointer mt-2"
            >
              <UserPlus className="w-4 h-4 text-emerald-400" />
              <span>{bn ? 'বন্ধুকে ইনভাইট পাঠান' : 'Invite Friends'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {messages.length === 0 ? (
              <div className="py-12 text-center space-y-1">
                <MessageSquare className="w-6 h-6 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">
                  {bn ? 'এখনো কোনো মেসেজ নেই।' : 'No messages yet.'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {bn ? 'বন্ধুদের সাথে কথা শুরু করুন!' : 'Say hello to the room!'}
                </p>
              </div>
            ) : (
              messages.map((m) => {
                if (m.kind === 'system') {
                  return (
                    <div
                      key={m.id}
                      className="text-center text-[11px] text-slate-400 py-1 px-2"
                    >
                      {m.text}
                    </div>
                  );
                }
                const mine = m.senderUid === currentUser.userId;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    {!mine && (
                      <span className="text-[10.5px] text-slate-400 mb-0.5 px-1">
                        {m.senderName}
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                        mine
                          ? 'bg-emerald-600 text-white rounded-br-sm'
                          : 'bg-slate-800 text-slate-100 border border-slate-700/70 rounded-bl-sm'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-2.5 border-t border-slate-800 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              maxLength={500}
              disabled={!isJoined}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={bn ? 'রুমে মেসেজ লিখুন...' : 'Message room...'}
              className="flex-1 min-w-0 min-h-[40px] px-3 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || sendingChat || !isJoined}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label={bn ? 'পাঠান' : 'Send'}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={
        useCssRotation
          ? 'fixed top-1/2 left-1/2 z-50 flex flex-col bg-slate-950 overflow-hidden'
          : isLiveFullscreenMatch
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-950 overflow-hidden'
          : 'flex-1 flex flex-col h-full bg-slate-950 overflow-hidden'
      }
      style={
        useCssRotation
          ? {
              width: '100dvh',
              height: '100dvw',
              transform: 'translate(-50%, -50%) rotate(90deg)',
              transformOrigin: 'center center',
            }
          : undefined
      }
    >
      {/* Arena Header (Ultra-compact floating bar during active landscape match) */}
      <header
        className={`shrink-0 ${
          isLiveFullscreenMatch ? 'h-11 px-2.5 sm:px-4' : 'min-h-[58px] px-3 sm:px-5 py-2'
        } bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitArena}
            className={`${
              isLiveFullscreenMatch ? 'h-8 w-8' : 'min-h-[40px] min-w-[40px]'
            } rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0`}
            aria-label={bn ? 'গেমিং জোনে ফিরুন' : 'Back to Gaming Zone'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2
              className={`${
                isLiveFullscreenMatch ? 'text-xs' : 'text-sm'
              } font-bold text-white truncate`}
            >
              {room.gameTitle}
            </h2>
            {!isLiveFullscreenMatch && (
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    room.status === 'playing' || room.status === 'waiting'
                      ? 'bg-emerald-400'
                      : room.status === 'paused'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                  }`}
                />
                <span>{statusLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-emerald-400 font-semibold">#{room.roomCode}</span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline">
                  {orderedPlayers.length}/{room.maxPlayers} {bn ? 'জন' : 'Players'}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isLiveFullscreenMatch && isPortraitMobile && (
            <button
              type="button"
              onClick={() => setForceCssLandscape((prev) => !prev)}
              className={`h-8 px-2 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                forceCssLandscape
                  ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
              title={
                forceCssLandscape
                  ? bn
                    ? 'লম্বা ভিউতে ফিরুন'
                    : 'Switch to Portrait'
                  : bn
                  ? 'পাতালি (ল্যান্ডস্কেপ) করুন'
                  : 'Rotate to Landscape'
              }
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          )}

          {isLiveFullscreenMatch && (
            <button
              type="button"
              onClick={() => void toggleLandscapeFullscreen()}
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
              title={bn ? 'ফুলস্ক্রিন ল্যান্ডস্কেপ' : 'Fullscreen Landscape'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? (bn ? 'ছোট' : 'Exit') : bn ? 'ফুলস্ক্রিন' : 'Landscape'}
              </span>
            </button>
          )}

          {isLiveFullscreenMatch &&
            isHost &&
            (room.status === 'playing' || room.status === 'paused') && (
              <button
                type="button"
                onClick={() => void handlePauseToggle(room.status !== 'paused')}
                className="h-8 w-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 flex items-center justify-center transition cursor-pointer"
                title={room.status === 'paused' ? 'Resume' : 'Pause'}
              >
                {room.status === 'paused' ? (
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            )}

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`${
              isLiveFullscreenMatch ? 'h-8 w-8 rounded-lg' : 'min-h-[38px] min-w-[38px] rounded-xl'
            } bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer`}
            title={soundEnabled ? (bn ? 'সাউন্ড বন্ধ' : 'Mute') : bn ? 'সাউন্ড চালু' : 'Unmute'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobilePanelOpen(true);
              if (rightTab === 'chat') setUnreadChatCount(0);
            }}
            className={`relative ${
              isLiveFullscreenMatch
                ? 'h-8 px-2 rounded-lg'
                : 'lg:hidden min-h-[38px] px-2.5 rounded-xl'
            } bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
            <span className="tabular-nums text-[11px]">{orderedPlayers.length}</span>
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={busyAction === 'leave'}
            onClick={handleLeaveClick}
            className={`${
              isLiveFullscreenMatch
                ? 'h-8 px-2.5 rounded-lg'
                : 'min-h-[38px] px-2.5 sm:px-3.5 rounded-xl'
            } bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isHost && room.status !== 'finished' && room.status !== 'cancelled'
                ? bn
                  ? 'বন্ধ করুন'
                  : 'Close'
                : bn
                ? 'বের হন'
                : 'Leave'}
            </span>
          </button>
        </div>
      </header>

      {actionError && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Arena Body: Edge-to-Edge Landscape during Live Playable Match */}
      {isLiveFullscreenMatch && engine ? (
        <div className="relative flex-1 min-h-0 overflow-hidden bg-slate-950">
          {room.status === 'paused' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-2xl bg-amber-950/90 border border-amber-500/50 text-xs text-amber-200 flex items-center gap-3 shadow-xl">
              <span className="font-semibold">
                {bn ? 'ম্যাচ বিরতিতে আছে।' : 'Match is paused.'}
              </span>
              {isHost && (
                <button
                  type="button"
                  onClick={() => handlePauseToggle(false)}
                  className="h-7 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  {bn ? 'চালু করুন' : 'Resume'}
                </button>
              )}
            </div>
          )}

          {isRoyaleLandscapeLobby ? (
            <AnomahRoyaleLobby
              room={room}
              currentUser={currentUser}
              language={language}
              isHost={isHost}
              soundEnabled={soundEnabled}
              isCssRotated={useCssRotation}
              busyStart={busyAction === 'start'}
              onStartMatch={handleStart}
              onToggleReady={handleToggleReady}
              onSwitchTeam={handleSwitchTeam}
              onOpenInvite={() => {
                setInviteSearch('');
                setShowInviteModal(true);
              }}
            />
          ) : (
            <engine.component
              room={room}
              currentUser={currentUser}
              friendships={friendships}
              language={language}
              isHost={isHost}
              isSpectator={!isJoined}
              soundEnabled={soundEnabled}
              isCssRotated={useCssRotation}
              onCommitState={(params) => commitGameEngineState(room, params)}
              onFinishMatch={(params) => finishGameMatch(room, params)}
              onPauseToggle={handlePauseToggle}
              onLeaveRoom={handleLeaveConfirmed}
            />
          )}
        </div>
      ) : (
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {/* WAITING LOBBY */}
            {room.status === 'waiting' && (
              <div className="max-w-3xl w-full mx-auto space-y-5">
                {/* Prominent Room Code Share Card */}
                <div className="p-4 sm:p-5 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-400">
                      {bn ? 'রুম কোড (বন্ধুদের শেয়ার করুন)' : 'ROOM CODE · SHARE TO INVITE'}
                    </div>
                    <div className="text-2xl sm:text-3xl font-mono font-bold tracking-[0.22em] text-emerald-400 tabular-nums">
                      {room.roomCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>
                        {copiedCode ? (bn ? 'কপি হয়েছে' : 'Copied') : bn ? 'কোড কপি' : 'Copy Code'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInviteSearch('');
                        setShowInviteModal(true);
                      }}
                      className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{bn ? 'ইনভাইট' : 'Invite'}</span>
                    </button>
                  </div>
                </div>

                {/* Readiness Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {bn ? 'প্লেয়ার আসন ও প্রস্তুতি' : 'Players & Readiness'}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {readyCount}/{orderedPlayers.length} {bn ? 'প্রস্তুত' : 'ready'} ·{' '}
                      {orderedPlayers.length}/{room.maxPlayers} {bn ? 'আসন' : 'seated'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${readyPercent}%` }}
                    />
                  </div>
                </div>

                {/* Team Split Lobby (Team Battle / Squad vs Bots) OR Classic Seats Grid */}
                {isTeamMode ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(['alpha', 'bravo'] as const).map((teamKey) => {
                      const meta = ROYALE_TEAM_META[teamKey];
                      const isBravoBotTeam = teamFormat === 'squad_vs_bots' && teamKey === 'bravo';
                      const members = orderedPlayers.filter(
                        (p) => (p.profile.team || 'alpha') === teamKey
                      );
                      const isMyTeam = (mySeat?.team || 'alpha') === teamKey;
                      const maxPerTeam =
                        teamFormat === 'squad_vs_bots'
                          ? room.maxPlayers
                          : Math.ceil(room.maxPlayers / 2);

                      return (
                        <div
                          key={teamKey}
                          className={`rounded-3xl bg-slate-900 border p-4 space-y-3 ${
                            teamKey === 'alpha'
                              ? 'border-sky-500/40'
                              : 'border-rose-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                              <h4 className="text-sm font-bold text-white truncate">
                                {bn ? meta.nameBn : meta.nameEn}
                              </h4>
                              <span className="text-xs font-mono text-slate-400 tabular-nums">
                                {isBravoBotTeam
                                  ? `${room.settings?.botCount ?? 5} AI`
                                  : `${members.length}/${maxPerTeam}`}
                              </span>
                            </div>

                            {teamFormat === 'team_vs_team' && isJoined && !isMyTeam && (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleSwitchTeam(currentUser.userId, teamKey)}
                                className={`min-h-[32px] px-3 rounded-xl text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                                  teamKey === 'alpha'
                                    ? 'bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200'
                                    : 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200'
                                }`}
                              >
                                {bn ? 'এই দলে যান' : 'Join Team'}
                              </button>
                            )}
                          </div>

                          {isBravoBotTeam ? (
                            <div className="rounded-2xl bg-slate-950/70 border border-dashed border-rose-500/35 p-5 text-center space-y-1.5">
                              <div className="text-sm font-bold text-rose-300">
                                {room.settings?.botCount ?? 5}{' '}
                                {bn ? 'জন শত্রু AI যোদ্ধা' : 'Enemy AI Fighters'}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                {bn
                                  ? 'আপনাদের পুরো স্কোয়াড একসাথে এই দলের বিপক্ষে লড়াই করবে।'
                                  : 'Your entire squad fights together against this AI army.'}
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {members.map((entry) => {
                                const readyState = entry.profile.isReady || entry.profile.isHost;
                                const av =
                                  entry.profile.photoURL ||
                                  generateInitialAvatarDataUrl(entry.profile.displayName, {
                                    seed: entry.uid,
                                  });
                                const otherTeam: GameTeamId =
                                  teamKey === 'alpha' ? 'bravo' : 'alpha';

                                return (
                                  <div
                                    key={entry.uid}
                                    className="p-2.5 rounded-2xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2.5"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="relative shrink-0">
                                        <img
                                          src={av}
                                          alt={entry.profile.displayName}
                                          referrerPolicy="no-referrer"
                                          className={`w-10 h-10 rounded-full object-cover bg-slate-800 ring-2 ${
                                            teamKey === 'alpha' ? 'ring-sky-400' : 'ring-rose-400'
                                          }`}
                                        />
                                        {entry.profile.isHost ? (
                                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center">
                                            <Crown className="w-2.5 h-2.5" />
                                          </span>
                                        ) : (
                                          readyState && (
                                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center border-2 border-slate-950">
                                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                                            </span>
                                          )
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-white truncate">
                                          {entry.profile.displayName}
                                        </div>
                                        <div className="text-[10.5px] text-slate-400">
                                          {entry.profile.isHost
                                            ? bn
                                              ? 'হোস্ট'
                                              : 'Host'
                                            : entry.profile.isReady
                                            ? bn
                                              ? 'প্রস্তুত'
                                              : 'Ready'
                                            : bn
                                            ? 'অপেক্ষায়'
                                            : 'Waiting'}
                                        </div>
                                      </div>
                                    </div>

                                    {teamFormat === 'team_vs_team' && isHost && (
                                      <button
                                        type="button"
                                        disabled={Boolean(busyAction)}
                                        onClick={() =>
                                          void handleSwitchTeam(entry.uid, otherTeam)
                                        }
                                        className="min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-200 cursor-pointer shrink-0"
                                        title={bn ? 'অন্য দলে সরান' : 'Move to other team'}
                                      >
                                        {otherTeam === 'alpha'
                                          ? bn
                                            ? '→ নীল'
                                            : '→ Alpha'
                                          : bn
                                          ? '→ লাল'
                                          : '→ Bravo'}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}

                              {members.length < maxPerTeam && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInviteSearch('');
                                    setShowInviteModal(true);
                                  }}
                                  className="w-full min-h-[46px] px-3 rounded-2xl border border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950/40 text-xs font-medium text-slate-400 hover:text-white flex items-center justify-center gap-1.5 transition cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>{bn ? 'বন্ধুকে ইনভাইট করুন' : 'Invite Player'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {Array.from({ length: room.maxPlayers }).map((_, idx) => {
                    const seatNum = idx + 1;
                    const entry = orderedPlayers.find((p) => p.profile.seat === seatNum);
                    if (entry) {
                      const readyState = entry.profile.isReady || entry.profile.isHost;
                      const av =
                        entry.profile.photoURL ||
                        generateInitialAvatarDataUrl(entry.profile.displayName, {
                          seed: entry.uid,
                        });
                      return (
                        <div
                          key={entry.uid}
                          className={`p-4 rounded-2xl bg-slate-900 border flex flex-col items-center text-center gap-2.5 transition ${
                            readyState ? 'border-emerald-500/45' : 'border-slate-800'
                          }`}
                        >
                          <div className="relative">
                            <img
                              src={av}
                              alt={entry.profile.displayName}
                              referrerPolicy="no-referrer"
                              className={`w-14 h-14 rounded-full object-cover bg-slate-800 ring-2 ${
                                entry.profile.isHost
                                  ? 'ring-amber-400/70'
                                  : readyState
                                  ? 'ring-emerald-500/70'
                                  : 'ring-slate-700'
                              }`}
                            />
                            {entry.profile.isHost ? (
                              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                                <Crown className="w-3 h-3" />
                              </span>
                            ) : (
                              entry.profile.isReady && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center border-2 border-slate-900">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )
                            )}
                          </div>
                          <div className="min-w-0 w-full">
                            <div className="text-xs font-bold text-white truncate">
                              {entry.profile.displayName}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              {bn ? `আসন ${seatNum}` : `Seat ${seatNum}`} ·{' '}
                              <span className={readyState ? 'text-emerald-400 font-semibold' : ''}>
                                {entry.profile.isHost
                                  ? bn
                                    ? 'হোস্ট'
                                    : 'Host'
                                  : entry.profile.isReady
                                  ? bn
                                    ? 'প্রস্তুত'
                                    : 'Ready'
                                  : bn
                                  ? 'অপেক্ষায়'
                                  : 'Waiting'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={`empty-${seatNum}`}
                        type="button"
                        onClick={() => {
                          setInviteSearch('');
                          setShowInviteModal(true);
                        }}
                        className="p-4 rounded-2xl bg-slate-900/40 border border-dashed border-slate-800 hover:border-emerald-500/50 hover:bg-slate-900/80 flex flex-col items-center justify-center text-center gap-2 min-h-[136px] transition cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-full bg-slate-800 flex items-center justify-center text-slate-400">
                          <UserPlus className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-medium text-slate-400">
                          {bn ? `আসন ${seatNum} খালি` : `Invite Seat ${seatNum}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
                )}
              </div>
            )}

            {/* ACTIVE MATCH */}
            {(room.status === 'playing' || room.status === 'paused') && (
              <div className="max-w-4xl w-full mx-auto space-y-4">
                {room.status === 'paused' && (
                  <div className="px-4 py-3 rounded-2xl bg-amber-950/40 border border-amber-500/35 text-xs text-amber-200 flex items-center justify-between gap-3">
                    <span className="font-medium">
                      {bn
                        ? 'হোস্ট ম্যাচটি সাময়িক বিরতিতে রেখেছেন।'
                        : 'Match is currently paused by the host.'}
                    </span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => handlePauseToggle(false)}
                        className="min-h-[34px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {bn ? 'পুনরায় চালু' : 'Resume'}
                      </button>
                    )}
                  </div>
                )}

                {engine ? (
                  <engine.component
                    room={room}
                    currentUser={currentUser}
                    friendships={friendships}
                    language={language}
                    isHost={isHost}
                    isSpectator={!isJoined}
                    soundEnabled={soundEnabled}
                    onCommitState={(params) => commitGameEngineState(room, params)}
                    onFinishMatch={(params) => finishGameMatch(room, params)}
                    onPauseToggle={handlePauseToggle}
                    onLeaveRoom={handleLeaveConfirmed}
                  />
                ) : (
                  <div className="rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden">
                    <div className="p-6 sm:p-8 text-center space-y-5">
                      <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                        <Gamepad2 className="w-8 h-8" />
                      </div>
                      <div className="max-w-md mx-auto space-y-2">
                        <h3 className="text-lg font-bold text-white">
                          {bn ? 'মাল্টিপ্লেয়ার সেশন চালু আছে' : 'Live Session Active'}
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {bn
                            ? 'সব খেলোয়াড় রিয়েল-টাইমে যুক্ত আছেন এবং চ্যাট সক্রিয়। এই রুমের জন্য গেম বোর্ড যুক্ত হলে সেটি সরাসরি এই জায়গায় চলবে।'
                            : 'All players are synced in real time with live room chat enabled. Once a game module is attached to this room, the playable board mounts right here.'}
                        </p>
                      </div>

                      {/* Seated Avatars Strip */}
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                        {orderedPlayers.map(({ uid, profile }) => (
                          <div
                            key={uid}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950 border border-slate-800 text-xs"
                          >
                            <img
                              src={
                                profile.photoURL ||
                                generateInitialAvatarDataUrl(profile.displayName, { seed: uid })
                              }
                              alt={profile.displayName}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover"
                            />
                            <span className="text-white font-medium truncate max-w-[120px]">
                              {profile.displayName}
                            </span>
                            <span className="font-mono text-emerald-400 font-bold">
                              {profile.score}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {isHost && (
                      <div className="px-5 py-4 bg-slate-950/70 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handlePauseToggle(room.status !== 'paused')}
                          className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          {room.status === 'paused' ? (
                            <Play className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Pause className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span>
                            {room.status === 'paused'
                              ? bn
                                ? 'চালু করুন'
                                : 'Resume Match'
                              : bn
                              ? 'বিরতি দিন'
                              : 'Pause Match'}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 flex-1 sm:max-w-sm">
                          <select
                            value={selectedWinnerUid}
                            onChange={(e) => setSelectedWinnerUid(e.target.value)}
                            aria-label={bn ? 'বিজয়ী নির্বাচন করুন' : 'Select winner'}
                            className="flex-1 min-h-[42px] px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          >
                            <option value="">{bn ? 'ড্র (বিজয়ী নেই)' : 'Draw (No winner)'}</option>
                            {orderedPlayers.map((p) => (
                              <option key={p.uid} value={p.uid}>
                                {p.profile.displayName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busyAction === 'finish'}
                            onClick={handleFinishMatchManual}
                            className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {bn ? 'ম্যাচ শেষ' : 'End Match'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* FINISHED / CLOSED PODIUM */}
            {(room.status === 'finished' || room.status === 'cancelled') && (
              <div className="max-w-lg w-full mx-auto my-6 rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-center space-y-5">
                <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                  <Trophy className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-bold text-white">
                    {room.status === 'cancelled'
                      ? bn
                        ? 'রুমটি বন্ধ করা হয়েছে'
                        : 'Room Closed'
                      : room.winnerName
                      ? bn
                        ? `বিজয়ী: ${room.winnerName}`
                        : `Winner: ${room.winnerName}`
                      : bn
                      ? 'ম্যাচ সমাপ্ত হয়েছে'
                      : 'Match Completed'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {bn
                      ? 'ফলাফল ও পয়েন্ট আপনার ম্যাচ হিস্টোরিতে সংরক্ষিত হয়েছে।'
                      : 'Final standings and points are saved to your history.'}
                  </p>
                </div>

                <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl overflow-hidden text-left">
                  {orderedPlayers
                    .slice()
                    .sort((a, b) => b.profile.score - a.profile.score)
                    .map(({ uid, profile }, rank) => (
                      <div
                        key={uid}
                        className="px-4 py-3 bg-slate-950/60 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono font-bold text-slate-500 w-5 tabular-nums">
                            #{rank + 1}
                          </span>
                          <img
                            src={
                              profile.photoURL ||
                              generateInitialAvatarDataUrl(profile.displayName, { seed: uid })
                            }
                            alt={profile.displayName}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                          <span className="text-white font-semibold truncate flex items-center gap-1.5">
                            <span className="truncate">{profile.displayName}</span>
                            {room.winnerUid === uid && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                          {profile.score} {bn ? 'পয়েন্ট' : 'pts'}
                        </span>
                      </div>
                    ))}
                </div>

                <button
                  type="button"
                  onClick={onExitArena}
                  className="w-full sm:w-auto min-h-[44px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                >
                  {bn ? 'গেমিং জোনে ফিরুন' : 'Back to Gaming Zone'}
                </button>
              </div>
            )}
          </div>

          {/* Sticky Bottom Action Bar for Waiting Lobby */}
          {room.status === 'waiting' && (
            <div className="shrink-0 px-4 py-3 bg-slate-900/95 backdrop-blur-md border-t border-slate-800">
              <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-[11px] text-slate-400 text-center sm:text-left tabular-nums">
                  {isHost
                    ? readyCount === orderedPlayers.length && orderedPlayers.length > 0
                      ? bn
                        ? 'সবাই প্রস্তুত! এখন ম্যাচ শুরু করতে পারেন।'
                        : 'Everyone is ready. Start whenever you want.'
                      : bn
                      ? `${readyCount}/${orderedPlayers.length} জন প্রস্তুত হয়েছে।`
                      : `${readyCount}/${orderedPlayers.length} players ready.`
                    : mySeat?.isReady
                    ? bn
                      ? 'হোস্ট ম্যাচ শুরু করার অপেক্ষায়...'
                      : 'Waiting for the host to start...'
                    : bn
                    ? 'খেলায় প্রস্তুত হলে নিচের বাটনে ক্লিক করুন।'
                    : 'Tap Ready when you are set to play.'}
                </div>

                <div className="flex items-center gap-2">
                  {!isHost && isJoined && (
                    <button
                      type="button"
                      disabled={busyAction === 'ready'}
                      onClick={handleToggleReady}
                      className={`flex-1 sm:flex-none min-h-[44px] px-6 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        mySeat?.isReady
                          ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {mySeat?.isReady
                          ? bn
                            ? 'প্রস্তুত বাতিল'
                            : 'Cancel Ready'
                          : bn
                          ? 'আমি প্রস্তুত'
                          : 'Mark Ready'}
                      </span>
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      disabled={busyAction === 'start'}
                      onClick={handleStart}
                      className="flex-1 sm:flex-none min-h-[44px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
                    >
                      {busyAction === 'start' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      <span>{bn ? 'ম্যাচ শুরু করুন' : 'Start Match'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Side Panel */}
        <aside className="hidden lg:flex w-80 shrink-0 bg-slate-900/70 border-l border-slate-800 flex-col overflow-hidden">
          {sidePanelContent}
        </aside>
      </div>
      )}

      {/* Slide-Over Drawer for Players & Chat (All viewports in fullscreen match, mobile otherwise) */}
      {mobilePanelOpen && (
        <div
          className={`${useCssRotation ? 'absolute' : 'fixed'} inset-0 z-[55] flex justify-end ${
            isLiveFullscreenMatch ? '' : 'lg:hidden'
          }`}
        >
          <div
            className={`${useCssRotation ? 'absolute' : 'fixed'} inset-0 bg-black/70 ${
              isLiveFullscreenMatch ? '' : 'backdrop-blur-xs'
            }`}
            onClick={() => setMobilePanelOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[88vw] h-full bg-slate-900 border-l border-slate-800 flex flex-col">
            <div className="h-12 px-3.5 border-b border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-white">
                {bn ? 'খেলোয়াড় ও রুম চ্যাট' : 'Players & Room Chat'}
              </span>
              <button
                type="button"
                onClick={() => setMobilePanelOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{sidePanelContent}</div>
          </aside>
        </div>
      )}

      {/* Host Close Room Confirm Modal */}
      {confirmCloseHost && (
        <div
          className={`${useCssRotation ? 'absolute' : 'fixed'} inset-0 z-[60] bg-black/75 ${
            isLiveFullscreenMatch ? '' : 'backdrop-blur-xs'
          } flex items-center justify-center p-4`}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white">
                {bn ? 'রুমটি বন্ধ করতে চান?' : 'Close this room?'}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {bn
                  ? 'আপনি হোস্ট। বের হলে সবার জন্য এই রুমটি বন্ধ হয়ে যাবে।'
                  : 'As host, leaving will close the lobby for all connected players.'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCloseHost(false)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {bn ? 'না, থাকুন' : 'Stay'}
              </button>
              <button
                type="button"
                disabled={busyAction === 'leave'}
                onClick={handleLeaveConfirmed}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {busyAction === 'leave' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{bn ? 'হ্যাঁ, বন্ধ করুন' : 'Close Room'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Friends Modal */}
      {showInviteModal && (
        <div
          className={`${useCssRotation ? 'absolute' : 'fixed'} inset-0 z-[65] bg-black/75 ${
            isLiveFullscreenMatch ? '' : 'backdrop-blur-xs'
          } flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in`}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm max-h-[88%] bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {bn ? 'বন্ধুকে ইনভাইট পাঠান' : 'Invite Friends'}
              </h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Quick Copy Code Bar */}
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400 pl-1">
                  {bn ? 'কোড:' : 'Code:'}{' '}
                  <span className="font-mono font-bold text-emerald-400 tracking-wider">
                    {room.roomCode}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[32px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCode ? (bn ? 'কপি' : 'Copied') : bn ? 'কপি' : 'Copy'}</span>
                </button>
              </div>

              {/* Friend Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                  placeholder={bn ? 'বন্ধুর নাম খুঁজুন...' : 'Search friends...'}
                  className="w-full min-h-[38px] pl-9 pr-3 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-0.5">
                {acceptedFriends.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                    <p>
                      {bn
                        ? 'ইনভাইট করার মতো কোনো বন্ধু পাওয়া যায়নি।'
                        : 'No matching friends available right now.'}
                    </p>
                  </div>
                ) : (
                  acceptedFriends.map((fr) => {
                    const alreadyInvited = invitedSet.has(fr.uid);
                    return (
                      <div
                        key={fr.uid}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={
                              fr.photoURL ||
                              generateInitialAvatarDataUrl(fr.displayName, { seed: fr.uid })
                            }
                            alt={fr.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover bg-slate-800 shrink-0"
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            {fr.displayName}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyInvited || invitingUid === fr.uid}
                          onClick={() => handleInviteFriend(fr.uid, fr.displayName)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                            alreadyInvited
                              ? 'bg-slate-800 text-emerald-400 cursor-default'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          {alreadyInvited
                            ? bn
                              ? 'পাঠানো'
                              : 'Invited'
                            : invitingUid === fr.uid
                            ? '...'
                            : bn
                            ? 'ইনভাইট'
                            : 'Invite'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
