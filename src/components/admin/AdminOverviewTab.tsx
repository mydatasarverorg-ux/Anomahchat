import {
  Flag,
  HardDrive,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SUPER_ADMIN_EMAIL } from '../../services/adminService';
import type { AdminTabId } from './AdminSidebar';

interface AdminOverviewTabProps {
  t: (key: any) => string;
  language: string;
  totalUsersCount: number;
  onlineUsersCount: number;
  totalChatsCount: number;
  totalMailsCount?: number;
  pendingRecoveryCount: number;
  pendingReportsCount: number;
  bannedUsersCount: number;
  onSelectTab: (tab: AdminTabId) => void;
}

export function AdminOverviewTab({
  t,
  language,
  totalUsersCount,
  onlineUsersCount,
  totalChatsCount,
  totalMailsCount = 0,
  pendingRecoveryCount,
  pendingReportsCount,
  bannedUsersCount,
  onSelectTab,
}: AdminOverviewTabProps) {
  const bn = language === 'bn';

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Clean Single-Elevation Status Header */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{t('securityStatusTitle')}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {t('superAdminVerified')} ·{' '}
              <span className="text-emerald-400 font-mono">{SUPER_ADMIN_EMAIL}</span>
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-emerald-400">
          ● {t('securityStatusBadge')}
        </span>
      </div>

      {/* Unified Tabular KPI Summary Bar */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-r border-slate-800/70 lg:border-b-0">
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('statTotalUsers')}
          </div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums">
            {totalUsersCount}
          </div>
        </div>

        <div className="p-4 sm:p-5 border-b sm:border-r border-slate-800/70 lg:border-b-0">
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('statActiveNow')}
          </div>
          <div className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
            {onlineUsersCount}
          </div>
        </div>

        <div className="p-4 sm:p-5 border-b border-r sm:border-r-0 lg:border-r border-slate-800/70 lg:border-b-0">
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('statTotalChats')}
          </div>
          <div className="text-2xl font-bold text-sky-400 font-mono tabular-nums">
            {totalChatsCount}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('recovery')}
          className="p-4 sm:p-5 border-b sm:border-b-0 sm:border-r border-slate-800/70 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('adminTabRecovery')}
          </div>
          <div className="text-2xl font-bold text-amber-400 font-mono tabular-nums">
            {pendingRecoveryCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('reports')}
          className="p-4 sm:p-5 border-r border-slate-800/70 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('statPendingReports')}
          </div>
          <div className="text-2xl font-bold text-red-400 font-mono tabular-nums">
            {pendingReportsCount}
          </div>
        </button>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-slate-400 mb-1">
            {t('statBannedUsers')}
          </div>
          <div className="text-2xl font-bold text-rose-400 font-mono tabular-nums">
            {bannedUsersCount}
          </div>
        </div>
      </div>

      {/* Quick Navigation List Panel */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-400 px-0.5">
          {t('quickActionsTitle')}
        </h4>
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl grid grid-cols-1 md:grid-cols-2 divide-y divide-slate-800/70 overflow-hidden">
          <button
            type="button"
            onClick={() => onSelectTab('reports')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5 md:border-r md:border-slate-800/70"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4 text-red-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">{t('quickReviewReportsBtn')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {pendingReportsCount} {t('statPendingReports')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('recovery')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-amber-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">{t('recoveryDeskTitle')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {pendingRecoveryCount}{' '}
                {bn ? 'সাপোর্ট অনুরোধ অপেক্ষমাণ' : 'recovery requests pending'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('users')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5 md:border-r md:border-slate-800/70"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-emerald-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">{t('quickSearchUsersBtn')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {bn
                  ? 'ইউজার তালিকা, পিন ও অ্যাক্টিভিটি দেখুন'
                  : 'Browse user accounts, app-lock status & limits'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('security_policy')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">
                {bn ? 'গ্লোবাল সিকিউরিটি নীতি' : 'Security & 2FA Policy'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {bn
                  ? 'Magic Link, QR অনুমোদন ও ডিভাইস সীমা নিয়ন্ত্রণ'
                  : 'Configure Magic Link, QR login & device limits'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('chat_audit')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5 md:border-r md:border-slate-800/70"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4 text-sky-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">{t('chatAuditTitle')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {bn
                  ? `${totalChatsCount}টি সক্রিয় চ্যাট থ্রেড পরিদর্শন`
                  : `Inspect ${totalChatsCount} active chat threads`}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('mail_audit')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-emerald-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">{t('mailAuditTitle')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {bn
                  ? `${totalMailsCount}টি @anomah.me মেইল ও রিপ্লাই পরিদর্শন`
                  : `Inspect ${totalMailsCount} @anomah.me mail threads`}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('backup')}
            className="p-4 sm:px-5 hover:bg-slate-800/40 text-left transition cursor-pointer flex items-center gap-3.5 md:border-r md:border-slate-800/70 md:border-b-0"
          >
            <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-purple-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">
                {bn ? 'ক্লাউড ব্যাকআপ ও স্টোরেজ' : 'Backup & Storage'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {bn
                  ? 'ক্লাউড ড্রাইভ আর্কাইভ ও ডেটাবেস পরিষ্কার'
                  : 'Cloud archive and database cleanup'}
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
