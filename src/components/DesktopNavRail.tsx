import { useEffect, useState } from 'react';
import {
  MessageCircle,
  Mail,
  Gamepad2,
  UserCheck,
  ScanLine,
  QrCode,
  Shield,
  Settings,
  ArrowLeft,
} from 'lucide-react';
import { AppLogo } from './AppLogo';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import {
  getActiveDecoration,
  getReadableTextColorForHex,
  normalizeNavButtonOrder,
  sanitizeHexColor,
} from '../services/eventStudioService';
import type { NavButtonDecoration, NavButtonId, UserProfile } from '../types/chat';
import { generateInitialAvatarDataUrl } from '../utils/avatarUtils';

interface DesktopNavRailProps {
  displayUser: UserProfile | null;
  ghostUser?: UserProfile | null;
  activeView: 'chats' | 'mail' | 'games';
  unreadMailCount?: number;
  pendingGameInvitesCount?: number;
  pendingRequestsCount: number;
  deviceAttentionCount: number;
  canAccessAdminPanel: boolean;
  onFocusChats: () => void;
  onOpenMail: () => void;
  onOpenGames?: () => void;
  onOpenRequests: () => void;
  onOpenQrScanner: () => void;
  onOpenShare: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onExitGhostMode?: () => void;
}

function renderNavDecoration(
  deco: NavButtonDecoration | null,
  hasCounterBadge: boolean
) {
  if (!deco) return null;
  if (deco.emoji) {
    return (
      <span
        className={`pointer-events-none absolute top-0.5 text-[12px] leading-none drop-shadow-xs ${
          hasCounterBadge ? 'left-1.5' : 'right-1.5'
        } ${deco.pulse ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      >
        {deco.emoji}
      </span>
    );
  }
  if (deco.badgeText) {
    const bg = sanitizeHexColor(deco.badgeBgColor, '#10b981');
    return (
      <span
        className={`pointer-events-none absolute top-0.5 px-1 py-0.5 rounded text-[8px] font-extrabold leading-none shadow ${
          hasCounterBadge ? 'left-1' : 'right-1'
        } ${deco.pulse ? 'animate-pulse' : ''}`}
        style={{ backgroundColor: bg, color: getReadableTextColorForHex(bg) }}
      >
        {deco.badgeText}
      </span>
    );
  }
  if (deco.pulse && !hasCounterBadge) {
    return (
      <span
        className="pointer-events-none absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse"
        aria-hidden="true"
      />
    );
  }
  return null;
}

export function DesktopNavRail({
  displayUser,
  ghostUser,
  activeView,
  unreadMailCount = 0,
  pendingGameInvitesCount = 0,
  pendingRequestsCount,
  deviceAttentionCount,
  canAccessAdminPanel,
  onFocusChats,
  onOpenMail,
  onOpenGames,
  onOpenRequests,
  onOpenQrScanner,
  onOpenShare,
  onOpenAdmin,
  onOpenSettings,
  onOpenProfile,
  onExitGhostMode,
}: DesktopNavRailProps) {
  const { language, t } = useLanguage();
  const { features, eventUiStudio } = usePlatform();
  const bn = language === 'bn';
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!eventUiStudio.tieDecorationsToBannerSchedule) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [eventUiStudio.tieDecorationsToBannerSchedule]);

  const orderedButtons = normalizeNavButtonOrder(eventUiStudio.navButtonOrder);

  const resolveTitle = (fallback: string, deco: NavButtonDecoration | null) => {
    if (!deco) return fallback;
    const custom = bn ? deco.tooltipBn || deco.tooltipEn : deco.tooltipEn || deco.tooltipBn;
    return custom || fallback;
  };

  const renderTopButton = (id: NavButtonId) => {
    const deco = getActiveDecoration(eventUiStudio, id, nowMs);

    switch (id) {
      case 'chats':
        return (
          <button
            key="chats"
            type="button"
            onClick={onFocusChats}
            className={`relative w-full min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              activeView === 'chats'
                ? 'bg-emerald-500/12 text-emerald-400'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
            title={resolveTitle(bn ? 'চ্যাট' : 'Chats', deco)}
          >
            <MessageCircle className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'চ্যাট' : 'Chats'}
            </span>
            {renderNavDecoration(deco, false)}
          </button>
        );

      case 'mail':
        if (!features.enableMailSystem) return null;
        return (
          <button
            key="mail"
            type="button"
            onClick={onOpenMail}
            className={`relative w-full min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              activeView === 'mail'
                ? 'bg-emerald-500/12 text-emerald-400'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
            title={resolveTitle('Anomah Mail (@anomah.me)', deco)}
          >
            <Mail className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'মেইল' : 'Mail'}
            </span>
            {unreadMailCount > 0 && (
              <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                {unreadMailCount > 99 ? '99+' : unreadMailCount}
              </span>
            )}
            {renderNavDecoration(deco, unreadMailCount > 0)}
          </button>
        );

      case 'friends':
        if (ghostUser || !features.enableFriendsSystem) return null;
        return (
          <button
            key="friends"
            type="button"
            onClick={onOpenRequests}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={resolveTitle(bn ? 'ফ্রেন্ডস ও রিকোয়েস্ট' : 'Friends & Requests', deco)}
          >
            <UserCheck className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'ফ্রেন্ডস' : 'Friends'}
            </span>
            {pendingRequestsCount > 0 && (
              <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                {pendingRequestsCount > 99 ? '99+' : pendingRequestsCount}
              </span>
            )}
            {renderNavDecoration(deco, pendingRequestsCount > 0)}
          </button>
        );

      case 'scan':
        if (ghostUser || !features.enableQrScanner) return null;
        return (
          <button
            key="scan"
            type="button"
            onClick={onOpenQrScanner}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={resolveTitle(bn ? 'QR স্ক্যান করুন' : 'Scan QR Code', deco)}
          >
            <ScanLine className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'স্ক্যান' : 'Scan'}
            </span>
            {renderNavDecoration(deco, false)}
          </button>
        );

      case 'share':
        if (!features.enableProfileShare) return null;
        return (
          <button
            key="share"
            type="button"
            onClick={onOpenShare}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={resolveTitle(t('shareLinkBtn'), deco)}
          >
            <QrCode className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'শেয়ার' : 'Share'}
            </span>
            {renderNavDecoration(deco, false)}
          </button>
        );

      case 'admin':
        if (!canAccessAdminPanel) return null;
        return (
          <button
            key="admin"
            type="button"
            onClick={onOpenAdmin}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-emerald-400 hover:bg-emerald-500/12 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={resolveTitle(t('superAdminBadge'), deco)}
          >
            <Shield className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'অ্যাডমিন' : 'Admin'}
            </span>
            {renderNavDecoration(deco, false)}
          </button>
        );

      default:
        return null;
    }
  };

  const settingsDeco = getActiveDecoration(eventUiStudio, 'settings', nowMs);

  return (
    <nav
      aria-label={bn ? 'প্রধান নেভিগেশন' : 'Primary navigation'}
      className="hidden md:flex flex-col items-center justify-between w-[68px] py-3.5 bg-slate-950 border-r border-slate-800/80 select-none shrink-0 z-20"
    >
      {/* Top Zone: Brand Mark & Admin-Ordered Primary Destinations */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        <button
          type="button"
          onClick={onFocusChats}
          className="p-1 rounded-2xl hover:bg-slate-800/60 transition cursor-pointer mb-1"
          title={t('appName')}
        >
          <AppLogo className="w-9 h-9" />
        </button>

        <div className="w-7 h-px bg-slate-800/80 mb-1" />

        {orderedButtons.map((id) => renderTopButton(id))}

        {!ghostUser && features.enableGamingZone && onOpenGames && (
          <button
            key="games"
            type="button"
            onClick={onOpenGames}
            className={`relative w-full min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              activeView === 'games'
                ? 'bg-emerald-500/12 text-emerald-400'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
            title={bn ? 'গেমিং জোন' : 'Gaming Zone'}
          >
            <Gamepad2 className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'গেমস' : 'Games'}
            </span>
            {pendingGameInvitesCount > 0 && (
              <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                {pendingGameInvitesCount > 99 ? '99+' : pendingGameInvitesCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Bottom Zone: Settings & User Profile */}
      <div className="flex flex-col items-center gap-2 w-full px-1.5">
        {ghostUser && onExitGhostMode ? (
          <button
            type="button"
            onClick={onExitGhostMode}
            className="w-full min-h-[46px] py-1.5 px-1 rounded-xl bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={t('exitGhostModeBtn')}
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'ফিরুন' : 'Exit'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenSettings}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={resolveTitle(t('settingsTitle'), settingsDeco)}
          >
            <Settings className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'সেটিংস' : 'Settings'}
            </span>
            {deviceAttentionCount > 0 && (
              <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-amber-400" />
            )}
            {renderNavDecoration(settingsDeco, deviceAttentionCount > 0)}
          </button>
        )}

        <button
          type="button"
          onClick={ghostUser && onExitGhostMode ? onExitGhostMode : onOpenProfile}
          className="relative p-0.5 rounded-full hover:ring-2 hover:ring-emerald-500/50 transition cursor-pointer"
          title={ghostUser ? t('exitGhostModeBtn') : t('openProfileTooltip')}
        >
          <img
            src={
              displayUser?.photoURL ||
              generateInitialAvatarDataUrl(displayUser?.displayName || displayUser?.email || 'A', {
                seed: displayUser?.userId,
              })
            }
            alt={displayUser?.displayName || 'Profile'}
            className={`w-9 h-9 rounded-full object-cover border bg-slate-800 ${
              ghostUser ? 'border-sky-400' : 'border-slate-700'
            }`}
          />
          <span
            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-slate-950 ${
              ghostUser ? 'bg-sky-400' : 'bg-emerald-500'
            }`}
          />
        </button>
      </div>
    </nav>
  );
}

