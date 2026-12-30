import {
  FileText,
  Flag,
  Gamepad2,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  MessageSquare,
  Palette,
  Radio,
  Rocket,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { SUPER_ADMIN_EMAIL } from '../../services/adminService';
import { APP_VERSION } from '../../utils/appVersion';

export type AdminTabId =
  | 'overview'
  | 'users'
  | 'security_policy'
  | 'chat_audit'
  | 'mail_audit'
  | 'backup'
  | 'recovery'
  | 'support'
  | 'reports'
  | 'feature_controls'
  | 'gaming'
  | 'event_studio'
  | 'design_about'
  | 'announcements'
  | 'logs'
  | 'updates';

interface AdminSidebarProps {
  t: (key: any) => string;
  language: string;
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  totalUsersCount: number;
  totalChatsCount: number;
  totalMailsCount?: number;
  pendingRecoveryCount: number;
  pendingSupportCount?: number;
  pendingReportsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AdminSidebar({
  t,
  language,
  activeTab,
  onSelectTab,
  totalUsersCount,
  totalChatsCount,
  totalMailsCount = 0,
  pendingRecoveryCount,
  pendingSupportCount = 0,
  pendingReportsCount,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const bn = language === 'bn';

  const groups: Array<{
    title: string;
    items: Array<{
      id: AdminTabId;
      label: string;
      icon: typeof LayoutDashboard;
      count?: number;
      alert?: boolean;
    }>;
  }> = [
    {
      title: bn ? 'ড্যাশবোর্ড' : 'Dashboard',
      items: [
        { id: 'overview', label: t('adminTabOverview'), icon: LayoutDashboard },
      ],
    },
    {
      title: bn ? 'তদারকি ও সহায়তা' : 'Moderation & Support',
      items: [
        {
          id: 'users',
          label: t('adminTabUsers'),
          icon: Users,
          count: totalUsersCount,
        },
        {
          id: 'chat_audit',
          label: t('adminTabChatAudit'),
          icon: MessageSquare,
          count: totalChatsCount,
        },
        {
          id: 'mail_audit',
          label: t('adminTabMailAudit'),
          icon: Mail,
          count: totalMailsCount,
        },
        {
          id: 'reports',
          label: t('adminTabReports'),
          icon: Flag,
          count: pendingReportsCount,
          alert: pendingReportsCount > 0,
        },
        {
          id: 'support',
          label: bn ? 'সাপোর্ট ইনবক্স' : 'Support Inbox',
          icon: LifeBuoy,
          count: pendingSupportCount,
          alert: pendingSupportCount > 0,
        },
        {
          id: 'recovery',
          label: t('adminTabRecovery'),
          icon: KeyRound,
          count: pendingRecoveryCount,
          alert: pendingRecoveryCount > 0,
        },
      ],
    },
    {
      title: bn ? 'সিস্টেম ও নীতি' : 'Controls & Policy',
      items: [
        {
          id: 'feature_controls',
          label: bn ? 'ফিচার কন্ট্রোল' : 'Feature Controls',
          icon: Sliders,
        },
        {
          id: 'gaming',
          label: bn ? 'গেমিং জোন' : 'Gaming Zone',
          icon: Gamepad2,
        },
        {
          id: 'security_policy',
          label: bn ? 'সিকিউরিটি নীতি' : 'Security Policy',
          icon: ShieldCheck,
        },
        {
          id: 'event_studio',
          label: bn ? 'ইভেন্ট ও UI স্টুডিও' : 'Event & UI Studio',
          icon: Sparkles,
        },
        {
          id: 'design_about',
          label: bn ? 'থিম ও About' : 'Themes & About',
          icon: Palette,
        },
        { id: 'announcements', label: t('adminTabAnnouncements'), icon: Radio },
      ],
    },
    {
      title: bn ? 'রক্ষণাবেক্ষণ ও লগ' : 'Operations & Logs',
      items: [
        {
          id: 'backup',
          label: bn ? 'ড্রাইভ ব্যাকআপ' : 'Drive Backup',
          icon: HardDrive,
        },
        {
          id: 'updates',
          label: bn ? 'APK রিলিজ' : 'APK Releases',
          icon: Rocket,
        },
        { id: 'logs', label: t('adminTabLogs'), icon: FileText },
      ],
    },
  ];

  const navBody = (
    <div className="flex flex-col h-full justify-between px-3 py-4 select-none">
      <nav className="space-y-5 overflow-y-auto pr-1" aria-label={t('adminPanelTitle')}>
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-slate-500">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[40px] lg:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12.5px] transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                    isActive
                      ? 'bg-slate-800 text-white font-semibold border border-slate-700/80'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 font-medium border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        item.alert
                          ? 'px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 font-semibold'
                          : isActive
                          ? 'text-slate-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Root Identity */}
      <div className="pt-3.5 mt-4 border-t border-slate-800/80 px-2.5 space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
          <Shield className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('superAdminBadge')}</span>
        </div>
        <div className="text-[11px] font-mono text-slate-400 truncate select-text">
          {SUPER_ADMIN_EMAIL}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500">
          {APP_VERSION.versionName}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-slate-950/70 border-r border-slate-800 flex-col overflow-hidden">
        {navBody}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-slate-950 border-r border-slate-800 flex flex-col shadow-2xl">
            <div className="bg-slate-950 border-b border-slate-800 shrink-0 safe-area-inset-top">
              <div className="h-14 px-4 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-white flex items-center gap-2 truncate">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{t('adminPanelTitle')}</span>
                </span>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
                  aria-label={t('close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden safe-area-inset-bottom">{navBody}</div>
          </aside>
        </div>
      )}
    </>
  );
}
