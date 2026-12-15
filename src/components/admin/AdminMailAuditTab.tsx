import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  AtSign,
  CheckCheck,
  Clock,
  Download,
  Eye,
  Mail,
  Paperclip,
  Reply,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { AnomahMail, MailCategory, MailReply, UserProfile } from '../../types/chat';
import {
  DEFAULT_DELETED_AVATAR,
  generateInitialAvatarDataUrl,
  isUserAccountDeleted,
} from '../../utils/avatarUtils';
import { downloadImageMedia } from '../../utils/mediaDownload';
import { getSafeAttachmentHref, isSafeImageMediaUrl } from '../../utils/mediaUrl';

export type AdminMailFilterMode = 'all' | 'inbox' | 'sent' | 'with_media' | 'with_replies' | 'trashed';

interface AdminMailAuditTabProps {
  language: string;
  usersList: UserProfile[];
  allMails: AnomahMail[];
  filteredMails: AnomahMail[];
  selectedMail: AnomahMail | null;
  setSelectedMail: (mail: AnomahMail | null) => void;
  mailReplies: MailReply[];
  mailSearch: string;
  setMailSearch: (val: string) => void;
  mailFilter: AdminMailFilterMode;
  setMailFilter: (val: AdminMailFilterMode) => void;
  mailCategoryFilter: 'all' | MailCategory;
  setMailCategoryFilter: (val: 'all' | MailCategory) => void;
  targetUserMailFilter: UserProfile | null;
  setTargetUserMailFilter: (u: UserProfile | null) => void;
  mobileMailView: 'list' | 'thread';
  setMobileMailView: (val: 'list' | 'thread') => void;
  onInspectUserMails: (u: UserProfile) => void;
  onOpenDossier: (u: UserProfile) => void;
  onEnterGhostMail?: (u: UserProfile) => void;
  onOpenWarn: (u: UserProfile, defaultText: string) => void;
  onOpenBan: (u: UserProfile, defaultReason: string) => void;
  onDeleteMail: (mailId: string) => Promise<void> | void;
  onDeleteMailReply: (mailId: string, replyId: string) => Promise<void> | void;
}

export function AdminMailAuditTab({
  language,
  usersList,
  allMails,
  filteredMails,
  selectedMail,
  setSelectedMail,
  mailReplies,
  mailSearch,
  setMailSearch,
  mailFilter,
  setMailFilter,
  mailCategoryFilter,
  setMailCategoryFilter,
  targetUserMailFilter,
  setTargetUserMailFilter,
  mobileMailView,
  setMobileMailView,
  onInspectUserMails,
  onOpenDossier,
  onEnterGhostMail,
  onOpenWarn,
  onOpenBan,
  onDeleteMail,
  onDeleteMailReply,
}: AdminMailAuditTabProps) {
  const bn = language === 'bn';
  const [confirmDeleteMailId, setConfirmDeleteMailId] = useState<string | null>(null);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const findUserByUid = (uid?: string): UserProfile | undefined =>
    uid ? usersList.find((u) => u.userId === uid) : undefined;

  const targetUserStats = targetUserMailFilter
    ? {
        received: allMails.filter((m) => m.recipientUid === targetUserMailFilter.userId).length,
        sent: allMails.filter((m) => m.senderUid === targetUserMailFilter.userId).length,
      }
    : null;

  const categoryLabels: Record<'all' | MailCategory, string> = {
    all: bn ? 'সব ধরন' : 'All Types',
    personal: bn ? 'ব্যক্তিগত' : 'Personal',
    official: bn ? 'অফিশিয়াল' : 'Official',
    work: bn ? 'কাজ' : 'Work',
    important: bn ? 'গুরুত্বপূর্ণ' : 'Important',
  };

  const filterChips: Array<{ id: AdminMailFilterMode; label: string }> = targetUserMailFilter
    ? [
        { id: 'all', label: bn ? 'সব মেইল' : 'All' },
        { id: 'inbox', label: bn ? 'পেয়েছে (Inbox)' : 'Received' },
        { id: 'sent', label: bn ? 'পাঠিয়েছে (Sent)' : 'Sent' },
        { id: 'trashed', label: bn ? 'ট্র্যাশ/ডিলিট' : 'Trashed' },
      ]
    : [
        { id: 'all', label: bn ? 'সব' : 'All' },
        { id: 'with_media', label: bn ? 'অ্যাটাচমেন্ট' : 'Media' },
        { id: 'with_replies', label: bn ? 'রিপ্লাইসহ' : 'Replies' },
        { id: 'trashed', label: bn ? 'ট্র্যাশ/ডিলিট' : 'Trashed' },
      ];

  const selectedSender = selectedMail ? findUserByUid(selectedMail.senderUid) : undefined;
  const selectedRecipient = selectedMail ? findUserByUid(selectedMail.recipientUid) : undefined;
  const ghostCandidate =
    (targetUserMailFilter && !isUserAccountDeleted(targetUserMailFilter)
      ? targetUserMailFilter
      : null) ||
    (selectedSender && !isUserAccountDeleted(selectedSender) ? selectedSender : null) ||
    (selectedRecipient && !isUserAccountDeleted(selectedRecipient) ? selectedRecipient : null);

  return (
    <div className="flex-1 min-h-0 w-full max-w-6xl mx-auto flex flex-col gap-3">
      {/* Selected User Inspection Strip */}
      {targetUserMailFilter && (
        <div className="bg-gradient-to-r from-emerald-950/45 via-slate-950/75 to-slate-900/65 border border-emerald-500/35 rounded-2xl p-3 px-4 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={
                isUserAccountDeleted(targetUserMailFilter)
                  ? DEFAULT_DELETED_AVATAR
                  : targetUserMailFilter.photoURL ||
                    generateInitialAvatarDataUrl(targetUserMailFilter.displayName, {
                      seed: targetUserMailFilter.userId,
                    })
              }
              alt={targetUserMailFilter.displayName}
              className="w-10 h-10 rounded-full object-cover border-2 border-emerald-500/60 bg-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  {bn ? 'নির্দিষ্ট ইউজারের মেইল' : 'User Mailbox Audit'}
                </span>
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  {targetUserMailFilter.displayName}
                </span>
                {targetUserMailFilter.primaryMailHandle && (
                  <span className="text-[11px] font-mono text-emerald-400 truncate">
                    {targetUserMailFilter.primaryMailHandle}@anomah.me
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {bn
                  ? `পেয়েছে: ${targetUserStats?.received ?? 0} · পাঠিয়েছে: ${targetUserStats?.sent ?? 0} · প্রদর্শিত: ${filteredMails.length}`
                  : `Received: ${targetUserStats?.received ?? 0} · Sent: ${targetUserStats?.sent ?? 0} · Showing: ${filteredMails.length}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => onOpenDossier(targetUserMailFilter)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition border border-slate-700"
            >
              {bn ? 'ইউজার ডসিয়ার' : 'User Dossier'}
            </button>
            {onEnterGhostMail && !isUserAccountDeleted(targetUserMailFilter) && (
              <button
                type="button"
                onClick={() => onEnterGhostMail(targetUserMailFilter)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer transition inline-flex items-center gap-1.5 shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{bn ? 'লাইভ মেইলবক্স (Ghost)' : 'Live Mail (Ghost)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTargetUserMailFilter(null);
                setMailFilter('all');
                if (allMails.length > 0) setSelectedMail(allMails[0]);
              }}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 border border-slate-700"
            >
              <X className="w-3.5 h-3.5 text-slate-400" />
              <span>{bn ? 'সব মেইল দেখুন' : 'Show All'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Split Pane Workspace */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3 sm:gap-4 overflow-hidden">
        {/* Left Pane: Filters & Mail List */}
        <div
          className={`w-full md:w-84 lg:w-96 bg-slate-950/80 border border-slate-800 rounded-2xl p-3 flex-col shrink-0 min-h-0 space-y-2.5 ${
            mobileMailView === 'thread' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* User Selector */}
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 uppercase tracking-wider">
              <Users className="w-3 h-3 text-emerald-400" />
              <span>{bn ? 'ইউজার অনুযায়ী মেইল ফিল্টার' : 'Filter by User'}</span>
            </label>
            <select
              value={targetUserMailFilter?.userId || ''}
              onChange={(e) => {
                const targetId = e.target.value;
                setConfirmDeleteMailId(null);
                setConfirmDeleteReplyId(null);
                if (!targetId) {
                  setTargetUserMailFilter(null);
                  setMailFilter('all');
                  if (allMails.length > 0) setSelectedMail(allMails[0]);
                } else {
                  const found = usersList.find((u) => u.userId === targetId);
                  if (found) onInspectUserMails(found);
                }
              }}
              className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="">
                {bn ? 'সকল ইউজার (প্ল্যাটফর্ম মেইল তালিকা)' : 'All Platform Users (Global)'}
              </option>
              {usersList
                .filter((u) => !isUserAccountDeleted(u))
                .map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.displayName}
                    {u.primaryMailHandle
                      ? ` (${u.primaryMailHandle}@anomah.me)`
                      : ` (${u.email || u.userId.slice(0, 6)})`}
                  </option>
                ))}
            </select>
          </div>

          {/* Count + Quick Mode Chips */}
          <div className="space-y-2 pt-1 border-t border-slate-800/80">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {bn ? `মোট মেইল (${filteredMails.length})` : `Mails (${filteredMails.length})`}
                </span>
              </h4>
              <select
                value={mailCategoryFilter}
                onChange={(e) => setMailCategoryFilter(e.target.value as 'all' | MailCategory)}
                className="px-2 py-1 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-semibold text-slate-300 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                {(['all', 'personal', 'official', 'work', 'important'] as const).map((cat) => (
                  <option key={cat} value={cat}>
                    {categoryLabels[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setMailFilter(chip.id)}
                  className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold transition cursor-pointer truncate text-center ${
                    mailFilter === chip.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800/80'
                  }`}
                  title={chip.label}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={mailSearch}
              onChange={(e) => setMailSearch(e.target.value)}
              placeholder={
                bn
                  ? 'সাবজেক্ট, @anomah.me এড্রেস বা বার্তা খুঁজুন...'
                  : 'Search subject, @anomah.me or body...'
              }
              className="w-full pl-8 pr-7 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {mailSearch && (
              <button
                type="button"
                onClick={() => setMailSearch('')}
                className="absolute right-2 top-2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mail List */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5 scrollbar-thin">
            {filteredMails.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center mx-auto">
                  <Mail className="w-5 h-5 text-emerald-400/70" />
                </div>
                <p className="text-xs text-slate-400 font-medium">
                  {bn
                    ? 'এই ফিল্টারে কোনো @anomah.me মেইল পাওয়া যায়নি।'
                    : 'No @anomah.me mails match this filter.'}
                </p>
                {targetUserMailFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetUserMailFilter(null);
                      setMailFilter('all');
                      if (allMails.length > 0) setSelectedMail(allMails[0]);
                    }}
                    className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-xl text-xs font-semibold cursor-pointer border border-emerald-500/30"
                  >
                    {bn ? 'সব মেইল দেখুন' : 'Show All Mails'}
                  </button>
                )}
              </div>
            ) : (
              filteredMails.map((m) => {
                const isSelected = selectedMail?.id === m.id;
                const isTrashedOrDeleted =
                  (m.trashedBy && m.trashedBy.length > 0) ||
                  (m.deletedBy && m.deletedBy.length > 0);
                const directionBadge = targetUserMailFilter
                  ? m.senderUid === targetUserMailFilter.userId
                    ? bn
                      ? 'পাঠানো'
                      : 'Sent'
                    : bn
                    ? 'পেয়েছে'
                    : 'Inbox'
                  : categoryLabels[m.category] || m.category;

                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setConfirmDeleteMailId(null);
                      setConfirmDeleteReplyId(null);
                      setSelectedMail(m);
                      setMobileMailView('thread');
                    }}
                    className={`p-2.5 rounded-xl border transition cursor-pointer select-none ${
                      isSelected
                        ? 'bg-emerald-950/35 border-emerald-500/80 text-white shadow-sm ring-1 ring-emerald-500/25'
                        : 'bg-slate-900/60 border-slate-800/80 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <img
                        src={
                          m.senderPhoto ||
                          generateInitialAvatarDataUrl(m.senderName || 'U', { seed: m.senderUid })
                        }
                        alt={m.senderName}
                        className="w-8 h-8 rounded-full object-cover bg-slate-800 border border-slate-700 shrink-0 mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 text-xs font-bold">
                          <span className="truncate">
                            {m.senderName} → {m.recipientName}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded-md font-semibold shrink-0 ${
                              targetUserMailFilter && m.senderUid === targetUserMailFilter.userId
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {directionBadge}
                          </span>
                        </div>

                        <div className="text-[10px] font-mono text-emerald-400/90 truncate mt-0.5">
                          {m.senderAddress} → {m.recipientAddress}
                        </div>

                        <div className="text-xs font-semibold text-white truncate mt-1">
                          {m.subject}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {m.body}
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-1.5 text-[9px] text-slate-500">
                          <span className="font-mono">
                            {new Date(m.lastReplyAt || m.createdAt).toLocaleString()}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {m.attachmentUrl && (
                              <span className="text-sky-400 inline-flex items-center gap-0.5">
                                <Paperclip className="w-2.5 h-2.5" />
                              </span>
                            )}
                            {m.replyCount > 0 && (
                              <span className="text-slate-300 font-mono">↩ {m.replyCount}</span>
                            )}
                            {isTrashedOrDeleted && (
                              <span className="px-1 rounded bg-rose-500/20 text-rose-300 font-semibold">
                                {bn ? 'ট্র্যাশ' : 'Trash'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Mail Thread & Moderation */}
        <div
          className={`flex-1 bg-slate-950/80 border border-slate-800 rounded-2xl flex-col min-h-0 overflow-hidden ${
            mobileMailView === 'list' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {selectedMail ? (
            <>
              {/* Thread Header */}
              <div className="p-3 sm:p-4 bg-slate-900 border-b border-slate-800 space-y-2.5 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setMobileMailView('list')}
                      className="md:hidden p-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 shrink-0 cursor-pointer flex items-center gap-1 text-xs font-semibold"
                    >
                      <ArrowLeft className="w-4 h-4 text-emerald-400" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm sm:text-base font-bold text-white break-words">
                          {selectedMail.subject}
                        </h3>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 font-semibold">
                          {categoryLabels[selectedMail.category] || selectedMail.category}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-emerald-400 mt-0.5 break-all">
                        {selectedMail.senderAddress} → {selectedMail.recipientAddress}
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0 justify-end">
                    {onEnterGhostMail && ghostCandidate && (
                      <button
                        type="button"
                        onClick={() => onEnterGhostMail(ghostCandidate)}
                        className="px-2.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow flex items-center gap-1.5"
                        title={
                          bn
                            ? `${ghostCandidate.displayName}-এর লাইভ মেইলবক্স দেখুন`
                            : `Open live mail inbox for ${ghostCandidate.displayName}`
                        }
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {bn ? 'লাইভ মেইল' : 'Live Mail'}
                        </span>
                      </button>
                    )}

                    {confirmDeleteMailId === selectedMail.id ? (
                      <div className="flex items-center gap-1 bg-rose-950/70 border border-rose-500/50 rounded-xl px-2 py-1">
                        <button
                          type="button"
                          disabled={deletingBusy}
                          onClick={async () => {
                            setDeletingBusy(true);
                            try {
                              await onDeleteMail(selectedMail.id);
                              setConfirmDeleteMailId(null);
                            } finally {
                              setDeletingBusy(false);
                            }
                          }}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {deletingBusy
                            ? bn
                              ? 'মুছছে...'
                              : 'Deleting...'
                            : bn
                            ? 'নিশ্চিত ডিলিট'
                            : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMailId(null)}
                          className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          {bn ? 'বাতিল' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMailId(selectedMail.id)}
                        className="px-2.5 py-1.5 bg-rose-950/50 hover:bg-rose-600/25 text-rose-300 border border-rose-500/35 rounded-xl text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1"
                        title={bn ? 'সবার জন্য এই মেইলটি মুছে ফেলুন' : 'Delete mail for all'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{bn ? 'মেইল ডিলিট' : 'Delete Mail'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Participant Moderation Strip & Status Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium ${
                        selectedMail.readByRecipient
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {selectedMail.readByRecipient ? (
                        <CheckCheck className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>
                        {selectedMail.readByRecipient
                          ? bn
                            ? 'প্রাপক পড়েছেন'
                            : 'Read by recipient'
                          : bn
                          ? 'প্রাপক এখনো পড়েননি'
                          : 'Unread'}
                      </span>
                    </span>

                    {(selectedMail.trashedBy?.length > 0 || selectedMail.deletedBy?.length > 0) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                        <Trash2 className="w-3 h-3" />
                        <span>
                          {bn
                            ? `${
                                selectedMail.deletedBy?.length
                                  ? `${selectedMail.deletedBy.length} জন স্থায়ী ডিলিট করেছে`
                                  : `${selectedMail.trashedBy.length} জন ট্র্যাশে রেখেছে`
                              }`
                            : selectedMail.deletedBy?.length
                            ? `Deleted by ${selectedMail.deletedBy.length} party`
                            : `In Trash for ${selectedMail.trashedBy.length} party`}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Quick Sender / Recipient Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedSender && !isUserAccountDeleted(selectedSender) && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenDossier(selectedSender)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                          title={bn ? 'প্রেরকের ডসিয়ার ও মেইল নিয়ন্ত্রণ' : 'Open sender dossier'}
                        >
                          <UserCheck className="w-3 h-3 text-emerald-400" />
                          <span>{bn ? 'প্রেরক ডসিয়ার' : 'Sender Dossier'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWarn(
                              selectedSender,
                              `Violation in @anomah.me mail "${selectedMail.subject.slice(0, 50)}"`
                            )
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-500/15 text-amber-300 border border-slate-700 cursor-pointer"
                          title={bn ? 'প্রেরককে সতর্ক করুন' : 'Warn sender'}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBan(
                              selectedSender,
                              `Abuse in @anomah.me mail "${selectedMail.subject.slice(0, 50)}"`
                            )
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/15 text-rose-300 border border-slate-700 cursor-pointer"
                          title={bn ? 'প্রেরককে সাসপেন্ড করুন' : 'Suspend sender'}
                        >
                          <AlertOctagon className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {selectedRecipient &&
                      selectedRecipient.userId !== selectedSender?.userId &&
                      !isUserAccountDeleted(selectedRecipient) && (
                        <button
                          type="button"
                          onClick={() => onOpenDossier(selectedRecipient)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <AtSign className="w-3 h-3 text-sky-400" />
                          <span>{bn ? 'প্রাপক ডসিয়ার' : 'Recipient Dossier'}</span>
                        </button>
                      )}
                  </div>
                </div>
              </div>

              {/* Scrollable Mail Content & Replies */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-4 scrollbar-thin">
                {/* Original Mail Card */}
                <div
                  className="rounded-2xl border border-slate-800 overflow-hidden shadow-md"
                  style={
                    selectedMail.templateSnapshot
                      ? { backgroundColor: selectedMail.templateSnapshot.cardBg }
                      : { backgroundColor: 'rgba(15, 23, 42, 0.78)' }
                  }
                >
                  {selectedMail.templateSnapshot && (
                    <div
                      className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold"
                      style={{
                        backgroundColor: selectedMail.templateSnapshot.headerBg,
                        color: selectedMail.templateSnapshot.headerTextColor,
                      }}
                    >
                      <span>
                        {selectedMail.templateSnapshot.headerTitle ||
                          selectedMail.templateSnapshot.name}
                      </span>
                      {selectedMail.templateSnapshot.badgeText && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-black/25">
                          {selectedMail.templateSnapshot.badgeText}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={
                            selectedMail.senderPhoto ||
                            generateInitialAvatarDataUrl(selectedMail.senderName, {
                              seed: selectedMail.senderUid,
                            })
                          }
                          alt={selectedMail.senderName}
                          className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {selectedMail.senderName}
                          </div>
                          <div className="text-xs font-mono text-emerald-400 truncate">
                            {selectedMail.senderAddress}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {bn ? 'প্রাপক:' : 'To:'}{' '}
                            <span className="text-slate-200 font-medium">
                              {selectedMail.recipientName}
                            </span>{' '}
                            <span className="font-mono text-slate-400">
                              ({selectedMail.recipientAddress})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right text-[11px] text-slate-400 shrink-0">
                        <div>{new Date(selectedMail.createdAt).toLocaleString()}</div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          ID: {selectedMail.id.slice(0, 16)}...
                        </div>
                      </div>
                    </div>

                    <div className="text-[13px] text-slate-200 leading-relaxed whitespace-pre-wrap break-words pt-3 border-t border-slate-800/70">
                      {selectedMail.body}
                    </div>

                    {selectedMail.attachmentUrl && (
                      <div className="pt-2 space-y-2">
                        {isSafeImageMediaUrl(selectedMail.attachmentUrl) ? (
                          <div className="space-y-2">
                            <img
                              src={selectedMail.attachmentUrl}
                              alt={selectedMail.attachmentName || 'Attachment'}
                              className="max-h-72 rounded-xl border border-slate-800 object-contain bg-slate-950"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                void downloadImageMedia(
                                  selectedMail.attachmentUrl || '',
                                  selectedMail.attachmentName || `mail-${selectedMail.id}`,
                                  'pictures'
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{bn ? 'অ্যাটাচমেন্ট ডাউনলোড' : 'Download Attachment'}</span>
                            </button>
                          </div>
                        ) : (
                          (() => {
                            const href = getSafeAttachmentHref(selectedMail.attachmentUrl);
                            return href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-sky-400 underline"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>{selectedMail.attachmentName || 'View Attachment'}</span>
                              </a>
                            ) : (
                              <span className="text-xs text-amber-400">
                                [Blocked unverified attachment URL]
                              </span>
                            );
                          })()
                        )}
                      </div>
                    )}

                    {selectedMail.templateSnapshot?.footerNote && (
                      <div className="pt-2 border-t border-slate-800/70 text-[11px] text-slate-400 italic">
                        {selectedMail.templateSnapshot.footerNote}
                      </div>
                    )}
                  </div>
                </div>

                {/* Replies Section */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                    <Reply className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {bn
                        ? `রিপ্লাই থ্রেড (${mailReplies.length})`
                        : `Reply Thread (${mailReplies.length})`}
                    </span>
                  </div>

                  {mailReplies.length === 0 ? (
                    <div className="rounded-xl border border-slate-800/70 bg-slate-900/40 p-4 text-center text-xs text-slate-500">
                      {bn ? 'এই মেইলে এখনো কোনো রিপ্লাই নেই।' : 'No replies in this thread yet.'}
                    </div>
                  ) : (
                    mailReplies.map((rep) => {
                      const replySender = findUserByUid(rep.senderUid);
                      return (
                        <div
                          key={rep.id}
                          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={
                                  rep.senderPhoto ||
                                  generateInitialAvatarDataUrl(rep.senderName, {
                                    seed: rep.senderUid,
                                  })
                                }
                                alt={rep.senderName}
                                className="w-7 h-7 rounded-full object-cover border border-slate-700 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-white truncate">
                                    {rep.senderName}
                                  </span>
                                  <span className="text-[11px] font-mono text-emerald-400 truncate">
                                    {rep.senderAddress}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {new Date(rep.createdAt).toLocaleString()}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {replySender && !isUserAccountDeleted(replySender) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenWarn(
                                        replySender,
                                        `Violation in @anomah.me reply: "${rep.body.slice(0, 50)}"`
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                                    title={bn ? 'রিপ্লাই প্রেরককে সতর্ক করুন' : 'Warn reply sender'}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenBan(
                                        replySender,
                                        `Abuse in @anomah.me reply: "${rep.body.slice(0, 50)}"`
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                                    title={bn ? 'রিপ্লাই প্রেরককে সাসপেন্ড করুন' : 'Suspend reply sender'}
                                  >
                                    <AlertOctagon className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              {confirmDeleteReplyId === rep.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteMailReply(selectedMail.id, rep.id);
                                      setConfirmDeleteReplyId(null);
                                    }}
                                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    {bn ? 'মুছুন' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReplyId(null)}
                                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                                  >
                                    {bn ? 'না' : 'No'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReplyId(rep.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                  title={bn ? 'রিপ্লাই ডিলিট করুন' : 'Delete reply'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-xs text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                            {rep.body}
                          </p>

                          {rep.attachmentUrl && isSafeImageMediaUrl(rep.attachmentUrl) && (
                            <img
                              src={rep.attachmentUrl}
                              alt={rep.attachmentName || 'Reply attachment'}
                              className="max-h-56 rounded-xl border border-slate-800 object-contain bg-slate-950"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-slate-500 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400/60">
                <Mail className="w-6 h-6" />
              </div>
              <p className="text-xs font-medium max-w-xs">
                {bn
                  ? 'বামপাশ থেকে যেকোনো একটি @anomah.me মেইল নির্বাচন করে তার পুরো বার্তা ও রিপ্লাই দেখুন।'
                  : 'Select any @anomah.me mail on the left to inspect its full content and reply thread.'}
              </p>
              <button
                type="button"
                onClick={() => setMobileMailView('list')}
                className="md:hidden mt-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                {bn ? 'মেইল তালিকায় ফিরুন' : 'Back to Mail List'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
