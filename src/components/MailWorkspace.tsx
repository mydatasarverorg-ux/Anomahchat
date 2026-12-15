import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Download,
  FileText,
  Inbox,
  Loader2,
  Mail,
  MailPlus,
  Paperclip,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { generateInitialAvatarDataUrl } from '../utils/avatarUtils';
import { compressImageForChat } from '../utils/imageCompressor';
import { downloadImageMedia } from '../utils/mediaDownload';
import {
  ANOMAH_MAIL_DOMAIN,
  addMailAlias,
  checkMailHandleAvailable,
  claimPrimaryMailHandle,
  deleteMailAlias,
  deleteMailForeverForUser,
  formatMailAddress,
  markMailRead,
  moveMailToTrash,
  normalizeMailHandle,
  searchActiveMailHandles,
  sendAnomahMail,
  sendMailReply,
  subscribeToMailReplies,
  suggestMailHandleFromProfile,
  toggleMailAliasActive,
  toggleMailStar,
  validateMailHandle,
} from '../services/mailService';
import { buildWallpaperReactStyle } from '../services/platformConfigService';
import type {
  AnomahMail,
  CustomMailTemplate,
  Friendship,
  MailCategory,
  MailFolder,
  MailHandleRecord,
  MailReply,
  UserProfile,
} from '../types/chat';

interface MailWorkspaceProps {
  mails: AnomahMail[];
  friendships: Friendship[];
  onCloseMobile?: () => void;
  ghostUser?: UserProfile | null;
  onExitGhostMode?: () => void;
}

export function MailWorkspace({
  mails,
  friendships,
  onCloseMobile,
  ghostUser,
  onExitGhostMode,
}: MailWorkspaceProps) {
  const { user } = useAuth();
  const activeUser = ghostUser || user;
  const isGhostReadOnly = Boolean(ghostUser);
  const { language } = useLanguage();
  const { features, activeInboxMailThemes, activeComposeMailTemplates } = usePlatform();
  const bn = language === 'bn';

  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMailId, setSelectedMailId] = useState<string | null>(null);
  const [replies, setReplies] = useState<MailReply[]>([]);

  // Claim Primary Handle State
  const [claimInput, setClaimInput] = useState(() =>
    activeUser ? suggestMailHandleFromProfile(activeUser) : ''
  );
  const [claimCheckMsg, setClaimCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);

  // Address & Alias Manager Modal
  const [showAddressManager, setShowAddressManager] = useState(false);
  const [newAliasInput, setNewAliasInput] = useState('');
  const [primaryChangeInput, setPrimaryChangeInput] = useState(activeUser?.primaryMailHandle || '');
  const [addressBusy, setAddressBusy] = useState(false);
  const [addressMsg, setAddressMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Compose Modal State
  const [showCompose, setShowCompose] = useState(false);
  const [fromHandle, setFromHandle] = useState(activeUser?.primaryMailHandle || '');
  const [toInput, setToInput] = useState('');
  const [recipientSuggestions, setRecipientSuggestions] = useState<MailHandleRecord[]>([]);
  const [searchingRecipients, setSearchingRecipients] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<MailCategory>('personal');
  const [selectedComposeTemplateId, setSelectedComposeTemplateId] = useState<string>('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [composeBusy, setComposeBusy] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const composeFileRef = useRef<HTMLInputElement>(null);

  // Reply Thread State
  const [replyText, setReplyText] = useState('');
  const [replyFromHandle, setReplyFromHandle] = useState(activeUser?.primaryMailHandle || '');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // Reset open thread & composer modals when switching inspected user
  useEffect(() => {
    setSelectedMailId(null);
    setShowCompose(false);
    setShowAddressManager(false);
  }, [activeUser?.userId, isGhostReadOnly]);

  // Sync default handles when activeUser updates
  useEffect(() => {
    if (activeUser?.primaryMailHandle) {
      setFromHandle((prev) => prev || activeUser.primaryMailHandle || '');
      setReplyFromHandle((prev) => prev || activeUser.primaryMailHandle || '');
      setPrimaryChangeInput(activeUser.primaryMailHandle);
    } else if (activeUser && !claimInput) {
      setClaimInput(suggestMailHandleFromProfile(activeUser));
    }
  }, [activeUser?.primaryMailHandle, activeUser?.userId]);

  // Active Inbox Mail Theme (published by Super Admin)
  const activeInboxTheme = useMemo<CustomMailTemplate | null>(() => {
    if (!activeUser?.mailInboxThemeId) return null;
    return activeInboxMailThemes.find((t) => t.id === activeUser.mailInboxThemeId) || null;
  }, [activeUser?.mailInboxThemeId, activeInboxMailThemes]);

  const myHandles = useMemo(() => {
    if (!activeUser?.primaryMailHandle) return [];
    const list: Array<{ handle: string; label: string; isPrimary: boolean; active: boolean }> = [
      {
        handle: activeUser.primaryMailHandle,
        label: `${formatMailAddress(activeUser.primaryMailHandle)} (${bn ? 'প্রাইমারি' : 'Primary'})`,
        isPrimary: true,
        active: true,
      },
    ];
    for (const a of activeUser.mailAliases || []) {
      if (a.active) {
        list.push({
          handle: a.handle,
          label: `${formatMailAddress(a.handle)} (${bn ? 'অ্যালিয়াস' : 'Alias'})`,
          isPrimary: false,
          active: true,
        });
      }
    }
    return list;
  }, [activeUser?.primaryMailHandle, activeUser?.mailAliases, bn]);

  const acceptedFriendUidSet = useMemo(() => {
    if (features.allowMailFromNonFriends || !activeUser) return null;
    const set = new Set<string>();
    for (const f of friendships) {
      if (f.status === 'accepted') {
        for (const uid of f.userIds) {
          if (uid !== activeUser.userId) set.add(uid);
        }
      }
    }
    return set;
  }, [features.allowMailFromNonFriends, friendships, activeUser?.userId]);

  // Recipient autocomplete lookup
  useEffect(() => {
    if (isGhostReadOnly || !showCompose || !activeUser) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingRecipients(true);
      const list = await searchActiveMailHandles(toInput, activeUser.userId, acceptedFriendUidSet);
      if (!cancelled) {
        setRecipientSuggestions(list);
        setSearchingRecipients(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isGhostReadOnly, showCompose, toInput, activeUser?.userId, acceptedFriendUidSet]);

  const folderCounts = useMemo(() => {
    if (!activeUser) return { inbox: 0, inboxUnread: 0, sent: 0, starred: 0, trash: 0 };
    let inbox = 0;
    let inboxUnread = 0;
    let sent = 0;
    let starred = 0;
    let trash = 0;

    for (const m of mails) {
      const isTrashed = (m.trashedBy || []).includes(activeUser.userId);
      const isStarred = (m.starredBy || []).includes(activeUser.userId);
      if (isTrashed) {
        trash += 1;
        continue;
      }
      if (isStarred) starred += 1;
      if (m.recipientUid === activeUser.userId) {
        inbox += 1;
        if (!m.readByRecipient) inboxUnread += 1;
      }
      if (m.senderUid === activeUser.userId) {
        sent += 1;
      }
    }
    return { inbox, inboxUnread, sent, starred, trash };
  }, [mails, activeUser]);

  const filteredMails = useMemo(() => {
    if (!activeUser) return [];
    const q = searchQuery.trim().toLowerCase();
    return mails.filter((m) => {
      const isTrashed = (m.trashedBy || []).includes(activeUser.userId);
      const isStarred = (m.starredBy || []).includes(activeUser.userId);

      if (folder === 'trash') {
        if (!isTrashed) return false;
      } else {
        if (isTrashed) return false;
        if (folder === 'inbox' && m.recipientUid !== activeUser.userId) return false;
        if (folder === 'sent' && m.senderUid !== activeUser.userId) return false;
        if (folder === 'starred' && !isStarred) return false;
      }

      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.senderAddress.toLowerCase().includes(q) ||
        m.recipientAddress.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.recipientName.toLowerCase().includes(q)
      );
    });
  }, [mails, activeUser, folder, searchQuery]);

  const selectedMail = useMemo(
    () => mails.find((m) => m.id === selectedMailId) || null,
    [mails, selectedMailId]
  );

  // Mark read (only when NOT in Ghost Read-Only Mode) & subscribe to replies when mail opened
  useEffect(() => {
    if (!selectedMail || !activeUser) {
      setReplies([]);
      return;
    }
    if (
      !isGhostReadOnly &&
      selectedMail.recipientUid === activeUser.userId &&
      !selectedMail.readByRecipient
    ) {
      markMailRead(selectedMail.id);
    }
    const unsub = subscribeToMailReplies(selectedMail.id, setReplies);
    return () => unsub();
  }, [selectedMail?.id, selectedMail?.readByRecipient, activeUser?.userId, isGhostReadOnly]);

  if (!activeUser) return null;

  const handleCheckAvailability = async (val: string) => {
    setClaimInput(val);
    const localCheck = validateMailHandle(val, features.reservedMailHandles, language);
    if (!localCheck.valid) {
      setClaimCheckMsg({ ok: false, text: localCheck.error || '' });
      return;
    }
    const res = await checkMailHandleAvailable(val, features.reservedMailHandles);
    setClaimCheckMsg({
      ok: res.available,
      text: res.available
        ? bn
          ? `✓ ${formatMailAddress(res.handle)} পাওয়া যাচ্ছে!`
          : `✓ ${formatMailAddress(res.handle)} is available!`
        : res.reason || (bn ? 'এই এড্রেসটি নেওয়া হয়েছে।' : 'Already taken.'),
    });
  };

  const handleClaimPrimary = async () => {
    if (isGhostReadOnly || !user) return;
    setClaimBusy(true);
    setClaimCheckMsg(null);
    try {
      await claimPrimaryMailHandle(user, claimInput, features, language);
    } catch (err) {
      setClaimCheckMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to claim address.',
      });
    } finally {
      setClaimBusy(false);
    }
  };

  const handlePickComposeTemplate = (tplId: string) => {
    setSelectedComposeTemplateId(tplId);
    const tpl = activeComposeMailTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    if (!subject.trim() && tpl.defaultSubject) setSubject(tpl.defaultSubject);
    if (!body.trim() && tpl.bodyTemplate) setBody(tpl.bodyTemplate);
  };

  const handleAttachmentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxBytes = features.maxMailAttachmentSizeMb * 1024 * 1024;
    if (file.size > maxBytes * 3) {
      setComposeError(
        bn
          ? `ফাইলের সাইজ সর্বোচ্চ ${features.maxMailAttachmentSizeMb}MB-এর মধ্যে হতে হবে।`
          : `Attachment must be under ${features.maxMailAttachmentSizeMb}MB.`
      );
      return;
    }
    try {
      const compressed = await compressImageForChat(file);
      setAttachmentUrl(compressed);
      setAttachmentName(file.name);
      setComposeError(null);
    } catch {
      setComposeError(bn ? 'ছবি প্রসেস করা যায়নি।' : 'Failed to process image attachment.');
    }
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGhostReadOnly || !user) return;
    setComposeBusy(true);
    setComposeError(null);
    try {
      const tpl =
        activeComposeMailTemplates.find((t) => t.id === selectedComposeTemplateId) || null;
      await sendAnomahMail({
        sender: user,
        fromHandle: fromHandle || user.primaryMailHandle || '',
        toHandleOrAddress: toInput,
        subject,
        body,
        category,
        template: tpl,
        attachmentUrl,
        attachmentName,
        features,
        friendships,
        language,
      });
      setShowCompose(false);
      setToInput('');
      setSubject('');
      setBody('');
      setSelectedComposeTemplateId('');
      setAttachmentUrl('');
      setAttachmentName('');
      setFolder('sent');
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : 'Failed to send mail.');
    } finally {
      setComposeBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGhostReadOnly || !user || !selectedMail || !replyText.trim()) return;
    setReplyBusy(true);
    setReplyError(null);
    try {
      await sendMailReply({
        mail: selectedMail,
        sender: user,
        fromHandle: replyFromHandle || user.primaryMailHandle,
        body: replyText,
        features,
      });
      setReplyText('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setReplyBusy(false);
    }
  };

  const handleSelectInboxTheme = async (themeId: string | null) => {
    if (isGhostReadOnly || !user) return;
    try {
      await updateDoc(doc(db, 'users', user.userId), { mailInboxThemeId: themeId });
      setAddressMsg({
        type: 'ok',
        text: bn ? 'ইনবক্স ডিজাইন থিম আপডেট হয়েছে।' : 'Mail inbox theme updated.',
      });
    } catch {
      setAddressMsg({
        type: 'err',
        text: bn ? 'থিম সংরক্ষণ করা যায়নি।' : 'Failed to update mail theme.',
      });
    }
  };

  // STEP 1: Onboarding Gate (or Read-Only Notice in Ghost Mode) if account has not claimed @anomah.me yet
  if (!activeUser.primaryMailHandle) {
    if (isGhostReadOnly) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950 chat-canvas-pattern overflow-y-auto">
          <div className="w-full max-w-md bg-slate-900 border border-sky-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {bn
                  ? `${activeUser.displayName} এখনো @anomah.me চালু করেননি`
                  : `${activeUser.displayName} hasn't activated @anomah.me yet`}
              </h2>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {bn
                  ? 'এই ইউজার এখনো নিজের কোনো @anomah.me মেইল আইডি তৈরি করেননি। গোস্ট মেইল মোড সম্পূর্ণ রিড-অনলি হওয়ায় এখান থেকে নতুন আইডি তৈরি করা হবে না।'
                  : 'This user has not claimed an @anomah.me mail address yet. Ghost Mail Mode is strictly read-only.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {onCloseMobile && (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="md:hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{bn ? 'চ্যাটে ফিরুন' : 'Back to Chats'}</span>
                </button>
              )}
              {onExitGhostMode && (
                <button
                  type="button"
                  onClick={onExitGhostMode}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{bn ? 'অ্যাডমিন প্যানেলে ফিরুন' : 'Return to Admin'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950 chat-canvas-pattern overflow-y-auto">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <MailPlus className="w-6 h-6" />
            </div>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer md:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div>
            <h2 className="text-lg font-bold text-white">
              {bn ? 'আপনার @anomah.me মেইল আইডি তৈরি করুন' : 'Create Your @anomah.me Address'}
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {bn
                ? 'সুরক্ষার জন্য এই মেইল এড্রেসটি আপনার চ্যাট @ইউজারনেম এবং লগইন ইমেইল থেকে সম্পূর্ণ আলাদা থাকবে। একবার বেছে নিলেই আপনি অন্য ইউজারদের সাথে মেইল আদান-প্রদান ও অ্যালিয়াস তৈরি করতে পারবেন।'
                : 'For privacy, your @anomah.me address is independent from your login email and chat @username. Claim your primary handle to exchange internal mails and create aliases.'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 block">
              {bn ? 'পছন্দের মেইল হ্যান্ডেল' : 'Preferred Mail Handle'}
            </label>
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl overflow-hidden focus-within:border-emerald-500">
              <AtSign className="w-4 h-4 text-emerald-400 ml-3 shrink-0" />
              <input
                type="text"
                value={claimInput}
                onChange={(e) => handleCheckAvailability(e.target.value)}
                placeholder="rafiq.official"
                maxLength={32}
                className="flex-1 bg-transparent px-2 py-2.5 text-sm text-white font-mono focus:outline-none"
              />
              <span className="px-3 py-2.5 bg-slate-900 border-l border-slate-800 text-xs font-mono text-emerald-400 shrink-0">
                @{ANOMAH_MAIL_DOMAIN}
              </span>
            </div>

            {claimCheckMsg && (
              <p
                className={`text-xs font-medium flex items-center gap-1.5 ${
                  claimCheckMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {claimCheckMsg.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{claimCheckMsg.text}</span>
              </p>
            )}
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3 text-[11px] text-slate-400 flex items-start gap-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {bn
                ? 'অফিশিয়াল নাম (যেমন support, admin) সংরক্ষিত। পরবর্তীতে আপনি অ্যাড্রেস ও অ্যালিয়াস ম্যানেজারে আরও প্রাইভেসি অ্যালিয়াস যোগ করতে পারবেন।'
                : 'Official handles (support, admin, etc.) are reserved. You can add private alias addresses anytime after setup.'}
            </span>
          </div>

          <button
            type="button"
            disabled={claimBusy || normalizeMailHandle(claimInput).length < 3}
            onClick={handleClaimPrimary}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-950/30"
          >
            {claimBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailPlus className="w-4 h-4" />}
            <span>
              {bn ? 'এই মেইল এড্রেস সক্রিয় করুন' : 'Activate @anomah.me Address'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex-1 flex h-full overflow-hidden bg-slate-950 ${
        activeInboxTheme ? 'anomah-mail-themed' : ''
      }`}
      style={
        activeInboxTheme
          ? {
              backgroundColor: activeInboxTheme.canvasBg,
              ...(activeInboxTheme.bannerImageUrl
                ? buildWallpaperReactStyle(activeInboxTheme.bannerImageUrl, 45, 'cover')
                : {}),
            }
          : undefined
      }
    >
      {/* Left Pane: Mail Folders & List */}
      <div
        className={`${
          selectedMail ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-[360px] xl:w-[390px] shrink-0 flex-col border-r border-slate-800/80 h-full anomah-mail-pane ${
          activeInboxTheme?.bannerImageUrl
            ? 'bg-slate-900/75 backdrop-blur-md'
            : 'bg-slate-900/95'
        }`}
      >
        {/* Mail Header */}
        <div
          className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0"
          style={
            activeInboxTheme
              ? {
                  backgroundColor: activeInboxTheme.headerBg,
                  color: activeInboxTheme.headerTextColor,
                }
              : undefined
          }
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="md:hidden p-1.5 -ml-1 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/70 transition cursor-pointer shrink-0"
                title={bn ? 'চ্যাটে ফিরুন' : 'Back to Chats'}
                aria-label={bn ? 'চ্যাটে ফিরুন' : 'Back to Chats'}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-bold text-white truncate">Anomah Mail</span>
                {isGhostReadOnly && (
                  <span className="px-1.5 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-400 truncate shrink-0">
                    {bn ? `গোস্ট: ${activeUser.displayName}` : `Ghost: ${activeUser.displayName}`}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-emerald-400 truncate">
                {formatMailAddress(activeUser.primaryMailHandle)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isGhostReadOnly ? (
              onExitGhostMode && (
                <button
                  type="button"
                  onClick={onExitGhostMode}
                  className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                  title={bn ? 'অ্যাডমিন প্যানেলে ফিরুন' : 'Return to Admin'}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{bn ? 'ফিরুন' : 'Exit'}</span>
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAddressMsg(null);
                    setShowAddressManager(true);
                  }}
                  className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
                  title={bn ? 'এড্রেস, অ্যালিয়াস ও থিম' : 'Addresses, Aliases & Theme'}
                >
                  <Settings2 className="w-4 h-4" />
                </button>
                {features.allowUserToUserMail && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposeError(null);
                      setShowCompose(true);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{bn ? 'লিখুন' : 'Compose'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Search + Folder Strip */}
        <div className="p-3 border-b border-slate-800/70 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={bn ? 'মেইল, সাবজেক্ট বা @anomah.me খুঁজুন...' : 'Search mails or @anomah.me...'}
              className="w-full pl-9 pr-8 py-2 bg-slate-800/70 border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {(
              [
                { id: 'inbox' as const, label: bn ? 'ইনবক্স' : 'Inbox', count: folderCounts.inboxUnread, icon: Inbox },
                { id: 'sent' as const, label: bn ? 'পাঠানো' : 'Sent', count: 0, icon: Send },
                { id: 'starred' as const, label: bn ? 'স্টার' : 'Starred', count: 0, icon: Star },
                { id: 'trash' as const, label: bn ? 'ট্র্যাশ' : 'Trash', count: 0, icon: Trash2 },
              ] as const
            ).map((f) => {
              const Icon = f.icon;
              const active = folder === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolder(f.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer relative ${
                    active ? 'bg-slate-800 text-emerald-400 shadow-xs' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{f.label}</span>
                  {f.count > 0 && (
                    <span className="px-1 min-w-[16px] h-4 rounded-md bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                      {f.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mail List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
          {filteredMails.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
              <Inbox className="w-10 h-10 text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-300">
                {bn ? 'এই ফোল্ডারে কোনো মেইল নেই' : 'No mails in this folder'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {isGhostReadOnly
                  ? bn
                    ? 'এই ইউজারের এই ফোল্ডারে কোনো মেইল পাওয়া যায়নি।'
                    : 'This user has no mails in this folder.'
                  : bn
                  ? 'নতুন মেইল পাঠাতে ওপরের Compose বাটনে চাপুন।'
                  : 'Tap Compose above to send an @anomah.me mail.'}
              </p>
            </div>
          ) : (
            filteredMails.map((m) => {
              const isIncoming = m.recipientUid === activeUser.userId;
              const isUnread = isIncoming && !m.readByRecipient;
              const isSelected = selectedMailId === m.id;
              const isStarred = (m.starredBy || []).includes(activeUser.userId);
              const peerName = isIncoming ? m.senderName : m.recipientName;
              const peerAddr = isIncoming ? m.senderAddress : m.recipientAddress;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMailId(m.id)}
                  className={`w-full px-4 py-3 text-left transition cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'chat-list-item-active'
                      : isUnread
                      ? 'bg-emerald-500/5 hover:bg-slate-800/50'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <img
                    src={
                      (isIncoming ? m.senderPhoto : m.recipientPhoto) ||
                      generateInitialAvatarDataUrl(peerName || 'U')
                    }
                    alt={peerName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0 mt-0.5"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          isUnread ? 'font-bold text-white' : 'font-semibold text-slate-200'
                        }`}
                      >
                        {peerName}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {new Date(m.lastReplyAt || m.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-emerald-400/90 truncate">
                      {isIncoming ? `${peerAddr} → ${m.recipientAddress}` : `To: ${peerAddr}`}
                    </div>
                    <div
                      className={`text-xs truncate mt-0.5 ${
                        isUnread ? 'font-bold text-white' : 'text-slate-300'
                      }`}
                    >
                      {m.subject}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-[11px] text-slate-400 truncate">{m.body}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        {m.replyCount > 0 && (
                          <span className="text-[10px] font-mono text-slate-400">
                            ↩ {m.replyCount}
                          </span>
                        )}
                        {isStarred && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Mail Thread Reader */}
      <div
        className={`${
          selectedMail ? 'flex' : 'hidden lg:flex'
        } flex-1 flex-col h-full overflow-hidden anomah-mail-pane ${
          activeInboxTheme?.bannerImageUrl
            ? 'bg-slate-950/60 backdrop-blur-xs'
            : 'bg-slate-950/90'
        }`}
      >
        {!selectedMail ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 mb-4">
              <Mail className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-white">
              {bn ? 'একটি মেইল নির্বাচন করুন' : 'Select a Mail to Read'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              {isGhostReadOnly
                ? bn
                  ? `পরিদর্শনাধীন মেইলবক্স: ${formatMailAddress(activeUser.primaryMailHandle)} — রিড-অনলি গোস্ট মোড।`
                  : `Inspecting mailbox: ${formatMailAddress(activeUser.primaryMailHandle)} — read-only ghost audit.`
                : bn
                ? `আপনার মেইল এড্রেস: ${formatMailAddress(activeUser.primaryMailHandle)} — সুরক্ষিত @anomah.me ইনবক্স।`
                : `Your mailbox: ${formatMailAddress(activeUser.primaryMailHandle)} — isolated @anomah.me mail.`}
            </p>
          </div>
        ) : (
          <>
            {/* Thread Toolbar */}
            <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedMailId(null)}
                  className="lg:hidden p-2 rounded-xl text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">{selectedMail.subject}</h3>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {selectedMail.senderAddress} → {selectedMail.recipientAddress}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isGhostReadOnly ? (
                  <span className="px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-500/30 text-[11px] font-bold text-sky-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{bn ? 'রিড-অনলি' : 'Read-Only'}</span>
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        toggleMailStar(
                          selectedMail.id,
                          activeUser.userId,
                          !(selectedMail.starredBy || []).includes(activeUser.userId)
                        )
                      }
                      className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 cursor-pointer"
                      title={bn ? 'স্টার দিন' : 'Star'}
                    >
                      <Star
                        className={`w-4 h-4 ${
                          (selectedMail.starredBy || []).includes(activeUser.userId)
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {(selectedMail.trashedBy || []).includes(activeUser.userId) ? (
                      <>
                        <button
                          type="button"
                          onClick={() => moveMailToTrash(selectedMail.id, activeUser.userId, false)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{bn ? 'ফিরান' : 'Restore'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMailForeverForUser(selectedMail.id, activeUser.userId);
                            setSelectedMailId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-semibold cursor-pointer"
                        >
                          {bn ? 'স্থায়ী ডিলিট' : 'Delete Forever'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await moveMailToTrash(selectedMail.id, activeUser.userId, true);
                          setSelectedMailId(null);
                        }}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                        title={bn ? 'ট্র্যাশে পাঠান' : 'Move to Trash'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Mail Body + Template Stationery + Reply Thread */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div
                className="rounded-2xl border border-slate-800 overflow-hidden shadow-lg"
                style={
                  selectedMail.templateSnapshot
                    ? { backgroundColor: selectedMail.templateSnapshot.cardBg }
                    : { backgroundColor: 'rgba(15, 23, 42, 0.85)' }
                }
              >
                {selectedMail.templateSnapshot && (
                  <div
                    className="px-5 py-3 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: selectedMail.templateSnapshot.headerBg,
                      color: selectedMail.templateSnapshot.headerTextColor,
                    }}
                  >
                    <span className="text-xs font-bold">
                      {selectedMail.templateSnapshot.headerTitle || selectedMail.templateSnapshot.name}
                    </span>
                    {selectedMail.templateSnapshot.badgeText && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/25"
                        style={{ color: selectedMail.templateSnapshot.headerTextColor }}
                      >
                        {selectedMail.templateSnapshot.badgeText}
                      </span>
                    )}
                  </div>
                )}

                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          selectedMail.senderPhoto ||
                          generateInitialAvatarDataUrl(selectedMail.senderName)
                        }
                        alt={selectedMail.senderName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-700"
                      />
                      <div>
                        <div className="text-sm font-bold text-white">{selectedMail.senderName}</div>
                        <div className="text-xs font-mono text-emerald-400">
                          {selectedMail.senderAddress}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          To: <span className="font-mono text-slate-300">{selectedMail.recipientAddress}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-800 text-[10px] font-semibold uppercase text-slate-300 border border-slate-700">
                        {selectedMail.category}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {new Date(selectedMail.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="text-[13.5px] text-slate-200 leading-relaxed whitespace-pre-wrap pt-2 border-t border-slate-800/70">
                    {selectedMail.body}
                  </div>

                  {selectedMail.attachmentUrl && (
                    <div className="pt-2 space-y-2">
                      <img
                        src={selectedMail.attachmentUrl}
                        alt={selectedMail.attachmentName || 'Mail Attachment'}
                        className="max-h-72 rounded-xl border border-slate-800 object-contain bg-slate-950"
                      />
                      {features.allowImageDownload !== false && (
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              void downloadImageMedia(
                                selectedMail.attachmentUrl || '',
                                selectedMail.attachmentName || `anomah-mail-${selectedMail.id}`,
                                'pictures'
                              );
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{language === 'bn' ? 'ছবি ডাউনলোড করুন' : 'Download Image'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedMail.templateSnapshot?.footerNote && (
                    <div className="pt-3 border-t border-slate-800/70 text-[11px] text-slate-400 italic">
                      {selectedMail.templateSnapshot.footerNote}
                    </div>
                  )}
                </div>
              </div>

              {/* Replies */}
              {replies.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={rep.senderPhoto || generateInitialAvatarDataUrl(rep.senderName)}
                        alt={rep.senderName}
                        className="w-7 h-7 rounded-full object-cover border border-slate-700"
                      />
                      <div>
                        <span className="text-xs font-bold text-white">{rep.senderName}</span>
                        <span className="text-[11px] font-mono text-emerald-400 ml-2">
                          {rep.senderAddress}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {new Date(rep.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {rep.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Reply Composer or Ghost Read-Only Bar */}
            {isGhostReadOnly ? (
              <div className="p-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-lg">
                <div className="flex items-center gap-2.5 text-sky-400 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/20 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-white block truncate">
                      {bn
                        ? `গোস্ট মেইল মোড: ${activeUser.displayName}-এর ইনবক্স পর্যবেক্ষণ`
                        : `Ghost Mail Mode: Live Monitoring of ${activeUser.displayName}`}
                    </span>
                    <span className="text-[11px] text-slate-400 block truncate">
                      {bn
                        ? 'মেইলবক্স সম্পূর্ণ রিড-অনলি মোডে খোলা আছে। মেইল পড়া হিসেবে চিহ্নিত করা, রিপ্লাই পাঠানো বা ডিলিট করা নিষ্ক্রিয়।'
                        : 'Mailbox is strictly in read-only audit mode. Marking read, replying, starring, and deleting are disabled.'}
                    </span>
                  </div>
                </div>
                {onExitGhostMode && (
                  <button
                    type="button"
                    onClick={onExitGhostMode}
                    className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow flex items-center gap-1.5 shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{bn ? 'অ্যাডমিন প্যানেলে ফিরুন' : 'Exit Ghost Mode'}</span>
                  </button>
                )}
              </div>
            ) : (
              features.allowUserToUserMail && (
                <form
                  onSubmit={handleSendReply}
                  className="p-3 sm:p-4 border-t border-slate-800 bg-slate-900/95 space-y-2 shrink-0"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Reply className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{bn ? 'রিপ্লাই পাঠান:' : 'Reply from:'}</span>
                    </span>
                    <select
                      value={replyFromHandle}
                      onChange={(e) => setReplyFromHandle(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-emerald-400 focus:outline-none"
                    >
                      {myHandles.map((h) => (
                        <option key={h.handle} value={h.handle}>
                          {formatMailAddress(h.handle)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {replyError && <p className="text-xs text-rose-400">{replyError}</p>}
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      maxLength={features.maxMailBodyLength}
                      placeholder={bn ? 'রিপ্লাই লিখুন...' : 'Write a reply...'}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                    />
                    <button
                      type="submit"
                      disabled={replyBusy || !replyText.trim()}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {replyBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>{bn ? 'পাঠান' : 'Send'}</span>
                    </button>
                  </div>
                </form>
              )
            )}
          </>
        )}
      </div>

      {/* Compose Mail Modal */}
      {!isGhostReadOnly && showCompose && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendMail}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MailPlus className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  {bn ? 'নতুন @anomah.me মেইল লিখুন' : 'Compose @anomah.me Mail'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {composeError && (
                <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{composeError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    {bn ? 'প্রেরক (From)' : 'From Address'}
                  </label>
                  <select
                    value={fromHandle}
                    onChange={(e) => setFromHandle(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
                  >
                    {myHandles.map((h) => (
                      <option key={h.handle} value={h.handle}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    {bn ? 'ক্যাটাগরি' : 'Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MailCategory)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="personal">{bn ? 'ব্যক্তিগত (Personal)' : 'Personal'}</option>
                    <option value="official">{bn ? 'অফিশিয়াল (Official)' : 'Official'}</option>
                    <option value="work">{bn ? 'কাজ (Work)' : 'Work'}</option>
                    <option value="important">{bn ? 'জরুরি (Important)' : 'Important'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  {bn ? 'প্রাপক (@anomah.me)' : 'To (@anomah.me)'}
                </label>
                <input
                  type="text"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  placeholder="name@anomah.me"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
                {recipientSuggestions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {recipientSuggestions.slice(0, 5).map((rec) => (
                      <button
                        key={rec.handle}
                        type="button"
                        onClick={() => setToInput(rec.address)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="font-semibold">{rec.ownerName}</span>
                        <span className="font-mono text-emerald-400">{rec.address}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchingRecipients && (
                  <p className="text-[10px] text-slate-500 mt-1">
                    {bn ? 'প্রাপক খোঁজা হচ্ছে...' : 'Searching addresses...'}
                  </p>
                )}
              </div>

              {activeComposeMailTemplates.length > 0 && (
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{bn ? 'মেইল ডিজাইন টেমপ্লেট (ঐচ্ছিক)' : 'Stationery Template (Optional)'}</span>
                  </label>
                  <select
                    value={selectedComposeTemplateId}
                    onChange={(e) => handlePickComposeTemplate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">{bn ? 'সাধারণ মেইল (কোনো টেমপ্লেট নয়)' : 'Plain Mail (No Template)'}</option>
                    {activeComposeMailTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                  {bn ? 'সাবজেক্ট' : 'Subject'}
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={180}
                  placeholder={bn ? 'মেইলের বিষয় লিখুন...' : 'Mail subject...'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-400">
                    {bn ? 'বার্তা' : 'Message Body'}
                  </label>
                  <span className="text-[10px] font-mono text-slate-500">
                    {body.length}/{features.maxMailBodyLength}
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={features.maxMailBodyLength}
                  placeholder={bn ? 'বিস্তারিত মেইল লিখুন...' : 'Write your message...'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500 resize-y"
                />
              </div>

              {features.allowMailAttachments && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <input
                    ref={composeFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAttachmentSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => composeFileRef.current?.click()}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-slate-700"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{bn ? 'ছবি যুক্ত করুন' : 'Attach Image'}</span>
                  </button>
                  {attachmentName && (
                    <div className="flex items-center gap-2 text-[11px] text-emerald-400 truncate">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{attachmentName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachmentUrl('');
                          setAttachmentName('');
                        }}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-end gap-2 bg-slate-950/60">
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={composeBusy}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                {composeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{bn ? 'মেইল পাঠান' : 'Send Mail'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Addresses, Aliases & Mail Inbox Theme Modal */}
      {!isGhostReadOnly && user && showAddressManager && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AtSign className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  {bn ? '@anomah.me এড্রেস ও অ্যালিয়াস' : '@anomah.me Addresses & Aliases'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressManager(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {addressMsg && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    addressMsg.type === 'ok'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                  }`}
                >
                  <span>{addressMsg.text}</span>
                </div>
              )}

              {/* Primary Address */}
              <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">
                    {bn ? 'প্রাইমারি মেইল এড্রেস' : 'Primary Address'}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400">
                    Active
                  </span>
                </div>
                <div className="text-sm font-mono font-bold text-white">
                  {formatMailAddress(user.primaryMailHandle || '')}
                </div>

                {features.allowPrimaryMailChange && (
                  <div className="pt-2 border-t border-slate-800 flex gap-2">
                    <input
                      type="text"
                      value={primaryChangeInput}
                      onChange={(e) => setPrimaryChangeInput(e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={addressBusy}
                      onClick={async () => {
                        setAddressBusy(true);
                        setAddressMsg(null);
                        try {
                          await claimPrimaryMailHandle(user, primaryChangeInput, features, language);
                          setAddressMsg({
                            type: 'ok',
                            text: bn ? 'প্রাইমারি এড্রেস আপডেট হয়েছে।' : 'Primary address updated.',
                          });
                        } catch (err) {
                          setAddressMsg({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Failed.',
                          });
                        } finally {
                          setAddressBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Privacy Aliases */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    {bn ? 'অ্যালিয়াস ইমেইল এড্রেস' : 'Privacy Alias Addresses'}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {(user.mailAliases || []).length} / {features.maxMailAliasesPerUser}
                  </span>
                </div>

                {!features.allowMailAliases || features.maxMailAliasesPerUser <= 0 ? (
                  <p className="text-xs text-slate-500">
                    {bn
                      ? 'অ্যাডমিন প্যানেল থেকে নতুন অ্যালিয়াস তৈরি বন্ধ রাখা হয়েছে।'
                      : 'Alias creation is currently disabled by administrator.'}
                  </p>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <div className="flex-1 flex items-center bg-slate-950 border border-slate-700 rounded-xl overflow-hidden">
                        <input
                          type="text"
                          value={newAliasInput}
                          onChange={(e) => setNewAliasInput(e.target.value)}
                          placeholder="work.alias"
                          maxLength={32}
                          className="flex-1 bg-transparent px-3 py-2 text-xs font-mono text-white focus:outline-none"
                        />
                        <span className="px-2.5 text-[11px] font-mono text-emerald-400">
                          @{ANOMAH_MAIL_DOMAIN}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={addressBusy || !newAliasInput.trim()}
                        onClick={async () => {
                          setAddressBusy(true);
                          setAddressMsg(null);
                          try {
                            await addMailAlias(user, newAliasInput, features, language);
                            setNewAliasInput('');
                            setAddressMsg({
                              type: 'ok',
                              text: bn ? 'নতুন অ্যালিয়াস যোগ হয়েছে!' : 'New alias added!',
                            });
                          } catch (err) {
                            setAddressMsg({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Failed.',
                            });
                          } finally {
                            setAddressBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
                      >
                        {bn ? 'যোগ করুন' : 'Add Alias'}
                      </button>
                    </div>

                    <div className="space-y-2">
                      {(user.mailAliases || []).map((a) => (
                        <div
                          key={a.handle}
                          className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-mono text-white truncate">
                              {formatMailAddress(a.handle)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {a.active
                                ? bn
                                  ? 'সক্রিয় (মেইল আসবে)'
                                  : 'Active (receiving)'
                                : bn
                                ? 'বিরতি (মেইল ব্লকড)'
                                : 'Paused (blocked)'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={addressBusy}
                              onClick={async () => {
                                setAddressBusy(true);
                                try {
                                  await toggleMailAliasActive(user, a.handle, !a.active);
                                } finally {
                                  setAddressBusy(false);
                                }
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              title={a.active ? 'Pause' : 'Resume'}
                            >
                              {a.active ? (
                                <Pause className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={addressBusy}
                              onClick={async () => {
                                setAddressBusy(true);
                                try {
                                  await deleteMailAlias(user, a.handle);
                                } finally {
                                  setAddressBusy(false);
                                }
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-rose-400 cursor-pointer"
                              title={bn ? 'ডিলিট' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Admin-Published Inbox Themes */}
              {activeInboxMailThemes.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Palette className="w-4 h-4 text-emerald-400" />
                    <span>{bn ? 'ইনবক্স ডিজাইন থিম' : 'Mail Inbox Design Theme'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectInboxTheme(null)}
                      className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                        !user.mailInboxThemeId
                          ? 'bg-emerald-500/10 border-emerald-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="font-semibold">{bn ? 'ডিফল্ট থিম' : 'Default Inbox'}</div>
                    </button>
                    {activeInboxMailThemes.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectInboxTheme(tpl.id)}
                        className={`p-2 rounded-xl border text-left text-xs cursor-pointer overflow-hidden space-y-1.5 ${
                          user.mailInboxThemeId === tpl.id
                            ? 'bg-emerald-500/10 border-emerald-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div
                          className="h-8 rounded-lg border border-white/10"
                          style={{
                            backgroundColor: tpl.canvasBg,
                            ...(tpl.bannerImageUrl
                              ? buildWallpaperReactStyle(tpl.bannerImageUrl, 30, 'cover')
                              : {}),
                          }}
                        />
                        <div className="flex items-center gap-2 px-0.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tpl.headerBg }}
                          />
                          <span className="font-semibold truncate">{tpl.name}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
