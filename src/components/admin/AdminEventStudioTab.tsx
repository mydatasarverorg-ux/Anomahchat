import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mail,
  MessageCircle,
  Monitor,
  Move,
  PartyPopper,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ScanLine,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  Type,
  Upload,
  UserCheck,
  Video,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';
import { probeWallpaperImage } from '../../utils/mediaUrl';
import {
  ALL_DECORATABLE_NAV_BUTTONS,
  DEFAULT_NAV_BUTTON_ORDER,
  compressBannerImageFile,
  getReadableTextColorForHex,
  normalizeBannerVideoInput,
  normalizeNavButtonOrder,
  resetEventUiStudioConfig,
  sanitizeBannerHeightPx,
  sanitizeFocalPercent,
  sanitizeHexColor,
  sanitizeMediaZoom,
  sanitizeOverlayOpacity,
  saveEventUiStudioConfig,
} from '../../services/eventStudioService';
import { EventBanner, EventVideoTvModal, triggerEventConfetti } from '../EventBanner';
import type {
  DecoratableNavButtonId,
  EventBannerDismissMode,
  EventBannerMediaType,
  EventBannerPlacement,
  EventBannerTextAlign,
  EventUiStudioConfig,
  NavButtonDecoration,
  NavButtonId,
} from '../../types/chat';

interface AdminEventStudioTabProps {
  language: string;
}

const ACCENT_PRESETS = ['#10b981', '#0ea5e9', '#f59e0b', '#f43f5e', '#8b5cf6', '#64748b'];
const QUICK_EMOJIS = ['🎈', '🌙', '🎉', '✨', '🔥', '❤️', '🎁', '⭐', '🕌', '🎊', '🇧🇩', '🆕'];

const NAV_BUTTON_META: Record<
  DecoratableNavButtonId,
  { labelEn: string; labelBn: string; icon: typeof MessageCircle; pinned?: boolean }
> = {
  chats: { labelEn: 'Chats', labelBn: 'চ্যাট', icon: MessageCircle },
  mail: { labelEn: 'Mail', labelBn: 'মেইল', icon: Mail },
  friends: { labelEn: 'Friends', labelBn: 'ফ্রেন্ডস', icon: UserCheck },
  scan: { labelEn: 'Scan QR', labelBn: 'স্ক্যান', icon: ScanLine },
  share: { labelEn: 'Share', labelBn: 'শেয়ার', icon: QrCode },
  admin: { labelEn: 'Admin', labelBn: 'অ্যাডমিন', icon: Shield },
  settings: { labelEn: 'Settings', labelBn: 'সেটিংস', icon: Settings, pinned: true },
};

function isoToLocalInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function localInputToIso(val: string): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

export function AdminEventStudioTab({ language }: AdminEventStudioTabProps) {
  const bn = language === 'bn';
  const { user } = useAuth();
  const { eventUiStudio } = usePlatform();

  const [draft, setDraft] = useState<EventUiStudioConfig>(() => eventUiStudio);
  const [selectedButtonId, setSelectedButtonId] = useState<DecoratableNavButtonId>('mail');
  const [section, setSection] = useState<'banner' | 'buttons' | 'preview'>('banner');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [testTvOpen, setTestTvOpen] = useState(false);
  const [draggedId, setDraggedId] = useState<NavButtonId | null>(null);
  const [dragOverId, setDragOverId] = useState<NavButtonId | null>(null);

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [probingImage, setProbingImage] = useState(false);
  const [probingVideo, setProbingVideo] = useState(false);
  const [videoProbeResult, setVideoProbeResult] = useState<{
    url: string;
    mode: 'direct' | 'drive_iframe' | 'failed';
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync draft when remote updates arrive and user hasn't modified locally
  const serializedSaved = useMemo(
    () =>
      JSON.stringify({
        banner: eventUiStudio.banner,
        navButtonOrder: eventUiStudio.navButtonOrder,
        navDecorations: eventUiStudio.navDecorations,
        tieDecorationsToBannerSchedule: eventUiStudio.tieDecorationsToBannerSchedule,
      }),
    [eventUiStudio]
  );

  const serializedDraft = useMemo(
    () =>
      JSON.stringify({
        banner: draft.banner,
        navButtonOrder: draft.navButtonOrder,
        navDecorations: draft.navDecorations,
        tieDecorationsToBannerSchedule: draft.tieDecorationsToBannerSchedule,
      }),
    [draft]
  );

  const isDirty = serializedDraft !== serializedSaved;
  const lastRemoteRef = useRef(serializedSaved);

  useEffect(() => {
    if (serializedSaved !== lastRemoteRef.current) {
      if (serializedDraft === lastRemoteRef.current) {
        setDraft(eventUiStudio);
      }
      lastRemoteRef.current = serializedSaved;
    }
  }, [serializedSaved, serializedDraft, eventUiStudio]);

  const updateBanner = <K extends keyof EventUiStudioConfig['banner']>(
    key: K,
    value: EventUiStudioConfig['banner'][K]
  ) => {
    setStatusMsg(null);
    setDraft((prev) => ({
      ...prev,
      banner: {
        ...prev.banner,
        [key]: value,
      },
    }));
  };

  const updateDecoration = (
    buttonId: DecoratableNavButtonId,
    patch: Partial<NavButtonDecoration>
  ) => {
    setStatusMsg(null);
    setDraft((prev) => {
      const current = prev.navDecorations[buttonId] || {};
      const next: NavButtonDecoration = {
        ...current,
        ...patch,
      };
      const nextMap = { ...prev.navDecorations };
      if (
        !next.emoji?.trim() &&
        !next.badgeText?.trim() &&
        !next.pulse &&
        !next.tooltipEn?.trim() &&
        !next.tooltipBn?.trim()
      ) {
        delete nextMap[buttonId];
      } else {
        nextMap[buttonId] = next;
      }
      return {
        ...prev,
        navDecorations: nextMap,
      };
    });
  };

  const clearDecoration = (buttonId: DecoratableNavButtonId) => {
    setStatusMsg(null);
    setDraft((prev) => {
      const nextMap = { ...prev.navDecorations };
      delete nextMap[buttonId];
      return { ...prev, navDecorations: nextMap };
    });
  };

  const reorderButtons = (fromId: NavButtonId, toId: NavButtonId) => {
    if (fromId === toId) return;
    setStatusMsg(null);
    setDraft((prev) => {
      const order = normalizeNavButtonOrder(prev.navButtonOrder);
      const fromIdx = order.indexOf(fromId);
      const toIdx = order.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...order];
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, fromId);
      return { ...prev, navButtonOrder: next };
    });
  };

  const moveButton = (id: NavButtonId, delta: -1 | 1) => {
    const order = normalizeNavButtonOrder(draft.navButtonOrder);
    const idx = order.indexOf(id);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= order.length) return;
    reorderButtons(id, order[targetIdx]);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    setStatusMsg(null);
    try {
      const dataUrl = await compressBannerImageFile(file);
      updateBanner('mediaType', 'image');
      updateBanner('mediaUrl', dataUrl);
      setStatusMsg({
        type: 'success',
        text: bn
          ? 'ছবিটি সফলভাবে কম্প্রেস করে যুক্ত করা হয়েছে। সেভ করতে "প্রকাশ করুন" বাটনে ক্লিক করুন।'
          : 'Image compressed and attached. Click "Save & Publish" to apply live.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : bn
            ? 'ছবিটি আপলোড করা যায়নি।'
            : 'Could not process image file.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleProbeImageUrl = async () => {
    const raw = draft.banner.mediaUrl.trim();
    if (!raw) return;
    setProbingImage(true);
    setStatusMsg(null);
    try {
      const res = await probeWallpaperImage(raw);
      if (res.ok && res.resolvedUrl) {
        updateBanner('mediaUrl', res.resolvedUrl);
        setStatusMsg({
          type: 'success',
          text: res.wasConverted
            ? bn
              ? 'Google Drive লিংকটি সরাসরি ইমেজ লিংকে রূপান্তর ও যাচাই করা হয়েছে!'
              : 'Google Drive link converted and verified!'
            : bn
            ? 'ইমেজ লিংকটি যাচাই করা হয়েছে এবং কাজ করছে!'
            : 'Image URL verified and loading cleanly!',
        });
      } else {
        setStatusMsg({
          type: 'error',
          text:
            res.error === 'not_https'
              ? bn
                ? 'নিরাপত্তার জন্য শুধুমাত্র https:// লিংক ব্যবহার করুন।'
                : 'For security, only https:// links are allowed.'
              : bn
              ? 'ইমেজটি লোড করা যায়নি। লিংকটি পাবলিক কি না পরীক্ষা করুন।'
              : 'Could not load image. Verify the link is publicly accessible.',
        });
      }
    } finally {
      setProbingImage(false);
    }
  };

  const handleProbeVideoUrl = async () => {
    const raw = draft.banner.mediaUrl.trim();
    if (!raw) return;
    setStatusMsg(null);
    setVideoProbeResult(null);

    if (!/^https:\/\//i.test(raw)) {
      setStatusMsg({
        type: 'error',
        text: bn
          ? 'নিরাপত্তার জন্য শুধুমাত্র https:// ভিডিও লিংক ব্যবহার করুন।'
          : 'For security, only https:// video links are allowed.',
      });
      return;
    }

    const info = normalizeBannerVideoInput(raw);
    if (!info.streamCandidates.length) {
      setVideoProbeResult({ url: raw, mode: 'failed' });
      return;
    }

    setProbingVideo(true);
    try {
      const testCandidate = (src: string) =>
        new Promise<boolean>((resolve) => {
          const v = document.createElement('video');
          let done = false;
          const finish = (ok: boolean) => {
            if (done) return;
            done = true;
            window.clearTimeout(timer);
            v.removeEventListener('loadedmetadata', onOk);
            v.removeEventListener('canplay', onOk);
            v.removeEventListener('error', onErr);
            v.pause();
            v.removeAttribute('src');
            v.load();
            resolve(ok);
          };
          const onOk = () => finish(true);
          const onErr = () => finish(false);
          const timer = window.setTimeout(() => finish(false), 8000);
          v.muted = true;
          v.playsInline = true;
          v.preload = 'metadata';
          v.addEventListener('loadedmetadata', onOk, { once: true });
          v.addEventListener('canplay', onOk, { once: true });
          v.addEventListener('error', onErr, { once: true });
          v.src = src;
          v.load();
        });

      let directOk = false;
      for (const candidate of info.streamCandidates) {
        const ok = await testCandidate(candidate);
        if (ok) {
          directOk = true;
          break;
        }
      }

      if (directOk) {
        setVideoProbeResult({ url: raw, mode: 'direct' });
      } else if (info.isGoogleDrive && info.previewUrl) {
        setVideoProbeResult({ url: raw, mode: 'drive_iframe' });
      } else {
        setVideoProbeResult({ url: raw, mode: 'failed' });
      }
    } finally {
      setProbingVideo(false);
    }
  };

  const handleSave = async () => {
    if (!user?.email) return;
    setStatusMsg(null);

    if (draft.banner.ctaUrl.trim() && !/^https:\/\//i.test(draft.banner.ctaUrl.trim())) {
      setStatusMsg({
        type: 'error',
        text: bn
          ? 'CTA বাটনের লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।'
          : 'CTA button URL must start with https://',
      });
      return;
    }

    if (
      draft.banner.mediaType === 'video' &&
      draft.banner.mediaUrl.trim() &&
      !/^https:\/\//i.test(draft.banner.mediaUrl.trim())
    ) {
      setStatusMsg({
        type: 'error',
        text: bn
          ? 'ভিডিও ব্যানারের লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।'
          : 'Video banner URL must start with https://',
      });
      return;
    }

    if (
      draft.banner.mediaType === 'video' &&
      draft.banner.mobileMediaUrl?.trim() &&
      !/^https:\/\//i.test(draft.banner.mobileMediaUrl.trim())
    ) {
      setStatusMsg({
        type: 'error',
        text: bn
          ? 'মোবাইল ভিডিও লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।'
          : 'Mobile video URL must start with https://',
      });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveEventUiStudioConfig(draft, user.email);
      setDraft(saved);
      lastRemoteRef.current = JSON.stringify({
        banner: saved.banner,
        navButtonOrder: saved.navButtonOrder,
        navDecorations: saved.navDecorations,
        tieDecorationsToBannerSchedule: saved.tieDecorationsToBannerSchedule,
      });
      setStatusMsg({
        type: 'success',
        text: bn
          ? 'সব পরিবর্তন সফলভাবে সেভ ও সকল ইউজারের জন্য লাইভ হয়েছে!'
          : 'Changes saved and published live for all users!',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : bn
            ? 'সেভ করা যায়নি। আবার চেষ্টা করুন।'
            : 'Failed to save configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (!user?.email) return;
    setResetting(true);
    setConfirmReset(false);
    setStatusMsg(null);
    try {
      const saved = await resetEventUiStudioConfig(user.email);
      setDraft(saved);
      lastRemoteRef.current = JSON.stringify({
        banner: saved.banner,
        navButtonOrder: saved.navButtonOrder,
        navDecorations: saved.navDecorations,
        tieDecorationsToBannerSchedule: saved.tieDecorationsToBannerSchedule,
      });
      setStatusMsg({
        type: 'success',
        text: bn
          ? 'ব্যানার ও বাটন লেআউট ডিফল্ট অবস্থায় ফিরিয়ে আনা হয়েছে।'
          : 'Event banner and button layout reset to default.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : bn
            ? 'রিসেট করা যায়নি।'
            : 'Failed to reset.',
      });
    } finally {
      setResetting(false);
    }
  };

  const bumpCampaignId = () => {
    updateBanner('campaignId', `event-${Date.now().toString(36)}`);
  };

  const orderedButtons = normalizeNavButtonOrder(draft.navButtonOrder);
  const selectedMeta = NAV_BUTTON_META[selectedButtonId];
  const selectedDecoration = draft.navDecorations[selectedButtonId] || {};

  return (
    <div className="space-y-5 pb-6">
      {/* Header & Global Publish Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-base font-bold text-white">
              {bn ? 'ইভেন্ট ও UI স্টুডিও' : 'Event & UI Studio'}
            </h2>
            {isDirty && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10.5px] font-semibold">
                {bn ? 'অসংরক্ষিত' : 'Unsaved'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            {bn
              ? 'শুধুমাত্র অ্যাডমিন এখান থেকে সবার জন্য ইভেন্ট/ভিডিও উইশ ব্যানার, বাটনের ইমোজি-ব্যাজ এবং ড্র্যাগ-অ্যান্ড-ড্রপ বাটন অর্ডার নিয়ন্ত্রণ করতে পারবেন।'
              : 'Admin-only global control for seasonal event/video banners, navigation button emoji badges, and drag-and-drop button order for all users.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!confirmReset ? (
            <button
              type="button"
              disabled={saving || resetting}
              onClick={() => setConfirmReset(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{bn ? 'ডিফল্ট' : 'Reset'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-rose-950/50 border border-rose-500/40 rounded-xl px-2 py-1">
              <span className="text-[11px] text-rose-200 font-medium px-1">
                {bn ? 'নিশ্চিত?' : 'Reset all?'}
              </span>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetAll}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                {bn ? 'হ্যাঁ' : 'Yes'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
              >
                {bn ? 'না' : 'No'}
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={saving || resetting}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{bn ? 'সেভ ও প্রকাশ করুন' : 'Save & Publish'}</span>
          </button>
        </div>
      </div>

      {/* Status Alert */}
      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-slate-900/70 p-1.5 rounded-2xl border border-slate-800 w-fit">
        {(
          [
            {
              id: 'banner',
              icon: ImageIcon,
              label: bn ? 'ইভেন্ট ও ভিডিও ব্যানার' : 'Event & Video Banner',
            },
            {
              id: 'buttons',
              icon: Layers,
              label: bn ? 'বাটন অর্ডার ও ইমোজি' : 'Buttons & Emoji Badges',
            },
            {
              id: 'preview',
              icon: Sparkles,
              label: bn ? 'লাইভ প্রিভিউ' : 'Live Preview',
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-slate-800 text-white border border-slate-700'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: EVENT & VIDEO WISH BANNER */}
      {section === 'banner' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2 space-y-4">
            {/* Master Toggle & Placement */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {bn ? 'ইভেন্ট ব্যানার চালু করুন' : 'Enable Event Banner'}
                  </h3>
                  <p className="text-[11.5px] text-slate-400 mt-0.5">
                    {bn
                      ? 'চালু করলে নির্বাচিত স্থানে ও নির্ধারিত সময়ে সবার স্ক্রিনে দেখাবে।'
                      : 'When enabled, displays globally in the chosen placement and schedule window.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateBanner('enabled', !draft.banner.enabled)}
                  className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    draft.banner.enabled ? 'bg-emerald-600' : 'bg-slate-700'
                  }`}
                  aria-pressed={draft.banner.enabled}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                      draft.banner.enabled ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
                {(
                  [
                    {
                      id: 'top_strip',
                      title: bn ? 'টপ স্ট্রিপ' : 'Top Strip',
                      desc: bn ? 'একদম উপরে পাতলা বার' : 'Compact bar at the top',
                    },
                    {
                      id: 'sidebar_top',
                      title: bn ? 'সাইডবার কার্ড' : 'Sidebar Card',
                      desc: bn ? 'চ্যাট লিস্টের উপরে কার্ড' : 'Card above chat list',
                    },
                    {
                      id: 'popup_modal',
                      title: bn ? 'পপ-আপ উইশ' : 'Popup Wish',
                      desc: bn ? 'মাঝখানে বড় কার্ড/ভিডিও' : 'Centered modal card',
                    },
                  ] as Array<{ id: EventBannerPlacement; title: string; desc: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => updateBanner('placement', p.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      draft.banner.placement === p.id
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-white'
                        : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{p.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Media Type & Source */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">
                  {bn ? 'মিডিয়া ধরন' : 'Media Type'}
                </h3>
                <div className="flex gap-1.5 bg-slate-950/60 p-1 rounded-xl border border-slate-800">
                  {(
                    [
                      { id: 'none', label: bn ? 'টেক্সট' : 'Text Only', icon: Type },
                      { id: 'image', label: bn ? 'ছবি / GIF' : 'Image / GIF', icon: ImageIcon },
                      { id: 'video', label: bn ? 'ভিডিও' : 'Video', icon: Video },
                    ] as Array<{ id: EventBannerMediaType; label: string; icon: typeof Type }>
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = draft.banner.mediaType === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          updateBanner('mediaType', m.id);
                          if (m.id === 'none') updateBanner('mediaUrl', '');
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                          active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {draft.banner.mediaType === 'image' && (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={draft.banner.mediaUrl.startsWith('data:') ? '' : draft.banner.mediaUrl}
                      onChange={(e) => updateBanner('mediaUrl', e.target.value)}
                      placeholder={
                        draft.banner.mediaUrl.startsWith('data:')
                          ? bn
                            ? 'আপলোড করা ছবি যুক্ত আছে (বদলাতে নতুন লিংক দিন)'
                            : 'Uploaded image attached (paste HTTPS link to replace)'
                          : 'https://... (Image, GIF, or Google Drive share link)'
                      }
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={probingImage || !draft.banner.mediaUrl.trim() || draft.banner.mediaUrl.startsWith('data:')}
                      onClick={handleProbeImageUrl}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {probingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{bn ? 'যাচাই' : 'Verify'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{bn ? 'ছবি আপলোড করুন' : 'Upload Image'}</span>
                    </button>
                    {draft.banner.mediaUrl && (
                      <button
                        type="button"
                        onClick={() => updateBanner('mediaUrl', '')}
                        className="px-2.5 py-1.5 rounded-xl text-rose-400 hover:bg-rose-500/10 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{bn ? 'মুছুন' : 'Remove'}</span>
                      </button>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {bn
                        ? 'সরাসরি আপলোডে ছবি অটো-কম্প্রেস হবে (GIF সর্বোচ্চ ১৭০ KB)।'
                        : 'Direct uploads auto-compress (GIF max 170 KB).'}
                    </span>
                  </div>
                </div>
              )}

              {draft.banner.mediaType === 'video' && (() => {
                const videoInfo = normalizeBannerVideoInput(draft.banner.mediaUrl);
                const activeProbe =
                  videoProbeResult && videoProbeResult.url === draft.banner.mediaUrl.trim()
                    ? videoProbeResult.mode
                    : null;
                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={draft.banner.mediaUrl}
                        onChange={(e) => {
                          setVideoProbeResult(null);
                          updateBanner('mediaUrl', e.target.value);
                        }}
                        placeholder="https://drive.google.com/file/d/.../view  or  https://.../banner.mp4"
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={probingVideo || !draft.banner.mediaUrl.trim()}
                        onClick={handleProbeVideoUrl}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {probingVideo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{bn ? 'যাচাই' : 'Verify'}</span>
                      </button>
                    </div>

                    {activeProbe === 'direct' && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 leading-relaxed">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold">
                            {bn
                              ? 'দারুণ! ভিডিওটি সরাসরি ক্লিন প্লেয়ারে চলবে।'
                              : 'Clean direct video stream verified!'}
                          </div>
                          <div className="text-emerald-200/80 mt-0.5">
                            {bn
                              ? 'কোনো লাইন/সিক বার, পজ/প্লে আইকন বা বর্ডার ছাড়াই স্বয়ংক্রিয়ভাবে লুপ হয়ে চলবে।'
                              : 'Plays borderless with zero seek bar, zero overlay icons, and seamless silent looping.'}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeProbe === 'drive_iframe' && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                        <div>
                          <div className="font-semibold text-amber-300">
                            {bn
                              ? 'Google Drive সরাসরি স্ট্রিম বন্ধ রেখেছে — Drive প্লেয়ার চালু হবে।'
                              : 'Google Drive blocked direct streaming — Drive iframe player will be used.'}
                          </div>
                          <div className="text-amber-100/85 mt-0.5">
                            {bn
                              ? 'Google Drive-এর নিজস্ব প্লেয়ারের ভেতরের সাদা টানার লাইন, পজ চিহ্ন ও ↗ আইকন কোনো অ্যাপই সরাতে পারে না। একদম পরিষ্কার বর্ডার ও আইকনবিহীন ভিডিওর জন্য সরাসরি HTTPS .mp4 লিংক (যেমন: GitHub Releases, Firebase Storage বা Cloudinary) ব্যবহার করুন।'
                              : "Google Drive's built-in seek bar, pause icon, and pop-out button cannot be removed by any app. For 100% clean borderless looping, host the clip on a direct HTTPS .mp4 URL (e.g. GitHub Releases, Firebase Storage, or Cloudinary)."}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeProbe === 'failed' && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                        <div>
                          {bn
                            ? 'ভিডিওটি চালু করা যায়নি। লিংকটি পাবলিক কি না এবং সরাসরি MP4/WebM ফরম্যাট কি না যাচাই করুন।'
                            : 'Could not decode this video URL. Confirm it is publicly accessible and uses a direct MP4/WebM format.'}
                        </div>
                      </div>
                    )}

                    {!activeProbe && videoInfo.isGoogleDrive && videoInfo.fileId && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 text-[11px] text-slate-300 leading-relaxed">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                        <div>
                          <div className="font-semibold text-white">
                            {bn
                              ? 'Google Drive লিংক শনাক্ত হয়েছে'
                              : 'Google Drive link detected'}
                          </div>
                          <div className="text-slate-300/90 mt-0.5">
                            {bn
                              ? 'শেয়ার পারমিশন "Anyone with the link → Viewer" রাখুন। ক্লিন প্লে হয় কি না দেখতে "যাচাই" বাটনে চাপ দিন।'
                              : 'Keep sharing set to "Anyone with the link → Viewer". Tap "Verify" to test whether direct chromeless playback works.'}
                          </div>
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {bn
                        ? 'একদম সিক-বার ও আইকন ছাড়া ব্যানার ভিডিওর জন্য সরাসরি https://.../video.mp4 লিংক সবচেয়ে ভালো কাজ করে (১–৫ MB)।'
                        : 'For zero seek bar or player icons, a direct https://.../video.mp4 URL (1–5 MB) works best.'}
                    </p>
                  </div>
                );
              })()}

              {/* Live Inline Design Preview (Desktop / Mobile APK Switcher) */}
              {(draft.banner.titleEn ||
                draft.banner.titleBn ||
                draft.banner.messageEn ||
                draft.banner.messageBn ||
                draft.banner.mediaUrl) && (
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      {bn ? 'লাইভ ডিজাইন প্রিভিউ' : 'Live Design Preview'}
                    </span>
                    <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPreviewViewport('desktop')}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                          previewViewport === 'desktop'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Monitor className="w-3 h-3" />
                        <span>{bn ? 'ডেস্কটপ' : 'Desktop'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewViewport('mobile')}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                          previewViewport === 'mobile'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Smartphone className="w-3 h-3" />
                        <span>{bn ? 'মোবাইল / APK' : 'Mobile / APK'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 overflow-hidden flex justify-center">
                    <div
                      className={
                        previewViewport === 'mobile'
                          ? 'w-full max-w-[360px] rounded-xl overflow-hidden border border-slate-800'
                          : 'w-full rounded-xl overflow-hidden'
                      }
                    >
                      <EventBanner
                        placement={draft.banner.placement}
                        previewBanner={draft.banner}
                        previewViewport={previewViewport}
                        isPreview
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Banner Height / Size, Desktop vs Mobile Design & Window Framing Controls */}
              {draft.banner.mediaType !== 'none' && (
                <div className="pt-3 border-t border-slate-800 space-y-4">
                  {/* Video In-App TV Player Option */}
                  {draft.banner.mediaType === 'video' && (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <Tv className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>
                            {bn
                              ? 'ট্যাপ করলেই ইন-অ্যাপ টিভি প্লেয়ার (অডিও ছাড়া)'
                              : 'Tap-to-Open In-App TV Player (Muted)'}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-400 mt-0.5 leading-relaxed">
                          {bn
                            ? 'ব্যানারে ভিডিও সবসময় মিউট চলবে। ইউজার চাপ দিলে অ্যাপের ভেতরেই বড় পর্দায় (অডিও ছাড়া) পুরো ভিডিও চলবে।'
                            : 'Banner loops strictly muted. Tapping opens the full uncropped video muted inside the app.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {draft.banner.mediaUrl.trim() && (
                          <button
                            type="button"
                            onClick={() => setTestTvOpen(true)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <Tv className="w-3 h-3" />
                            <span>{bn ? 'টেস্ট করুন' : 'Test TV'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateBanner(
                              'enableVideoPopup',
                              draft.banner.enableVideoPopup === false ? true : false
                            )
                          }
                          className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                            draft.banner.enableVideoPopup !== false
                              ? 'bg-emerald-600'
                              : 'bg-slate-700'
                          }`}
                          aria-pressed={draft.banner.enableVideoPopup !== false}
                        >
                          <span
                            className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                              draft.banner.enableVideoPopup !== false ? 'left-6' : 'left-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Desktop Design Controls */}
                  <div className="p-3 rounded-xl bg-slate-950/45 border border-slate-800 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{bn ? 'ডেস্কটপ ডিজাইন' : 'Desktop Design'}</span>
                    </div>

                    {draft.banner.placement === 'top_strip' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            {
                              id: 'compact',
                              title: bn ? 'পাশে ছোট (Compact)' : 'Compact Thumbnail',
                              desc: bn
                                ? 'বাম পাশে ছোট ক্লিপ, পাশে লেখা ও বাটন'
                                : 'Small clip beside title & button',
                            },
                            {
                              id: 'full_banner',
                              title: bn ? 'পুরো ব্যানার জুড়ে (Full-Width)' : 'Full-Width Banner',
                              desc: bn
                                ? 'পুরো ডিজাইন জুড়ে ভিডিও/ছবি, তার উপর লেখা'
                                : 'Full-bleed design with overlaid text',
                            },
                          ] as const
                        ).map((mode) => {
                          const active =
                            (draft.banner.mediaLayoutMode || 'compact') === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => updateBanner('mediaLayoutMode', mode.id)}
                              className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                                active
                                  ? 'bg-emerald-500/10 border-emerald-500/50 text-white'
                                  : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              <div className="text-[11.5px] font-semibold">{mode.title}</div>
                              <div className="text-[10.5px] text-slate-400 mt-0.5">{mode.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'ডেস্কটপ উচ্চতা / সাইজ' : 'Desktop Height / Size'}
                        </label>
                        <span className="text-[11px] font-mono font-semibold text-emerald-400">
                          {sanitizeBannerHeightPx(draft.banner.bannerHeightPx, 64, 360)}px
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { px: 52, label: bn ? 'চিকন (52px)' : 'Slim (52px)' },
                            { px: 88, label: bn ? 'মাঝারি (88px)' : 'Medium (88px)' },
                            { px: 140, label: bn ? 'বড় (140px)' : 'Large (140px)' },
                            { px: 220, label: bn ? 'হিরো (220px)' : 'Hero (220px)' },
                            { px: 300, label: bn ? 'পুরো ডিজাইন (300px)' : 'Full (300px)' },
                          ] as const
                        ).map((preset) => {
                          const currentPx = sanitizeBannerHeightPx(draft.banner.bannerHeightPx, 64, 360);
                          const active = currentPx === preset.px;
                          return (
                            <button
                              key={preset.px}
                              type="button"
                              onClick={() => updateBanner('bannerHeightPx', preset.px)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-medium border transition cursor-pointer ${
                                active
                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                  : 'bg-slate-950/60 text-slate-300 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="range"
                        min={36}
                        max={360}
                        step={4}
                        value={sanitizeBannerHeightPx(draft.banner.bannerHeightPx, 64, 360)}
                        onChange={(e) =>
                          updateBanner(
                            'bannerHeightPx',
                            sanitizeBannerHeightPx(Number(e.target.value), 64, 360)
                          )
                        }
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Mobile / APK Separate Design Controls */}
                  <div className="p-3 rounded-xl bg-slate-950/45 border border-slate-800 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                      <span>{bn ? 'মোবাইল ও APK ডিজাইন (আলাদা)' : 'Mobile / APK Design (Separate)'}</span>
                    </div>

                    {draft.banner.placement === 'top_strip' && (
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'compact', title: bn ? 'মোবাইল: Compact' : 'Mobile: Compact' },
                            { id: 'full_banner', title: bn ? 'মোবাইল: Full-Width' : 'Mobile: Full-Width' },
                          ] as const
                        ).map((mode) => {
                          const currentMode =
                            draft.banner.mobileMediaLayoutMode ||
                            draft.banner.mediaLayoutMode ||
                            'compact';
                          const active = currentMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => updateBanner('mobileMediaLayoutMode', mode.id)}
                              className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                                active
                                  ? 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                                  : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              {mode.title}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'মোবাইল / APK উচ্চতা' : 'Mobile / APK Height'}
                        </label>
                        <span className="text-[11px] font-mono font-semibold text-sky-400">
                          {sanitizeBannerHeightPx(draft.banner.mobileBannerHeightPx, 56, 280)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={36}
                        max={280}
                        step={4}
                        value={sanitizeBannerHeightPx(draft.banner.mobileBannerHeightPx, 56, 280)}
                        onChange={(e) =>
                          updateBanner(
                            'mobileBannerHeightPx',
                            sanitizeBannerHeightPx(Number(e.target.value), 56, 280)
                          )
                        }
                        className="w-full accent-sky-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10.5px] font-medium text-slate-400 block">
                        {bn
                          ? 'মোবাইল/APK-এর জন্য আলাদা লিংক (ঐচ্ছিক — খালি রাখলে ডেস্কটপেরটাই চলবে)'
                          : 'Separate Mobile/APK Media URL (optional — defaults to Desktop media)'}
                      </label>
                      <input
                        type="url"
                        value={draft.banner.mobileMediaUrl || ''}
                        onChange={(e) => updateBanner('mobileMediaUrl', e.target.value)}
                        placeholder="https://... (Optional mobile image, GIF, or Google Drive video)"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {/* Non-Destructive Window / Focal Framing Controls */}
                  <div className="p-3 rounded-xl bg-slate-950/45 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Move className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {bn
                            ? 'জানলা ফ্রেমিং (ক্রপ না করে দেখানোর অংশ)'
                            : 'Window Framing (No-Crop Focal View)'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateBanner('mediaFocalX', 50);
                          updateBanner('mediaFocalY', 50);
                          updateBanner('mediaZoom', 1);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-medium cursor-pointer"
                      >
                        {bn ? 'রিসেট' : 'Reset'}
                      </button>
                    </div>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed">
                      {bn
                        ? 'মূল ছবি/ভিডিও একদম কাটবে না। নিচের স্লাইডার দিয়ে ডান-বাম, উপর-নিচ ও জুম করে ঠিক যেটুকু অংশ ব্যানারে দেখাতে চান সেট করুন।'
                        : 'Original file stays untouched. Slide X/Y and Zoom to choose which exact window shows inside the banner frame.'}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-slate-300">{bn ? 'ডান-বাম (X)' : 'Horizontal (X)'}</span>
                          <span className="font-mono text-amber-300">
                            {sanitizeFocalPercent(draft.banner.mediaFocalX, 50)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={sanitizeFocalPercent(draft.banner.mediaFocalX, 50)}
                          onChange={(e) =>
                            updateBanner('mediaFocalX', sanitizeFocalPercent(Number(e.target.value), 50))
                          }
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-slate-300">{bn ? 'উপর-নিচ (Y)' : 'Vertical (Y)'}</span>
                          <span className="font-mono text-amber-300">
                            {sanitizeFocalPercent(draft.banner.mediaFocalY, 50)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={sanitizeFocalPercent(draft.banner.mediaFocalY, 50)}
                          onChange={(e) =>
                            updateBanner('mediaFocalY', sanitizeFocalPercent(Number(e.target.value), 50))
                          }
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-slate-300">{bn ? 'জুম (Zoom)' : 'Zoom'}</span>
                          <span className="font-mono text-amber-300">
                            {sanitizeMediaZoom(draft.banner.mediaZoom, 1).toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={3}
                          step={0.05}
                          value={sanitizeMediaZoom(draft.banner.mediaZoom, 1)}
                          onChange={(e) =>
                            updateBanner('mediaZoom', sanitizeMediaZoom(Number(e.target.value), 1))
                          }
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Text Alignment & Backdrop Overlay Darkness for Full-Width Top Strip */}
                    {draft.banner.placement === 'top_strip' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                        <div className="space-y-1.5">
                          <label className="text-[10.5px] font-medium text-slate-300 block">
                            {bn ? 'লেখার অবস্থান (Full-Width)' : 'Text Alignment (Full-Width)'}
                          </label>
                          <div className="flex gap-1.5">
                            {(
                              [
                                { id: 'left', icon: AlignLeft, label: bn ? 'বাম' : 'Left' },
                                { id: 'center', icon: AlignCenter, label: bn ? 'মাঝ' : 'Center' },
                                { id: 'right', icon: AlignRight, label: bn ? 'ডান' : 'Right' },
                              ] as Array<{ id: EventBannerTextAlign; icon: typeof AlignLeft; label: string }>
                            ).map((a) => {
                              const Icon = a.icon;
                              const active = (draft.banner.textAlign || 'left') === a.id;
                              return (
                                <button
                                  key={a.id}
                                  type="button"
                                  onClick={() => updateBanner('textAlign', a.id)}
                                  className={`flex-1 py-1.5 rounded-lg border text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                                    active
                                      ? 'bg-emerald-600 text-white border-emerald-500'
                                      : 'bg-slate-950/60 text-slate-300 border-slate-700 hover:border-slate-500'
                                  }`}
                                >
                                  <Icon className="w-3 h-3" />
                                  <span>{a.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[10.5px]">
                            <span className="text-slate-300">
                              {bn ? 'লেখার পেছনের ছায়া' : 'Overlay Darkness'}
                            </span>
                            <span className="font-mono text-slate-200">
                              {sanitizeOverlayOpacity(draft.banner.overlayOpacity, 55)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={90}
                            step={5}
                            value={sanitizeOverlayOpacity(draft.banner.overlayOpacity, 55)}
                            onChange={(e) =>
                              updateBanner(
                                'overlayOpacity',
                                sanitizeOverlayOpacity(Number(e.target.value), 55)
                              )
                            }
                            className="w-full accent-emerald-500 cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Text Content & CTA */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3.5">
              <h3 className="text-sm font-semibold text-white">
                {bn ? 'শিরোনাম, বার্তা ও বাটন' : 'Title, Message & Button'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'শিরোনাম (বাংলা)' : 'Title (Bangla)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.banner.titleBn}
                    onChange={(e) => updateBanner('titleBn', e.target.value)}
                    placeholder="ঈদ মোবারক! 🎉"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'শিরোনাম (English)' : 'Title (English)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.banner.titleEn}
                    onChange={(e) => updateBanner('titleEn', e.target.value)}
                    placeholder="Eid Mubarak! 🎉"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'বার্তা (বাংলা)' : 'Message (Bangla)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draft.banner.messageBn}
                    onChange={(e) => updateBanner('messageBn', e.target.value)}
                    placeholder="আপনাকে এবং আপনার পরিবারকে জানাই আন্তরিক শুভেচ্ছা।"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'বার্তা (English)' : 'Message (English)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draft.banner.messageEn}
                    onChange={(e) => updateBanner('messageEn', e.target.value)}
                    placeholder="Wishing you and your family peace and joy."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'বাটন লেখা (বাংলা)' : 'CTA Label (Bangla)'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={draft.banner.ctaLabelBn}
                    onChange={(e) => updateBanner('ctaLabelBn', e.target.value)}
                    placeholder="বিস্তারিত দেখুন"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'বাটন লেখা (English)' : 'CTA Label (English)'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={draft.banner.ctaLabelEn}
                    onChange={(e) => updateBanner('ctaLabelEn', e.target.value)}
                    placeholder="Learn More"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'বাটন লিংক (https://)' : 'CTA Link (https://)'}
                  </label>
                  <input
                    type="url"
                    maxLength={500}
                    value={draft.banner.ctaUrl}
                    onChange={(e) => updateBanner('ctaUrl', e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Color, Schedule, Dismiss Policy, Confetti */}
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                {bn ? 'অ্যাক্সেন্ট রঙ' : 'Accent Color'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateBanner('accentColor', hex)}
                    className={`w-7 h-7 rounded-lg cursor-pointer transition ${
                      draft.banner.accentColor.toLowerCase() === hex.toLowerCase()
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={hex}
                  />
                ))}
                <input
                  type="color"
                  value={sanitizeHexColor(draft.banner.accentColor, '#10b981')}
                  onChange={(e) => updateBanner('accentColor', e.target.value)}
                  className="w-8 h-7 rounded-lg bg-transparent border border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  {bn ? 'অটো-শিডিউল' : 'Auto Schedule'}
                </h3>
              </div>
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'শুরুর সময় (ঐচ্ছিক)' : 'Start Time (optional)'}
                  </label>
                  <input
                    type="datetime-local"
                    value={isoToLocalInput(draft.banner.startAt)}
                    onChange={(e) => updateBanner('startAt', localInputToIso(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-400">
                    {bn ? 'শেষের সময় (ঐচ্ছিক)' : 'End Time (optional)'}
                  </label>
                  <input
                    type="datetime-local"
                    value={isoToLocalInput(draft.banner.endAt)}
                    onChange={(e) => updateBanner('endAt', localInputToIso(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {(draft.banner.startAt || draft.banner.endAt) && (
                  <button
                    type="button"
                    onClick={() => {
                      updateBanner('startAt', '');
                      updateBanner('endAt', '');
                    }}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    {bn ? 'সময়সূচি মুছে দিন' : 'Clear schedule'}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                {bn ? 'বন্ধ করার নিয়ম' : 'Dismiss Policy'}
              </h3>
              <select
                value={draft.banner.dismissMode}
                onChange={(e) =>
                  updateBanner('dismissMode', e.target.value as EventBannerDismissMode)
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="session">
                  {bn ? 'প্রতি সেশনে ১ বার' : 'Once per session'}
                </option>
                <option value="daily">{bn ? 'প্রতিদিন ১ বার' : 'Once per day'}</option>
                <option value="once">
                  {bn ? 'প্রতি ক্যাম্পেইনে ১ বার' : 'Once per campaign'}
                </option>
                <option value="always">
                  {bn ? 'সবসময় দেখাও (বন্ধ করা যাবে না)' : 'Always visible (persistent)'}
                </option>
              </select>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-400">
                    {bn ? 'ক্যাম্পেইন ID' : 'Campaign ID'}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono truncate">
                    {draft.banner.campaignId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={bumpCampaignId}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title={bn ? 'নতুন করে সবার কাছে দেখান' : 'Bump ID to re-show banner'}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{bn ? 'আবার দেখাও' : 'Re-show'}</span>
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PartyPopper className="w-4 h-4 text-amber-400" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {bn ? 'উৎসব কনফেটি' : 'Celebration Confetti'}
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {bn ? 'পপ-আপ খোলার সময় চলবে' : 'Fires when popup opens'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateBanner('showConfetti', !draft.banner.showConfetti)}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    draft.banner.showConfetti ? 'bg-emerald-600' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      draft.banner.showConfetti ? 'left-5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              <button
                type="button"
                onClick={() => triggerEventConfetti(draft.banner.accentColor)}
                className="w-full py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition"
              >
                {bn ? 'কনফেটি টেস্ট করুন' : 'Test Confetti'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: BUTTONS DRAG & DROP + EMOJI BADGES */}
      {section === 'buttons' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Left: Drag-and-Drop Reorder List */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {bn ? 'বাটন অর্ডার (টেনে সাজান)' : 'Button Order (Drag & Drop)'}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {bn
                    ? 'মাউস দিয়ে টেনে অথবা মোবাইলে ↑/↓ বাটন দিয়ে সবার জন্য পজিশন ঠিক করুন।'
                    : 'Drag rows or use ↑/↓ arrows on mobile to reorder globally for all users.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
                  }))
                }
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium cursor-pointer shrink-0"
              >
                {bn ? 'ডিফল্ট ক্রম' : 'Default'}
              </button>
            </div>

            <div className="space-y-2">
              {orderedButtons.map((id, idx) => {
                const meta = NAV_BUTTON_META[id];
                const Icon = meta.icon;
                const deco = draft.navDecorations[id];
                const isSelected = selectedButtonId === id;
                const isOver = dragOverId === id && draggedId !== id;
                return (
                  <div
                    key={id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedId(id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverId !== id) setDragOverId(id);
                    }}
                    onDragLeave={() => {
                      if (dragOverId === id) setDragOverId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const source = (e.dataTransfer.getData('text/plain') || draggedId) as NavButtonId;
                      if (source) reorderButtons(source, id);
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onClick={() => setSelectedButtonId(id)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer select-none ${
                      isOver
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : isSelected
                        ? 'border-emerald-500/60 bg-slate-800/80'
                        : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                    } ${draggedId === id ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GripVertical className="w-4 h-4 text-slate-500 shrink-0 cursor-grab active:cursor-grabbing" />
                      <span className="text-[11px] font-mono text-slate-500 w-4">{idx + 1}.</span>
                      <div className="relative w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-slate-200" />
                        {deco?.emoji && (
                          <span className="absolute -top-1.5 -right-1.5 text-xs leading-none">
                            {deco.emoji}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                          <span>{bn ? meta.labelBn : meta.labelEn}</span>
                          {deco?.badgeText && (
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none"
                              style={{
                                backgroundColor: sanitizeHexColor(deco.badgeBgColor, '#10b981'),
                                color: getReadableTextColorForHex(deco.badgeBgColor || '#10b981'),
                              }}
                            >
                              {deco.badgeText}
                            </span>
                          )}
                          {deco?.pulse && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {id === 'admin'
                            ? bn
                              ? 'শুধু অ্যাডমিনের জন্য দৃশ্যমান'
                              : 'Visible only to Super Admin'
                            : deco?.tooltipBn || deco?.tooltipEn
                            ? bn
                              ? deco.tooltipBn || deco.tooltipEn
                              : deco.tooltipEn || deco.tooltipBn
                            : bn
                            ? 'সাজাতে ক্লিক করুন'
                            : 'Click to customize badge'}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveButton(id, -1)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedButtons.length - 1}
                        onClick={() => moveButton(id, 1)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Settings (pinned bottom, still decoratable) */}
              {(() => {
                const meta = NAV_BUTTON_META.settings;
                const Icon = meta.icon;
                const deco = draft.navDecorations.settings;
                const isSelected = selectedButtonId === 'settings';
                return (
                  <div
                    onClick={() => setSelectedButtonId('settings')}
                    className={`p-2.5 rounded-xl border border-dashed flex items-center justify-between gap-2 transition cursor-pointer mt-3 ${
                      isSelected
                        ? 'border-emerald-500/60 bg-slate-800/80'
                        : 'border-slate-700 bg-slate-950/30 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-slate-200" />
                        {deco?.emoji && (
                          <span className="absolute -top-1.5 -right-1.5 text-xs leading-none">
                            {deco.emoji}
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <span>{bn ? meta.labelBn : meta.labelEn}</span>
                          {deco?.badgeText && (
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none"
                              style={{
                                backgroundColor: sanitizeHexColor(deco.badgeBgColor, '#10b981'),
                                color: getReadableTextColorForHex(deco.badgeBgColor || '#10b981'),
                              }}
                            >
                              {deco.badgeText}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {bn
                            ? 'নিচে স্থায়ী থাকে · শুধু ইমোজি/ব্যাজ পরিবর্তনযোগ্য'
                            : 'Pinned at bottom · badge/emoji customizable'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  {bn ? 'ইভেন্টের সময়ের সাথে ব্যাজ যুক্ত করুন' : 'Tie Badges to Banner Schedule'}
                </div>
                <div className="text-[10.5px] text-slate-400">
                  {bn
                    ? 'চালু করলে ব্যানার চালু ও নির্ধারিত সময়ের ভেতর থাকলেই ইমোজি/ব্যাজ দেখাবে।'
                    : 'Only display emoji/badges when the event banner is active & within schedule.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    tieDecorationsToBannerSchedule: !prev.tieDecorationsToBannerSchedule,
                  }))
                }
                className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  draft.tieDecorationsToBannerSchedule ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    draft.tieDecorationsToBannerSchedule ? 'left-5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Right: Selected Button Decorator */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="relative w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center">
                  <selectedMeta.icon className="w-5 h-5 text-white" />
                  {selectedDecoration.emoji && (
                    <span className="absolute -top-1.5 -right-1.5 text-sm leading-none">
                      {selectedDecoration.emoji}
                    </span>
                  )}
                  {!selectedDecoration.emoji && selectedDecoration.badgeText && (
                    <span
                      className="absolute -top-1.5 -right-2 px-1 py-0.5 rounded text-[8px] font-bold leading-none"
                      style={{
                        backgroundColor: sanitizeHexColor(
                          selectedDecoration.badgeBgColor,
                          '#10b981'
                        ),
                        color: getReadableTextColorForHex(
                          selectedDecoration.badgeBgColor || '#10b981'
                        ),
                      }}
                    >
                      {selectedDecoration.badgeText}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {bn ? selectedMeta.labelBn : selectedMeta.labelEn}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {bn ? 'ইমোজি, ছোট ব্যাজ ও টুলটিপ সেট করুন' : 'Customize emoji, mini-badge & tooltip'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => clearDecoration(selectedButtonId)}
                className="px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 text-[11px] font-medium cursor-pointer"
              >
                {bn ? 'রিসেট' : 'Clear'}
              </button>
            </div>

            {/* Quick switcher pills */}
            <div className="flex flex-wrap gap-1.5">
              {ALL_DECORATABLE_NAV_BUTTONS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedButtonId(id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition ${
                    selectedButtonId === id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {bn ? NAV_BUTTON_META[id].labelBn : NAV_BUTTON_META[id].labelEn}
                </button>
              ))}
            </div>

            {/* Emoji Picker */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-slate-400">
                {bn ? 'ইমোজি (যেমন: 🎈, 🌙)' : 'Emoji Overlay (e.g. 🎈, 🌙)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={selectedDecoration.emoji || ''}
                  onChange={(e) => updateDecoration(selectedButtonId, { emoji: e.target.value })}
                  placeholder="🎈"
                  className="w-24 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-sm text-white text-center focus:outline-none focus:border-emerald-500"
                />
                <div className="flex flex-wrap gap-1 flex-1">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => updateDecoration(selectedButtonId, { emoji: em })}
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center justify-center cursor-pointer transition"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Mini Badge Text & Color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-400">
                  {bn ? 'ছোট ব্যাজ লেখা (ঐচ্ছিক)' : 'Mini Badge Text (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={selectedDecoration.badgeText || ''}
                  onChange={(e) =>
                    updateDecoration(selectedButtonId, { badgeText: e.target.value.toUpperCase() })
                  }
                  placeholder="EID / NEW"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-400">
                  {bn ? 'ব্যাজ রঙ' : 'Badge Color'}
                </label>
                <div className="flex items-center gap-1.5 h-[34px]">
                  {ACCENT_PRESETS.slice(0, 5).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateDecoration(selectedButtonId, { badgeBgColor: hex })}
                      className={`w-6 h-6 rounded-md cursor-pointer ${
                        (selectedDecoration.badgeBgColor || '#10b981').toLowerCase() ===
                        hex.toLowerCase()
                          ? 'ring-2 ring-white'
                          : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={sanitizeHexColor(selectedDecoration.badgeBgColor, '#10b981')}
                    onChange={(e) =>
                      updateDecoration(selectedButtonId, { badgeBgColor: e.target.value })
                    }
                    className="w-7 h-6 rounded bg-transparent border border-slate-700 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Pulse Toggle */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <div>
                <div className="text-xs font-semibold text-white">
                  {bn ? 'হালকা পালস অ্যানিমেশন' : 'Subtle Pulse Animation'}
                </div>
                <div className="text-[10.5px] text-slate-400">
                  {bn
                    ? 'ইভেন্ট চলাকালে দৃষ্টি আকর্ষণের জন্য'
                    : 'Gentle glow/pulse on the decoration'}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateDecoration(selectedButtonId, { pulse: !selectedDecoration.pulse })
                }
                className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  selectedDecoration.pulse ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    selectedDecoration.pulse ? 'left-5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Tooltips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-400">
                  {bn ? 'টুলটিপ (বাংলা)' : 'Tooltip (Bangla)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={selectedDecoration.tooltipBn || ''}
                  onChange={(e) =>
                    updateDecoration(selectedButtonId, { tooltipBn: e.target.value })
                  }
                  placeholder="ঈদের শুভেচ্ছা পাঠান!"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-400">
                  {bn ? 'টুলটিপ (English)' : 'Tooltip (English)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={selectedDecoration.tooltipEn || ''}
                  onChange={(e) =>
                    updateDecoration(selectedButtonId, { tooltipEn: e.target.value })
                  }
                  placeholder="Send Eid Wishes!"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: LIVE PREVIEW */}
      {section === 'preview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Banner Preview */}
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">
                {bn ? 'ইভেন্ট ব্যানার প্রিভিউ' : 'Event Banner Preview'}
              </h3>
              <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                    previewViewport === 'desktop'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{bn ? 'ডেস্কটপ' : 'Desktop'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                    previewViewport === 'mobile'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{bn ? 'মোবাইল / APK' : 'Mobile / APK'}</span>
                </button>
              </div>
            </div>
            <div className="rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden min-h-[160px] flex items-center justify-center p-4">
              {!draft.banner.titleEn &&
              !draft.banner.titleBn &&
              !draft.banner.messageEn &&
              !draft.banner.messageBn &&
              !draft.banner.mediaUrl ? (
                <p className="text-xs text-slate-500">
                  {bn
                    ? 'প্রিভিউ দেখতে ব্যানার সেকশনে শিরোনাম, বার্তা বা মিডিয়া যোগ করুন।'
                    : 'Add a title, message, or media in the Banner tab to preview.'}
                </p>
              ) : draft.banner.placement === 'sidebar_top' ? (
                <div className="w-full max-w-[300px]">
                  <EventBanner
                    placement="sidebar_top"
                    previewBanner={draft.banner}
                    previewViewport={previewViewport}
                    isPreview
                  />
                </div>
              ) : draft.banner.placement === 'popup_modal' ? (
                <EventBanner
                  placement="popup_modal"
                  previewBanner={draft.banner}
                  previewViewport={previewViewport}
                  isPreview
                />
              ) : (
                <div
                  className={
                    previewViewport === 'mobile'
                      ? 'w-full max-w-[360px] rounded-xl overflow-hidden border border-slate-800'
                      : 'w-full'
                  }
                >
                  <EventBanner
                    placement="top_strip"
                    previewBanner={draft.banner}
                    previewViewport={previewViewport}
                    isPreview
                  />
                </div>
              )}
            </div>
          </div>

          {/* Nav Rail & Mobile Bottom Bar Preview */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              {bn ? 'নেভিগেশন বার প্রিভিউ' : 'Navigation Bar Preview'}
            </h3>

            <div className="flex gap-4 items-start">
              {/* Desktop rail mini mock */}
              <div className="w-[68px] py-3 px-1.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center gap-1.5 shrink-0">
                {orderedButtons.map((id) => {
                  const meta = NAV_BUTTON_META[id];
                  const Icon = meta.icon;
                  const deco = draft.navDecorations[id];
                  return (
                    <div
                      key={id}
                      className={`relative w-full py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-slate-300 ${
                        id === 'chats' ? 'bg-emerald-500/12 text-emerald-400' : ''
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[9px] font-semibold">
                        {bn ? meta.labelBn : meta.labelEn}
                      </span>
                      {deco?.emoji && (
                        <span
                          className={`absolute top-0.5 right-1 text-[11px] leading-none ${
                            deco.pulse ? 'animate-pulse' : ''
                          }`}
                        >
                          {deco.emoji}
                        </span>
                      )}
                      {!deco?.emoji && deco?.badgeText && (
                        <span
                          className={`absolute top-0 right-0.5 px-1 rounded text-[7px] font-extrabold leading-tight ${
                            deco.pulse ? 'animate-pulse' : ''
                          }`}
                          style={{
                            backgroundColor: sanitizeHexColor(deco.badgeBgColor, '#10b981'),
                            color: getReadableTextColorForHex(deco.badgeBgColor || '#10b981'),
                          }}
                        >
                          {deco.badgeText}
                        </span>
                      )}
                    </div>
                  );
                })}
                <div className="w-6 h-px bg-slate-800 my-1" />
                <div className="relative w-full py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-slate-400">
                  <Settings className="w-4 h-4" />
                  <span className="text-[9px] font-semibold">
                    {bn ? 'সেটিংস' : 'Settings'}
                  </span>
                  {draft.navDecorations.settings?.emoji && (
                    <span className="absolute top-0.5 right-1 text-[11px] leading-none">
                      {draft.navDecorations.settings.emoji}
                    </span>
                  )}
                </div>
              </div>

              {/* Mobile bottom bar mini mock */}
              <div className="flex-1 space-y-2">
                <div className="text-[11px] font-medium text-slate-400">
                  {bn ? 'মোবাইল বটম বার' : 'Mobile Bottom Bar'}
                </div>
                <div className="h-14 rounded-2xl bg-slate-950 border border-slate-800 grid grid-cols-4 items-center px-1">
                  {orderedButtons
                    .filter((id) => id === 'chats' || id === 'mail' || id === 'friends')
                    .map((id) => {
                      const meta = NAV_BUTTON_META[id];
                      const Icon = meta.icon;
                      const deco = draft.navDecorations[id];
                      return (
                        <div
                          key={id}
                          className="relative flex flex-col items-center justify-center gap-0.5 text-slate-300"
                        >
                          <Icon className="w-4 h-4" />
                          <span className="text-[8.5px] font-semibold">
                            {bn ? meta.labelBn : meta.labelEn}
                          </span>
                          {deco?.emoji && (
                            <span className="absolute -top-1 right-1 text-[10px] leading-none">
                              {deco.emoji}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  <div className="relative flex flex-col items-center justify-center gap-0.5 text-slate-400">
                    <Settings className="w-4 h-4" />
                    <span className="text-[8.5px] font-semibold">
                      {bn ? 'সেটিংস' : 'Settings'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <EventVideoTvModal
        open={testTvOpen}
        onClose={() => setTestTvOpen(false)}
        rawVideoUrl={
          previewViewport === 'mobile' && draft.banner.mobileMediaUrl?.trim()
            ? draft.banner.mobileMediaUrl
            : draft.banner.mediaUrl
        }
        title={bn ? draft.banner.titleBn || draft.banner.titleEn : draft.banner.titleEn || draft.banner.titleBn}
        message={
          bn ? draft.banner.messageBn || draft.banner.messageEn : draft.banner.messageEn || draft.banner.messageBn
        }
        accentColor={draft.banner.accentColor}
        ctaLabel={
          bn ? draft.banner.ctaLabelBn || draft.banner.ctaLabelEn : draft.banner.ctaLabelEn || draft.banner.ctaLabelBn
        }
        ctaUrl={draft.banner.ctaUrl}
        language={language}
      />
    </div>
  );
}
