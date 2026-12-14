import {
  MessageCircle,
  Mail,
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
import type { UserProfile } from '../types/chat';
import { generateInitialAvatarDataUrl } from '../utils/avatarUtils';

interface DesktopNavRailProps {
  displayUser: UserProfile | null;
  ghostUser?: UserProfile | null;
  activeView: 'chats' | 'mail';
  unreadMailCount?: number;
  pendingRequestsCount: number;
  deviceAttentionCount: number;
  canAccessAdminPanel: boolean;
  onFocusChats: () => void;
  onOpenMail: () => void;
  onOpenRequests: () => void;
  onOpenQrScanner: () => void;
  onOpenShare: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onExitGhostMode?: () => void;
}

export function DesktopNavRail({
  displayUser,
  ghostUser,
  activeView,
  unreadMailCount = 0,
  pendingRequestsCount,
  deviceAttentionCount,
  canAccessAdminPanel,
  onFocusChats,
  onOpenMail,
  onOpenRequests,
  onOpenQrScanner,
  onOpenShare,
  onOpenAdmin,
  onOpenSettings,
  onOpenProfile,
  onExitGhostMode,
}: DesktopNavRailProps) {
  const { language, t } = useLanguage();
  const { features } = usePlatform();
  const bn = language === 'bn';

  return (
    <nav
      aria-label={bn ? 'প্রধান নেভিগেশন' : 'Primary navigation'}
      className="hidden md:flex flex-col items-center justify-between w-[68px] py-3.5 bg-slate-950 border-r border-slate-800/80 select-none shrink-0 z-20"
    >
      {/* Top Zone: Brand Mark & Dynamic Auto-Reflow Primary Destinations */}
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

        {/* Chats */}
        <button
          type="button"
          onClick={onFocusChats}
          className={`w-full min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
            activeView === 'chats'
              ? 'bg-emerald-500/12 text-emerald-400'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
          title={bn ? 'চ্যাট' : 'Chats'}
        >
          <MessageCircle className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
            {bn ? 'চ্যাট' : 'Chats'}
          </span>
        </button>

        {/* Anomah Mail (@anomah.me) - Auto-reflows when disabled */}
        {!ghostUser && features.enableMailSystem && (
          <button
            type="button"
            onClick={onOpenMail}
            className={`relative w-full min-h-[46px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              activeView === 'mail'
                ? 'bg-emerald-500/12 text-emerald-400'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
            title="Anomah Mail (@anomah.me)"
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
          </button>
        )}

        {/* Friends & Requests */}
        {!ghostUser && features.enableFriendsSystem && (
          <button
            type="button"
            onClick={onOpenRequests}
            className="relative w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={bn ? 'ফ্রেন্ডস ও রিকোয়েস্ট' : 'Friends & Requests'}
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
          </button>
        )}

        {/* Scan QR Code */}
        {!ghostUser && features.enableQrScanner && (
          <button
            type="button"
            onClick={onOpenQrScanner}
            className="w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={bn ? 'QR স্ক্যান করুন' : 'Scan QR Code'}
          >
            <ScanLine className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'স্ক্যান' : 'Scan'}
            </span>
          </button>
        )}

        {/* Share Personal Link & QR */}
        {features.enableProfileShare && (
          <button
            type="button"
            onClick={onOpenShare}
            className="w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={t('shareLinkBtn')}
          >
            <QrCode className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'শেয়ার' : 'Share'}
            </span>
          </button>
        )}

        {/* Verified Super Admin Console */}
        {canAccessAdminPanel && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full min-h-[46px] py-1.5 px-1 rounded-xl text-emerald-400 hover:bg-emerald-500/12 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
            title={t('superAdminBadge')}
          >
            <Shield className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              {bn ? 'অ্যাডমিন' : 'Admin'}
            </span>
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
            title={t('settingsTitle')}
          >
            <Settings className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {bn ? 'সেটিংস' : 'Settings'}
            </span>
            {deviceAttentionCount > 0 && (
              <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-amber-400" />
            )}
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
