import { useState, useEffect, useRef, useMemo } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { formatLastSeenStatus } from '../services/chatService';
import { isSuperAdmin } from '../services/adminService';
import { DEFAULT_DELETED_AVATAR, generateInitialAvatarDataUrl } from '../utils/avatarUtils';
import type { ChatRoom, DirectoryUser, UserProfile } from '../types/chat';
import { AppLogo } from './AppLogo';
import { EventBanner } from './EventBanner';
import {
  MessageSquarePlus,
  Search,
  Globe,
  Settings,
  LogOut,
  Users,
  CheckCheck,
  MessageCircle,
  Shield,
  MoreVertical,
  X,
  ArrowLeft,
  ScanLine,
  LifeBuoy,
  Info,
} from 'lucide-react';

interface SidebarProps {
  chats: ChatRoom[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onOpenNewChat: () => void;
  onSearchUsersGlobally?: (query: string) => void;
  onOpenProfile: () => void;
  onOpenShare: () => void;
  onOpenSupport?: () => void;
  onOpenAbout?: () => void;
  onOpenRequests?: () => void;
  onOpenQrScanner?: () => void;
  pendingRequestsCount?: number;
  onOpenAdmin?: () => void;
  ghostUser?: UserProfile | null;
  onExitGhostMode?: () => void;
}

export function Sidebar({
  chats,
  activeChatId,
  onSelectChat,
  onOpenNewChat,
  onSearchUsersGlobally,
  onOpenProfile,
  onOpenShare,
  onOpenSupport,
  onOpenAbout,
  onOpenRequests: _onOpenRequests,
  onOpenQrScanner,
  pendingRequestsCount: _pendingRequestsCount = 0,
  onOpenAdmin,
  ghostUser,
  onExitGhostMode,
}: SidebarProps) {
  const { user, firebaseUser, signOutUser, userSessions } = useAuth();
  const { features } = usePlatform();
  const deviceAttentionCount = userSessions.filter(
    (s) => s.status === 'pending_approval' || (s.status === 'active' && s.adminAlertPending)
  ).length;
  const { language, t } = useLanguage();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'direct' | 'group'>('all');
  const [liveUsersMap, setLiveUsersMap] = useState<Record<string, DirectoryUser>>({});
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close 3-dot menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    }
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showMenu]);

  // Real-time live presence listener strictly for current direct chat partners (privacy-first, no global directory dump)
  const directPartnerIdsKey = useMemo(() => {
    const effectiveUid = (ghostUser || user)?.userId;
    const ids = new Set<string>();
    chats.forEach((c) => {
      if (c.type === 'direct') {
        const pid = c.participantIds.find((id) => id !== effectiveUid);
        if (pid) ids.add(pid);
      }
    });
    return Array.from(ids).sort().join(',');
  }, [chats, ghostUser, user]);

  useEffect(() => {
    if (!directPartnerIdsKey) {
      setLiveUsersMap({});
      return;
    }
    const partnerIds = directPartnerIdsKey.split(',').filter(Boolean);
    const unsubs = partnerIds.map((pid) =>
      onSnapshot(
        doc(db, 'directory', pid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as DirectoryUser;
            setLiveUsersMap((prev) => ({ ...prev, [pid]: data }));
          }
        },
        (error) => {
          console.warn('Partner presence listener warning:', error);
        }
      )
    );
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [directPartnerIdsKey]);

  const getChatDisplay = (chat: ChatRoom) => {
    if (chat.type === 'group') {
      return {
        name: chat.name || t('filterGroup'),
        photo: chat.groupPhoto || `https://api.dicebear.com/7.x/identicon/svg?seed=${chat.id}&backgroundColor=0f172a`,
        isOnline: false,
        about: t('membersCount', { count: chat.participantIds.length }),
      };
    }

    // Direct chat: find partner
    const effectiveUser = ghostUser || user;
    const partnerId = chat.participantIds.find((id) => id !== effectiveUser?.userId) || chat.participantIds[0];
    const liveProfile = liveUsersMap[partnerId];
    const details = chat.participantDetails?.[partnerId];
    const presence = liveProfile
      ? formatLastSeenStatus(liveProfile.lastSeen, liveProfile.isOnline)
      : { isOnline: false, statusText: t('offline') };

    const isDeleted = Boolean(
      liveProfile?.status === 'scheduled_for_deletion' ||
      liveProfile?.status === 'deleted' ||
      details?.status === 'scheduled_for_deletion' ||
      details?.status === 'deleted'
    );

    const isSuspended = !isDeleted && Boolean(
      chat.isSuspended ||
      liveProfile?.isBanned ||
      details?.isBanned
    );

    const displayName = isDeleted
      ? t('deletedAccountName')
      : liveProfile?.displayName || details?.displayName || (language === 'bn' ? 'ব্যবহারকারী' : 'User');

    const photoURL = isDeleted
      ? DEFAULT_DELETED_AVATAR
      : liveProfile?.photoURL ||
        details?.photoURL ||
        generateInitialAvatarDataUrl(displayName, { seed: partnerId });

    return {
      name: displayName,
      photo: photoURL,
      isOnline: presence.isOnline && !isSuspended && !isDeleted,
      isSuspended,
      isDeleted,
      about: isDeleted
        ? t('deletedAccountStatus')
        : liveProfile?.about || (liveProfile?.username ? `@${liveProfile.username}` : ''),
    };
  };

  const effectiveFilter = features.allowChatFilterTabs ? filter : 'all';
  const filteredChats = chats.filter((chat) => {
    if (effectiveFilter === 'direct' && chat.type !== 'direct') return false;
    if (effectiveFilter === 'group' && chat.type !== 'group') return false;
    if (!search.trim()) return true;

    const display = getChatDisplay(chat);
    return (
      display.name.toLowerCase().includes(search.toLowerCase()) ||
      chat.lastMessageText?.toLowerCase().includes(search.toLowerCase())
    );
  });

  const formatTime = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const now = new Date();
    const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

    if (diffHours < 24 && date.getDate() === now.getDate()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffHours < 48) {
      return t('yesterday');
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const displayUser = ghostUser || user;

  return (
    <aside className="w-full md:w-80 lg:w-[336px] bg-slate-900 border-r border-slate-800 flex flex-col h-full select-none shrink-0">
      {/* Messenger Top Header (Clean on Desktop with NavRail, Brand + Avatar on Mobile PWA) */}
      <div className="h-14 md:h-16 px-4 bg-slate-900/95 border-b border-slate-800/80 flex items-center justify-between shrink-0">
        {/* Left Brand / Ghost Mode Header */}
        {ghostUser ? (
          <div
            onClick={onExitGhostMode}
            className="flex items-center gap-2.5 p-1 -ml-1 rounded-2xl ring-1 ring-sky-500/40 bg-sky-950/20 hover:bg-sky-950/35 cursor-pointer transition max-w-[215px]"
            title={language === 'bn' ? 'গোস্ট মোড থেকে অ্যাডমিন প্যানেলে ফিরুন' : 'Exit Ghost Mode'}
          >
            <div className="relative shrink-0">
              <img
                src={
                  displayUser?.photoURL ||
                  generateInitialAvatarDataUrl(displayUser?.displayName || displayUser?.email || 'A', {
                    seed: displayUser?.userId,
                  })
                }
                alt={displayUser?.displayName || 'User'}
                className="w-8 h-8 rounded-full object-cover border border-sky-400 bg-slate-800"
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-sky-400 rounded-full border-2 border-slate-900" />
            </div>
            <div className="truncate">
              <span className="text-[13px] font-bold text-white block truncate leading-tight">
                {displayUser?.displayName}
              </span>
              <span className="text-[11px] block font-medium leading-tight mt-0.5 text-sky-300">
                {language === 'bn' ? 'ইনবক্স পরিদর্শন' : 'Ghost Inbox'}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <AppLogo className="w-8 h-8 shrink-0 md:hidden" />
            <div className="min-w-0">
              <h1 className="text-[17px] font-bold tracking-tight text-white truncate leading-none">
                {t('appName')}
              </h1>
              <span className="text-[11px] text-emerald-400 font-medium md:hidden block mt-0.5 truncate">
                {displayUser?.displayName}
              </span>
            </div>
          </div>
        )}

        {/* Right Header Actions */}
        <div className="flex items-center gap-1 relative" ref={menuRef}>
          {/* Desktop Primary Compose Action (Mobile uses thumb-friendly Floating + Button) */}
          {!ghostUser && (
            <button
              type="button"
              onClick={onOpenNewChat}
              className="hidden md:flex min-w-[38px] min-h-[38px] p-2 rounded-xl text-slate-300 hover:text-emerald-400 hover:bg-slate-800 transition cursor-pointer items-center justify-center"
              title={t('newChatTooltip')}
            >
              <MessageSquarePlus className="w-[18px] h-[18px]" />
            </button>
          )}

          {/* Mobile Avatar Shortcut to Profile */}
          {!ghostUser && (
            <button
              type="button"
              onClick={onOpenProfile}
              className="md:hidden relative p-1 rounded-full hover:bg-slate-800/70 transition cursor-pointer"
              title={t('openProfileTooltip')}
            >
              <img
                src={
                  displayUser?.photoURL ||
                  generateInitialAvatarDataUrl(displayUser?.displayName || displayUser?.email || 'A', {
                    seed: displayUser?.userId,
                  })
                }
                alt={displayUser?.displayName || 'User'}
                className="w-8 h-8 rounded-full object-cover border border-slate-700 bg-slate-800"
              />
              <span className="absolute bottom-1 right-1 w-2 h-2 bg-emerald-500 rounded-full border border-slate-900" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            className={`relative min-w-[38px] min-h-[38px] p-2 rounded-xl transition cursor-pointer flex items-center justify-center ${
              showMenu
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Menu"
          >
            <MoreVertical className="w-[18px] h-[18px]" />
            {!ghostUser && deviceAttentionCount > 0 && (
              <span className="md:hidden absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>

          {/* Messenger Dropdown Menu */}
          {showMenu && (
            <div className="absolute right-0 top-12 z-50 w-56 bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl py-1.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100">
              {ghostUser && onExitGhostMode && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onExitGhostMode();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-[13px] bg-sky-950/50 text-sky-300 hover:bg-sky-900/60 hover:text-white flex items-center gap-2.5 cursor-pointer font-semibold transition border-b border-slate-800"
                >
                  <ArrowLeft className="w-4 h-4 text-sky-400" />
                  <span>{t('exitGhostModeBtn')}</span>
                </button>
              )}

              {/* Settings */}
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenProfile();
                }}
                className="w-full px-3.5 py-2.5 text-left text-[13px] text-slate-200 hover:bg-slate-800 hover:text-white flex items-center justify-between cursor-pointer font-medium transition"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-slate-400" />
                  <span>{t('settingsTitle')}</span>
                </span>
                {!ghostUser && deviceAttentionCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                )}
              </button>

              {/* Scan QR Code */}
              {!ghostUser && features.enableQrScanner && onOpenQrScanner && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenQrScanner();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-[13px] text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 cursor-pointer font-medium transition"
                >
                  <ScanLine className="w-4 h-4 text-sky-400" />
                  <span>{language === 'bn' ? 'QR কোড স্ক্যান করুন' : 'Scan QR Code'}</span>
                </button>
              )}

              {/* Share App Link */}
              {features.enableProfileShare && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenShare();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-[13px] text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 cursor-pointer font-medium transition"
                >
                  <Globe className="w-4 h-4 text-emerald-400" />
                  <span>{t('shareLinkBtn')}</span>
                </button>
              )}

              {/* Support & Help Desk */}
              {!ghostUser && features.enableSupportDesk && onOpenSupport && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenSupport();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-[13px] text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 cursor-pointer font-medium transition"
                >
                  <LifeBuoy className="w-4 h-4 text-amber-400" />
                  <span>{language === 'bn' ? 'সাপোর্ট ও রিপোর্ট' : 'Support Desk'}</span>
                </button>
              )}

              {/* About Anomah Chat */}
              {features.enableAboutPage && onOpenAbout && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenAbout();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-[13px] text-slate-200 hover:bg-slate-800 hover:text-white flex items-center gap-2.5 cursor-pointer font-medium transition"
                >
                  <Info className="w-4 h-4 text-emerald-400" />
                  <span>{language === 'bn' ? 'অ্যাপ সম্পর্কে (About)' : 'About Anomah Chat'}</span>
                </button>
              )}

              {/* Super Admin Console */}
              {isSuperAdmin(user?.email) && Boolean(firebaseUser?.emailVerified) && onOpenAdmin && (
                <>
                  <div className="h-px bg-slate-800 my-1 mx-2" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onOpenAdmin();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-[13px] text-emerald-300 hover:bg-emerald-950/40 hover:text-emerald-200 flex items-center gap-2.5 cursor-pointer font-semibold transition"
                  >
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <span>{t('superAdminBadge')}</span>
                  </button>
                </>
              )}

              <div className="h-px bg-slate-800 my-1 mx-2" />

              {/* Logout */}
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  signOutUser();
                }}
                className="w-full px-3.5 py-2.5 text-left text-[13px] text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 cursor-pointer font-medium transition"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('logoutBtn')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Global Admin Event / Wish Banner (sidebar_top placement) */}
      <EventBanner placement="sidebar_top" />

      {/* Search & Filter Tabs */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/60 bg-slate-900/30 space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[38px] pl-9 pr-8 py-2 bg-slate-800/70 border border-slate-700/50 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {!ghostUser &&
          onSearchUsersGlobally &&
          search.trim().length >= 2 &&
          (features.allowUsernameSearch || features.allowPhoneDiscovery) && (
            <button
              type="button"
              onClick={() => {
                const q = search.trim();
                setSearch('');
                onSearchUsersGlobally(q);
              }}
              className="w-full px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-300 text-[11px] font-semibold flex items-center justify-between gap-2 transition cursor-pointer"
            >
              <span className="truncate">
                {language === 'bn'
                  ? `সকল ইউজার থেকে “${search.trim()}” খুঁজুন`
                  : `Search all users for “${search.trim()}”`}
              </span>
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

        {/* Segmented Filter Tabs */}
        {features.allowChatFilterTabs && (
          <div className="flex bg-slate-950/60 p-1 rounded-xl border border-slate-800/80 text-xs">
            {(['all', 'direct', 'group'] as const).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setFilter(tag)}
                className={`flex-1 py-1.5 rounded-lg font-medium transition cursor-pointer text-center ${
                  filter === tag
                    ? 'bg-slate-800 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tag === 'all' ? t('filterAll') : tag === 'direct' ? t('filterDirect') : t('filterGroup')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Conversations List */}
      <div
        id="sidebar-chat-list"
        className="flex-1 overflow-y-auto divide-y divide-slate-800/20 pb-24 md:pb-2"
      >
        {filteredChats.length === 0 ? (
          <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center h-full">
            <div className="w-12 h-12 rounded-full bg-slate-800/60 flex items-center justify-center text-slate-400 mb-3">
              <MessageCircle className="w-6 h-6 stroke-[1.5]" />
            </div>
            <p className="text-[13px] font-semibold text-slate-300 mb-1">{t('noChatsFound')}</p>
            <p className="text-xs text-slate-500 mb-4 max-w-[220px] leading-relaxed">
              {t('noChatsSubtitle')}
            </p>
            <button
              type="button"
              onClick={() => {
                const q = search.trim();
                if (q.length >= 2 && onSearchUsersGlobally && !ghostUser) {
                  setSearch('');
                  onSearchUsersGlobally(q);
                } else {
                  onOpenNewChat();
                }
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>
                {search.trim().length >= 2 && !ghostUser
                  ? language === 'bn'
                    ? 'সকল ইউজার থেকে খুঁজুন'
                    : 'Search All Users'
                  : t('startChatting')}
              </span>
            </button>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const display = getChatDisplay(chat);
            const isActive = chat.id === activeChatId;
            const viewerId = displayUser?.userId;
            const isSentByMe = Boolean(viewerId && chat.lastMessageSenderId === viewerId);
            const lastReadBy = Array.isArray(chat.lastMessageReadBy) ? chat.lastMessageReadBy : [];
            const isLastMessageSeen = Boolean(
              isSentByMe && viewerId && lastReadBy.some((id) => id !== viewerId)
            );
            const isUnreadForMe = Boolean(
              !isSentByMe &&
              !isActive &&
              !ghostUser &&
              viewerId &&
              chat.lastMessageSenderId &&
              chat.lastMessageSenderId !== 'system' &&
              Array.isArray(chat.lastMessageReadBy) &&
              !chat.lastMessageReadBy.includes(viewerId)
            );

            return (
              <div
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                className={`group flex items-center gap-3 px-3.5 py-3 transition cursor-pointer ${
                  isActive
                    ? 'chat-list-item-active text-white'
                    : 'hover:bg-slate-800/45'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={display.photo}
                    alt={display.name}
                    className="w-11 h-11 rounded-full object-cover bg-slate-800 border border-slate-700/60"
                  />
                  {chat.type === 'group' ? (
                    <span className="absolute -bottom-0.5 -right-0.5 p-0.5 bg-emerald-700 rounded-full text-white">
                      <Users className="w-2.5 h-2.5" />
                    </span>
                  ) : display.isOnline ? (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-slate-900" />
                  ) : null}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[14px] font-semibold text-white truncate">
                        {display.name}
                      </span>
                      {display.isDeleted ? (
                        <span className="text-[11px] text-rose-400 font-medium shrink-0">
                          · {t('deletedAccountStatus')}
                        </span>
                      ) : display.isSuspended ? (
                        <span className="text-[11px] text-amber-400 font-medium shrink-0">
                          · {t('userUnavailableBadge')}
                        </span>
                      ) : null}
                    </div>
                    <span className={`text-[11px] shrink-0 tabular-nums font-medium ${isUnreadForMe ? 'text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                      {formatTime(chat.lastMessageTime || chat.updatedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-400 gap-2">
                    <div className={`flex items-center gap-1 truncate text-[12.5px] ${isUnreadForMe ? 'text-emerald-200 font-semibold' : ''}`}>
                      {isSentByMe && (
                        <CheckCheck
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isLastMessageSeen ? 'text-sky-400' : 'text-slate-500'
                          }`}
                        />
                      )}
                      <span className="truncate">{chat.lastMessageText || t('noMessageYet')}</span>
                    </div>

                    {isUnreadForMe && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                        title={language === 'bn' ? 'নতুন অপঠিত বার্তা' : 'Unread message'}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
