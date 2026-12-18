import {
  ArrowUpRight,
  FileText,
  Flag,
  HardDrive,
  KeyRound,
  LifeBuoy,
  Lock,
  Mail,
  MessageSquare,
  Rocket,
  ShieldCheck,
  Sliders,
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
  pendingSupportCount?: number;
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
  pendingSupportCount = 0,
  pendingReportsCount,
  bannedUsersCount,
  onSelectTab,
}: AdminOverviewTabProps) {
  const bn = language === 'bn';

  const kpis: Array<{
    label: string;
    value: number;
    tone: string;
    target: AdminTabId;
    meta?: string;
  }> = [
    {
      label: t('statTotalUsers'),
      value: totalUsersCount,
      tone: 'text-white',
      target: 'users',
    },
    {
      label: t('statActiveNow'),
      value: onlineUsersCount,
      tone: 'text-emerald-400',
      target: 'users',
    },
    {
      label: t('statTotalChats'),
      value: totalChatsCount,
      tone: 'text-sky-400',
      target: 'chat_audit',
    },
    {
      label: bn ? 'মোট @anomah.me মেইল' : 'Total Mail Threads',
      value: totalMailsCount,
      tone: 'text-emerald-300',
      target: 'mail_audit',
    },
    {
      label: t('statPendingReports'),
      value: pendingReportsCount,
      tone: pendingReportsCount > 0 ? 'text-rose-400' : 'text-slate-200',
      target: 'reports',
    },
    {
      label: bn ? 'সাপোর্ট টিকিট' : 'Support Tickets',
      value: pendingSupportCount,
      tone: pendingSupportCount > 0 ? 'text-amber-400' : 'text-slate-200',
      target: 'support',
    },
    {
      label: bn ? 'রিকভারি অনুরোধ' : 'Recovery Requests',
      value: pendingRecoveryCount,
      tone: pendingRecoveryCount > 0 ? 'text-amber-300' : 'text-slate-200',
      target: 'recovery',
    },
    {
      label: t('statBannedUsers'),
      value: bannedUsersCount,
      tone: bannedUsersCount > 0 ? 'text-rose-300' : 'text-slate-200',
      target: 'users',
    },
  ];

  const quickActions: Array<{
    tab: AdminTabId;
    title: string;
    desc: string;
    icon: typeof Flag;
    iconClass: string;
  }> = [
    {
      tab: 'reports',
      title: t('quickReviewReportsBtn'),
      desc: bn
        ? `${pendingReportsCount}টি রিপোর্ট পর্যালোচনার অপেক্ষায়`
        : `${pendingReportsCount} reports awaiting review`,
      icon: Flag,
      iconClass: 'text-rose-400',
    },
    {
      tab: 'support',
      title: bn ? 'সাপোর্ট ইনবক্স' : 'Support Inbox',
      desc: bn
        ? `${pendingSupportCount}টি খোলা টিকিটের উত্তর দিন`
        : `${pendingSupportCount} open tickets to answer`,
      icon: LifeBuoy,
      iconClass: 'text-amber-400',
    },
    {
      tab: 'recovery',
      title: t('recoveryDeskTitle'),
      desc: bn
        ? `${pendingRecoveryCount}টি অ্যাকাউন্ট রিকভারি অনুরোধ`
        : `${pendingRecoveryCount} account recovery requests`,
      icon: KeyRound,
      iconClass: 'text-amber-300',
    },
    {
      tab: 'users',
      title: t('quickSearchUsersBtn'),
      desc: bn
        ? 'ইউজার তালিকা, পিন ও সীমা ব্যবস্থাপনা'
        : 'Manage accounts, app-lock status and limits',
      icon: Users,
      iconClass: 'text-emerald-400',
    },
    {
      tab: 'chat_audit',
      title: t('chatAuditTitle'),
      desc: bn
        ? `${totalChatsCount}টি সক্রিয় চ্যাট থ্রেড পরিদর্শন`
        : `Inspect ${totalChatsCount} active chat threads`,
      icon: MessageSquare,
      iconClass: 'text-sky-400',
    },
    {
      tab: 'mail_audit',
      title: t('mailAuditTitle'),
      desc: bn
        ? `${totalMailsCount}টি মেইল ও রিপ্লাই পরিদর্শন`
        : `Inspect ${totalMailsCount} mail threads and replies`,
      icon: Mail,
      iconClass: 'text-emerald-400',
    },
    {
      tab: 'feature_controls',
      title: bn ? 'ফিচার ও সূক্ষ্ম নিয়ন্ত্রণ' : 'Feature Controls',
      desc: bn
        ? 'মডিউল চালু/বন্ধ, সার্চ স্ক্যান সীমা ও কোটা'
        : 'Toggle modules, search scan limit and quotas',
      icon: Sliders,
      iconClass: 'text-slate-200',
    },
    {
      tab: 'security_policy',
      title: bn ? 'গ্লোবাল সিকিউরিটি নীতি' : 'Security & 2FA Policy',
      desc: bn
        ? 'Magic Link, QR অনুমোদন ও ডিভাইস সীমা'
        : 'Configure Magic Link, QR login and device limits',
      icon: ShieldCheck,
      iconClass: 'text-emerald-400',
    },
  ];

  const operationsStrip: Array<{
    tab: AdminTabId;
    title: string;
    desc: string;
    icon: typeof HardDrive;
  }> = [
    {
      tab: 'backup',
      title: bn ? 'ড্রাইভ ব্যাকআপ ও স্টোরেজ' : 'Backup & Storage',
      desc: bn ? 'ক্লাউড আর্কাইভ ও ডাটাবেস ক্লিনআপ' : 'Cloud archive and cleanup tools',
      icon: HardDrive,
    },
    {
      tab: 'updates',
      title: bn ? 'APK রিলিজ ম্যানেজার' : 'APK Release Manager',
      desc: bn ? 'নতুন ভার্সন ও চেঞ্জলগ প্রকাশ' : 'Publish new builds and changelog',
      icon: Rocket,
    },
    {
      tab: 'logs',
      title: t('auditLogsTitle'),
      desc: bn ? 'সাম্প্রতিক অ্যাডমিন কার্যক্রমের ইতিহাস' : 'Chronological admin activity history',
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Clean Single-Elevation Header */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-white">{t('securityStatusTitle')}</h3>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {t('superAdminVerified')} ·{' '}
              <span className="text-emerald-400 font-mono">{SUPER_ADMIN_EMAIL}</span>
            </p>
          </div>
        </div>
        <div className="text-xs font-medium text-emerald-400 whitespace-nowrap shrink-0">
          {t('securityStatusBadge')}
        </div>
      </div>

      {/* Unified 4x2 Hairline KPI Strip (100% Theme-Safe) */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-400 px-0.5">
          {bn ? 'প্ল্যাটফর্ম সারসংক্ষেপ' : 'Platform Summary'}
        </h4>
        <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 -mt-px -ml-px">
            {kpis.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectTab(item.target)}
                className="bg-slate-950/60 hover:bg-slate-800/40 border-t border-l border-slate-800 px-4 py-4 sm:px-5 sm:py-5 text-left transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-slate-400 truncate">
                    {item.label}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300 transition-colors shrink-0" />
                </div>
                <div className={`text-2xl sm:text-[26px] font-semibold font-mono tabular-nums mt-2 ${item.tone}`}>
                  {item.value}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Balanced 4x2 Quick Navigation Grid (Zero Orphan Slots, 100% Theme-Safe) */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-400 px-0.5">
          {t('quickActionsTitle')}
        </h4>
        <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-2 -mt-px -ml-px">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.tab}
                  type="button"
                  onClick={() => onSelectTab(action.tab)}
                  className="bg-slate-950/60 hover:bg-slate-800/40 border-t border-l border-slate-800 px-4 py-4 sm:px-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/60"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                      <Icon className={`w-4 h-4 ${action.iconClass}`} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-white truncate">
                        {action.title}
                      </div>
                      <div className="text-[11.5px] text-slate-400 mt-0.5 tabular-nums truncate">
                        {action.desc}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-Column Operations Strip (100% Theme-Safe) */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-400 px-0.5">
          {bn ? 'রক্ষণাবেক্ষণ ও রেকর্ড' : 'Operations & Records'}
        </h4>
        <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 -mt-px -ml-px">
            {operationsStrip.map((op) => {
              const Icon = op.icon;
              return (
                <button
                  key={op.tab}
                  type="button"
                  onClick={() => onSelectTab(op.tab)}
                  className="bg-slate-950/60 hover:bg-slate-800/40 border-t border-l border-slate-800 px-4 py-3.5 sm:px-5 text-left transition-colors cursor-pointer flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/60"
                >
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 transition-colors shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-white truncate">{op.title}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{op.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
