import { useEffect, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Loader2,
  Mail,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import {
  buildWallpaperReactStyle,
  deleteCustomChatTheme,
  deleteCustomMailTemplate,
  hexToRgba,
  saveAboutConfig,
  saveCustomChatTheme,
  saveCustomMailTemplate,
} from '../../services/platformConfigService';
import { compressWallpaperForTheme } from '../../utils/imageCompressor';
import { downloadJsonObject } from '../../utils/mediaDownload';
import { probeWallpaperImage } from '../../utils/mediaUrl';
import type {
  AboutConfig,
  CustomChatTheme,
  CustomMailTemplate,
  MailTemplateKind,
  ThemeBaseMode,
  WallpaperFitMode,
  WallpaperPositionMode,
} from '../../types/chat';

interface AdminDesignAboutTabProps {
  language: string;
  aboutConfig: AboutConfig;
  customThemes: CustomChatTheme[];
  mailTemplates: CustomMailTemplate[];
}

interface PalettePreset {
  id: string;
  baseMode: ThemeBaseMode;
  labelEn: string;
  labelBn: string;
  canvasBg: string;
  panelBg: string;
  cardBg: string;
  borderColor: string;
  accentColor: string;
  outgoingBubbleBg: string;
  outgoingTextColor: string;
  incomingBubbleBg: string;
  incomingTextColor: string;
  textPrimary: string;
  textMuted: string;
}

const THEME_PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'daylight-blossom',
    baseMode: 'light',
    labelEn: 'Daylight Blossom (Light)',
    labelBn: 'স্নিগ্ধ পুষ্প (লাইট)',
    canvasBg: '#fdf6f8',
    panelBg: '#ffffff',
    cardBg: '#fff8fa',
    borderColor: '#f3dce4',
    accentColor: '#e11d48',
    outgoingBubbleBg: '#e11d48',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#ffffff',
    incomingTextColor: '#1e293b',
    textPrimary: '#0f172a',
    textMuted: '#64748b',
  },
  {
    id: 'botanical-mint',
    baseMode: 'light',
    labelEn: 'Botanical Mint (Light)',
    labelBn: 'সবুজ পাতা (লাইট)',
    canvasBg: '#eef6f2',
    panelBg: '#ffffff',
    cardBg: '#f6fbf8',
    borderColor: '#d1e7dd',
    accentColor: '#059669',
    outgoingBubbleBg: '#059669',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#ffffff',
    incomingTextColor: '#0f172a',
    textPrimary: '#0f172a',
    textMuted: '#475569',
  },
  {
    id: 'cream-ivory',
    baseMode: 'light',
    labelEn: 'Cream Ivory (Light)',
    labelBn: 'ক্রিম আইভরি (লাইট)',
    canvasBg: '#f7f4ed',
    panelBg: '#fffdf9',
    cardBg: '#faf7f0',
    borderColor: '#e5dfd3',
    accentColor: '#0d9488',
    outgoingBubbleBg: '#0f766e',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#ffffff',
    incomingTextColor: '#1e293b',
    textPrimary: '#1c1917',
    textMuted: '#57534e',
  },
  {
    id: 'botanical-emerald',
    baseMode: 'dark',
    labelEn: 'Botanical Forest (Dark)',
    labelBn: 'রাতের বোটানিক্যাল (ডার্ক)',
    canvasBg: '#071412',
    panelBg: '#0a1c19',
    cardBg: '#102723',
    borderColor: '#1f423b',
    accentColor: '#34d399',
    outgoingBubbleBg: '#059669',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#14312b',
    incomingTextColor: '#ecfdf5',
    textPrimary: '#f8fafc',
    textMuted: '#94a3b8',
  },
  {
    id: 'floral-rose',
    baseMode: 'dark',
    labelEn: 'Midnight Blossom (Dark)',
    labelBn: 'রাতের পুষ্প (ডার্ক)',
    canvasBg: '#160d14',
    panelBg: '#1f121b',
    cardBg: '#2a1824',
    borderColor: '#4a293d',
    accentColor: '#fb7185',
    outgoingBubbleBg: '#be185d',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#321c2a',
    incomingTextColor: '#fff1f2',
    textPrimary: '#fdf2f8',
    textMuted: '#cbd5e1',
  },
  {
    id: 'ocean-slate',
    baseMode: 'dark',
    labelEn: 'Ocean Breeze (Dark)',
    labelBn: 'নীল সমুদ্র (ডার্ক)',
    canvasBg: '#08131f',
    panelBg: '#0d1b2b',
    cardBg: '#13263b',
    borderColor: '#223e5c',
    accentColor: '#38bdf8',
    outgoingBubbleBg: '#0284c7',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#183049',
    incomingTextColor: '#f0f9ff',
    textPrimary: '#f8fafc',
    textMuted: '#94a3b8',
  },
  {
    id: 'amber-dusk',
    baseMode: 'dark',
    labelEn: 'Golden Leaf (Dark)',
    labelBn: 'সোনালি পাতা (ডার্ক)',
    canvasBg: '#14110b',
    panelBg: '#1c170f',
    cardBg: '#261f14',
    borderColor: '#443723',
    accentColor: '#fbbf24',
    outgoingBubbleBg: '#b45309',
    outgoingTextColor: '#ffffff',
    incomingBubbleBg: '#2d2518',
    incomingTextColor: '#fefce8',
    textPrimary: '#fffbeb',
    textMuted: '#cbd5e1',
  },
];

export function AdminDesignAboutTab({
  language,
  aboutConfig,
  customThemes,
  mailTemplates,
}: AdminDesignAboutTabProps) {
  const bn = language === 'bn';
  const { user, setTheme } = useAuth();
  const [subTab, setSubTab] = useState<'about' | 'themes' | 'mail_templates'>('themes');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // About Editor State
  const [aboutDraft, setAboutDraft] = useState<AboutConfig>(aboutConfig);
  const [highlightsEnText, setHighlightsEnText] = useState(aboutConfig.highlightsEn.join('\n'));
  const [highlightsBnText, setHighlightsBnText] = useState(aboutConfig.highlightsBn.join('\n'));

  useEffect(() => {
    setAboutDraft(aboutConfig);
    setHighlightsEnText(aboutConfig.highlightsEn.join('\n'));
    setHighlightsBnText(aboutConfig.highlightsBn.join('\n'));
  }, [aboutConfig]);

  // Custom Chat Theme Studio State
  const [studioSection, setStudioSection] = useState<'basic' | 'wallpaper' | 'colors'>('basic');
  const [openInfoKey, setOpenInfoKey] = useState<string | null>(null);
  const [mobilePreviewExpanded, setMobilePreviewExpanded] = useState(false);
  const [highlightTarget, setHighlightTarget] = useState<
    | null
    | 'name_title'
    | 'header_panel'
    | 'canvas_wallpaper'
    | 'card_surface'
    | 'accent_brand'
    | 'outgoing_bubble'
    | 'incoming_bubble'
    | 'text_primary'
    | 'text_muted'
  >(null);

  const [editingThemeId, setEditingThemeId] = useState<string | null>(null);
  const [themeName, setThemeName] = useState('');
  const [themeDesc, setThemeDesc] = useState('');
  const [baseMode, setBaseMode] = useState<ThemeBaseMode>('dark');
  const [canvasBg, setCanvasBg] = useState('#09101d');
  const [panelBg, setPanelBg] = useState('#0f172a');
  const [panelOpacity, setPanelOpacity] = useState(96);
  const [cardBg, setCardBg] = useState('#172133');
  const [borderColor, setBorderColor] = useState('#273549');
  const [accentColor, setAccentColor] = useState('#10b981');
  const [outgoingBubbleBg, setOutgoingBubbleBg] = useState('#059669');
  const [outgoingTextColor, setOutgoingTextColor] = useState('#ffffff');
  const [incomingBubbleBg, setIncomingBubbleBg] = useState('#1e293b');
  const [incomingTextColor, setIncomingTextColor] = useState('#f8fafc');
  const [textPrimary, setTextPrimary] = useState('#f8fafc');
  const [textMuted, setTextMuted] = useState('#94a3b8');
  const [canvasWallpaperUrl, setCanvasWallpaperUrl] = useState('');
  const [wallpaperOverlayColor, setWallpaperOverlayColor] = useState('#060a14');
  const [wallpaperOpacity, setWallpaperOpacity] = useState(0);
  const [wallpaperBlur, setWallpaperBlur] = useState(0);
  const [wallpaperFit, setWallpaperFit] = useState<WallpaperFitMode>('cover');
  const [wallpaperPosition, setWallpaperPosition] = useState<WallpaperPositionMode>('center');
  const [wallpaperTileSize, setWallpaperTileSize] = useState(240);
  const [wallpaperProbeState, setWallpaperProbeState] = useState<{
    status: 'idle' | 'checking' | 'ok' | 'err';
    message?: string;
  }>({ status: 'idle' });

  const themeFileRef = useRef<HTMLInputElement>(null);
  const wallpaperUploadRef = useRef<HTMLInputElement>(null);
  const themeBuilderTopRef = useRef<HTMLDivElement>(null);

  const toggleInfo = (key: string) => {
    setOpenInfoKey((prev) => (prev === key ? null : key));
  };

  const renderInfoBtn = (key: string, labelBn: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleInfo(key);
      }}
      aria-label={labelBn}
      title={bn ? 'বিস্তারিত জানুন' : 'What does this do?'}
      className={`inline-flex items-center justify-center w-5 h-5 rounded-full transition cursor-pointer shrink-0 ${
        openInfoKey === key
          ? 'bg-emerald-500/20 text-emerald-300'
          : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800'
      }`}
    >
      <HelpCircle className="w-3.5 h-3.5" />
    </button>
  );

  const renderInfoBox = (key: string, descBn: string, descEn: string) =>
    openInfoKey === key ? (
      <div className="mt-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-[11px] text-slate-200 leading-relaxed flex items-start justify-between gap-2">
        <span>{bn ? descBn : descEn}</span>
        <button
          type="button"
          onClick={() => setOpenInfoKey(null)}
          className="text-slate-400 hover:text-white cursor-pointer shrink-0 mt-0.5"
          aria-label="Close help"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    ) : null;

  const HIGHLIGHT_LABELS: Record<
    NonNullable<typeof highlightTarget>,
    { bn: string; en: string }
  > = {
    name_title: { bn: 'থিমের শিরোনাম', en: 'Theme Title' },
    header_panel: { bn: 'হেডার ও নিচের বার (Panel)', en: 'Header & Composer Panel' },
    canvas_wallpaper: { bn: 'চ্যাট ক্যানভাস ও ওয়ালপেপার', en: 'Chat Canvas & Wallpaper' },
    card_surface: { bn: 'কার্ড ও ইনপুট বক্স', en: 'Cards & Input Box' },
    accent_brand: { bn: 'অনলাইন ও অ্যাকসেন্ট রঙ', en: 'Online & Accent Color' },
    outgoing_bubble: { bn: 'আমার পাঠানো বাবল', en: 'My Message Bubble' },
    incoming_bubble: { bn: 'অন্যের পাঠানো বাবল', en: 'Incoming Message Bubble' },
    text_primary: { bn: 'মূল লেখা', en: 'Primary Text' },
    text_muted: { bn: 'সময় ও হালকা লেখা', en: 'Muted Text & Time' },
  };

  // Custom Mail Template Studio State
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplKind, setTplKind] = useState<MailTemplateKind>('compose_template');
  const [tplHeaderBg, setTplHeaderBg] = useState('#065f46');
  const [tplHeaderText, setTplHeaderText] = useState('#ffffff');
  const [tplCanvasBg, setTplCanvasBg] = useState('#0b1120');
  const [tplCardBg, setTplCardBg] = useState('#0f172a');
  const [tplAccent, setTplAccent] = useState('#10b981');
  const [tplBadgeText, setTplBadgeText] = useState('OFFICIAL');
  const [tplHeaderTitle, setTplHeaderTitle] = useState('Anomah Chat Official Notice');
  const [tplDefaultSubject, setTplDefaultSubject] = useState('');
  const [tplBodyTemplate, setTplBodyTemplate] = useState('');
  const [tplFooterNote, setTplFooterNote] = useState('Sent securely via Anomah Mail (@anomah.me)');
  const [tplBannerUrl, setTplBannerUrl] = useState('');
  const [bannerProbeState, setBannerProbeState] = useState<{
    status: 'idle' | 'checking' | 'ok' | 'err';
    message?: string;
  }>({ status: 'idle' });

  const mailTplFileRef = useRef<HTMLInputElement>(null);
  const bannerUploadRef = useRef<HTMLInputElement>(null);
  const mailBuilderTopRef = useRef<HTMLDivElement>(null);

  const resetThemeForm = () => {
    setEditingThemeId(null);
    setThemeName('');
    setThemeDesc('');
    setBaseMode('dark');
    setCanvasBg('#09101d');
    setPanelBg('#0f172a');
    setPanelOpacity(96);
    setCardBg('#172133');
    setBorderColor('#273549');
    setAccentColor('#10b981');
    setOutgoingBubbleBg('#059669');
    setOutgoingTextColor('#ffffff');
    setIncomingBubbleBg('#1e293b');
    setIncomingTextColor('#f8fafc');
    setTextPrimary('#f8fafc');
    setTextMuted('#94a3b8');
    setCanvasWallpaperUrl('');
    setWallpaperOverlayColor('#060a14');
    setWallpaperOpacity(0);
    setWallpaperBlur(0);
    setWallpaperFit('cover');
    setWallpaperPosition('center');
    setWallpaperTileSize(240);
    setWallpaperProbeState({ status: 'idle' });
  };

  const resetMailTemplateForm = () => {
    setEditingTplId(null);
    setTplName('');
    setTplKind('compose_template');
    setTplHeaderBg('#065f46');
    setTplHeaderText('#ffffff');
    setTplCanvasBg('#0b1120');
    setTplCardBg('#0f172a');
    setTplAccent('#10b981');
    setTplBadgeText('OFFICIAL');
    setTplHeaderTitle('Anomah Chat Official Notice');
    setTplDefaultSubject('');
    setTplBodyTemplate('');
    setTplFooterNote('Sent securely via Anomah Mail (@anomah.me)');
    setTplBannerUrl('');
    setBannerProbeState({ status: 'idle' });
  };

  const verifyWallpaperInput = async (rawValue: string): Promise<string> => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setWallpaperProbeState({ status: 'idle' });
      return '';
    }
    setWallpaperProbeState({
      status: 'checking',
      message: bn ? 'ইমেজ লিংক যাচাই করা হচ্ছে...' : 'Verifying image link...',
    });
    const res = await probeWallpaperImage(trimmed);
    if (res.ok && res.resolvedUrl) {
      setCanvasWallpaperUrl(res.resolvedUrl);
      setWallpaperProbeState({
        status: 'ok',
        message: res.wasConverted
          ? bn
            ? 'Google Drive লিংক সরাসরি ইমেজে রূপান্তর ও লোড যাচাই সফল হয়েছে!'
            : 'Google Drive link auto-converted to direct image & verified!'
          : bn
          ? 'ওয়ালপেপার ইমেজ সফলভাবে লোড হয়েছে।'
          : 'Wallpaper image loaded and verified.',
      });
      return res.resolvedUrl;
    }

    if (res.error === 'not_https') {
      setWallpaperProbeState({
        status: 'err',
        message: bn
          ? 'শুধুমাত্র https:// লিংক অনুমোদিত (http:// নয়)।'
          : 'Only secure https:// URLs are allowed.',
      });
    } else if (res.error === 'invalid_url') {
      setWallpaperProbeState({
        status: 'err',
        message: bn ? 'সঠিক https:// ইমেজ লিংক দিন।' : 'Please enter a valid https:// image URL.',
      });
    } else if (res.isGoogleDrive) {
      setWallpaperProbeState({
        status: 'err',
        message: bn
          ? 'Google Drive ছবিটি লোড করা যায়নি! Drive-এ ফাইলটি "Anyone with the link (Viewer)" করে দিন, অথবা নিচের বাটন থেকে সরাসরি ছবি আপলোড করুন।'
          : 'Google Drive file could not load. Set Drive sharing to "Anyone with the link" or upload the image directly below.',
      });
    } else {
      setWallpaperProbeState({
        status: 'err',
        message: bn
          ? 'এই লিংক থেকে ছবি লোড করা যায়নি (সরাসরি ইমেজ ফাইল নাও হতে পারে)। সরাসরি ছবি আপলোড করে দেখতে পারেন।'
          : 'Image could not load from this URL. Ensure it is a direct image link or upload the file directly.',
      });
    }
    return '';
  };

  const verifyBannerInput = async (rawValue: string): Promise<string> => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setBannerProbeState({ status: 'idle' });
      return '';
    }
    setBannerProbeState({
      status: 'checking',
      message: bn ? 'ব্যানার ইমেজ যাচাই হচ্ছে...' : 'Verifying banner link...',
    });
    const res = await probeWallpaperImage(trimmed);
    if (res.ok && res.resolvedUrl) {
      setTplBannerUrl(res.resolvedUrl);
      setBannerProbeState({
        status: 'ok',
        message: res.wasConverted
          ? bn
            ? 'Google Drive ব্যানার লিংক রূপান্তর ও যাচাই সফল!'
            : 'Google Drive banner auto-converted & verified!'
          : bn
          ? 'ব্যানার ইমেজ যাচাই সফল হয়েছে।'
          : 'Banner image verified.',
      });
      return res.resolvedUrl;
    }
    setBannerProbeState({
      status: 'err',
      message: res.isGoogleDrive
        ? bn
          ? 'Drive ফাইলটি "Anyone with the link" করুন অথবা সরাসরি ছবি আপলোড করুন।'
          : 'Set Drive file to "Anyone with the link" or upload the image directly.'
        : bn
        ? 'লিংক থেকে ছবি লোড হয়নি। সরাসরি ছবি আপলোড করুন বা বৈধ https:// লিংক দিন।'
        : 'Could not load image from this URL.',
    });
    return '';
  };

  const handleUploadWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWallpaperProbeState({
      status: 'checking',
      message: bn ? 'ছবি অপ্টিমাইজ করা হচ্ছে...' : 'Optimizing wallpaper image...',
    });
    try {
      const dataUrl = await compressWallpaperForTheme(file);
      setCanvasWallpaperUrl(dataUrl);
      setWallpaperProbeState({
        status: 'ok',
        message: bn
          ? 'ছবি সফলভাবে আপলোড ও অপ্টিমাইজ হয়েছে! প্রিভিউ দেখে পাবলিশ করুন।'
          : 'Wallpaper uploaded & optimized! Check the live preview and publish.',
      });
    } catch (err) {
      setWallpaperProbeState({
        status: 'err',
        message: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  };

  const handleUploadBannerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBannerProbeState({
      status: 'checking',
      message: bn ? 'ব্যানার অপ্টিমাইজ করা হচ্ছে...' : 'Optimizing banner...',
    });
    try {
      const dataUrl = await compressWallpaperForTheme(file);
      setTplBannerUrl(dataUrl);
      setBannerProbeState({
        status: 'ok',
        message: bn ? 'ব্যানার ছবি আপলোড ও অপ্টিমাইজ সফল!' : 'Banner uploaded & optimized!',
      });
    } catch (err) {
      setBannerProbeState({
        status: 'err',
        message: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  };

  const handleSaveAbout = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await saveAboutConfig({
        ...aboutDraft,
        highlightsEn: highlightsEnText.split('\n').map((s) => s.trim()).filter(Boolean),
        highlightsBn: highlightsBnText.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      setNotice({
        type: 'ok',
        text: bn ? 'About পেজের তথ্য আপডেট হয়েছে!' : 'About page content saved live!',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTheme = async () => {
    if (!themeName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      let finalWallpaper = canvasWallpaperUrl.trim();
      if (finalWallpaper) {
        const verified = await verifyWallpaperInput(finalWallpaper);
        if (!verified) {
          setBusy(false);
          setNotice({
            type: 'err',
            text: bn
              ? 'ওয়ালপেপার লিংকটি লোড হয়নি। অনুগ্রহ করে Drive পারমিশন চেক করুন অথবা ছবিটি সরাসরি আপলোড করুন।'
              : 'Wallpaper URL could not load. Verify Drive sharing or upload the image directly.',
          });
          return;
        }
        finalWallpaper = verified;
      }

      const existing = editingThemeId
        ? customThemes.find((t) => t.id === editingThemeId)
        : undefined;

      await saveCustomChatTheme({
        id: existing?.id,
        createdAt: existing?.createdAt,
        name: themeName,
        description: themeDesc,
        isActive: existing ? existing.isActive : true,
        baseMode,
        canvasBg,
        canvasWallpaperUrl: finalWallpaper,
        wallpaperOverlayColor,
        wallpaperOpacity,
        wallpaperBlur,
        wallpaperFit,
        wallpaperPosition,
        wallpaperTileSize,
        panelBg,
        panelOpacity,
        cardBg,
        borderColor,
        accentColor,
        outgoingBubbleBg,
        outgoingTextColor,
        incomingBubbleBg,
        incomingTextColor,
        textPrimary,
        textMuted,
      });

      const wasEdit = Boolean(editingThemeId);
      resetThemeForm();
      setNotice({
        type: 'ok',
        text: wasEdit
          ? bn
            ? 'কাস্টম চ্যাট থিম ও ওয়ালপেপার আপডেট হয়েছে!'
            : 'Custom chat theme updated!'
          : bn
          ? 'নতুন কাস্টম চ্যাট থিম প্রকাশিত হয়েছে!'
          : 'Custom chat theme published!',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStartEditTheme = (t: CustomChatTheme) => {
    setNotice(null);
    const mode: ThemeBaseMode = t.baseMode === 'light' ? 'light' : 'dark';
    setEditingThemeId(t.id);
    setThemeName(t.name);
    setThemeDesc(t.description || '');
    setBaseMode(mode);
    setCanvasBg(t.canvasBg);
    setPanelBg(t.panelBg);
    setPanelOpacity(typeof t.panelOpacity === 'number' ? t.panelOpacity : 96);
    setCardBg(t.cardBg);
    setBorderColor(t.borderColor);
    setAccentColor(t.accentColor);
    setOutgoingBubbleBg(t.outgoingBubbleBg);
    setOutgoingTextColor(t.outgoingTextColor);
    setIncomingBubbleBg(t.incomingBubbleBg);
    setIncomingTextColor(t.incomingTextColor);
    setTextPrimary(t.textPrimary);
    setTextMuted(t.textMuted);
    setCanvasWallpaperUrl(t.canvasWallpaperUrl || '');
    setWallpaperOverlayColor(
      t.wallpaperOverlayColor || (mode === 'light' ? '#ffffff' : '#060a14')
    );
    setWallpaperOpacity(typeof t.wallpaperOpacity === 'number' ? t.wallpaperOpacity : 0);
    setWallpaperBlur(typeof t.wallpaperBlur === 'number' ? t.wallpaperBlur : 0);
    setWallpaperFit(t.wallpaperFit || 'cover');
    setWallpaperPosition(t.wallpaperPosition || 'center');
    setWallpaperTileSize(typeof t.wallpaperTileSize === 'number' ? t.wallpaperTileSize : 240);
    setWallpaperProbeState(
      t.canvasWallpaperUrl
        ? {
            status: 'ok',
            message: bn ? 'সংরক্ষিত ওয়ালপেপার লোড করা হয়েছে।' : 'Saved wallpaper loaded.',
          }
        : { status: 'idle' }
    );
    themeBuilderTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleApplyThemeToSelf = async (t: CustomChatTheme) => {
    if (!user?.userId) return;
    try {
      setTheme(t.baseMode === 'light' ? 'minimal-light' : 'deep-slate');
      await updateDoc(doc(db, 'users', user.userId), {
        customThemeId: t.id,
        customWallpaperUrl: '',
      });
      setNotice({
        type: 'ok',
        text: bn
          ? `"${t.name}" থিমটি আপনার অ্যাকাউন্টে অ্যাপ্লাই করা হয়েছে!`
          : `Applied "${t.name}" to your chat view!`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Apply failed.' });
    }
  };

  const handleApplyPresetPalette = (preset: PalettePreset) => {
    setBaseMode(preset.baseMode);
    setCanvasBg(preset.canvasBg);
    setPanelBg(preset.panelBg);
    setCardBg(preset.cardBg);
    setBorderColor(preset.borderColor);
    setAccentColor(preset.accentColor);
    setOutgoingBubbleBg(preset.outgoingBubbleBg);
    setOutgoingTextColor(preset.outgoingTextColor);
    setIncomingBubbleBg(preset.incomingBubbleBg);
    setIncomingTextColor(preset.incomingTextColor);
    setTextPrimary(preset.textPrimary);
    setTextMuted(preset.textMuted);
    setWallpaperOverlayColor(preset.baseMode === 'light' ? '#ffffff' : '#060a14');
  };

  const handleSwitchBaseMode = (nextMode: ThemeBaseMode) => {
    setBaseMode(nextMode);
    setWallpaperOverlayColor(nextMode === 'light' ? '#ffffff' : '#060a14');
    if (nextMode === 'light' && (canvasBg === '#09101d' || canvasBg === '#0b1120')) {
      const lightPreset = THEME_PALETTE_PRESETS.find((p) => p.baseMode === 'light');
      if (lightPreset) handleApplyPresetPalette(lightPreset);
    } else if (
      nextMode === 'dark' &&
      (canvasBg === '#fdf6f8' || canvasBg === '#eef6f2' || canvasBg === '#f7f4ed' || canvasBg === '#f4f6f9')
    ) {
      setCanvasBg('#09101d');
      setPanelBg('#0f172a');
      setCardBg('#172133');
      setBorderColor('#273549');
      setAccentColor('#10b981');
      setOutgoingBubbleBg('#059669');
      setOutgoingTextColor('#ffffff');
      setIncomingBubbleBg('#1e293b');
      setIncomingTextColor('#f8fafc');
      setTextPrimary('#f8fafc');
      setTextMuted('#94a3b8');
    }
  };

  const handleImportThemeJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list.slice(0, 5)) {
        if (item && typeof item === 'object') {
          await saveCustomChatTheme({
            ...item,
            name: String(item.name || file.name.replace(/\.json$/i, '')),
            isActive: true,
          });
        }
      }
      setNotice({
        type: 'ok',
        text: bn ? 'JSON থেকে কাস্টম থিম আপলোড সফল!' : 'Custom theme JSON imported successfully!',
      });
    } catch {
      setNotice({
        type: 'err',
        text: bn ? 'সঠিক JSON থিম ফাইল নির্বাচন করুন।' : 'Invalid theme JSON file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSampleThemeJson = () => {
    const sample = {
      name: 'Daylight Botanical',
      description: 'Bright floral & leaf theme for Anomah Chat',
      baseMode: 'light',
      canvasBg: '#eef6f2',
      canvasWallpaperUrl: 'https://drive.google.com/file/d/YOUR_DRIVE_FILE_ID/view?usp=sharing',
      wallpaperOverlayColor: '#ffffff',
      wallpaperOpacity: 0,
      wallpaperBlur: 0,
      wallpaperFit: 'cover',
      wallpaperPosition: 'center',
      wallpaperTileSize: 240,
      panelBg: '#ffffff',
      panelOpacity: 92,
      cardBg: '#f6fbf8',
      borderColor: '#d1e7dd',
      accentColor: '#059669',
      outgoingBubbleBg: '#059669',
      outgoingTextColor: '#ffffff',
      incomingBubbleBg: '#ffffff',
      incomingTextColor: '#0f172a',
      textPrimary: '#0f172a',
      textMuted: '#475569',
    };
    void downloadJsonObject(sample, 'anomah-chat-theme-template.json').then((res) => {
      if (res.ok) {
        setNotice({
          type: 'ok',
          text: bn
            ? `স্যাম্পল থিম JSON সেভ হয়েছে (${res.fileName})`
            : `Sample theme JSON saved (${res.fileName})`,
        });
      }
    });
  };

  const handleSaveMailTemplate = async () => {
    if (!tplName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      let finalBanner = tplBannerUrl.trim();
      if (finalBanner) {
        const verified = await verifyBannerInput(finalBanner);
        if (!verified) {
          setBusy(false);
          setNotice({
            type: 'err',
            text: bn
              ? 'ব্যানার ছবিটি লোড হয়নি। Drive পারমিশন চেক করুন অথবা ছবি সরাসরি আপলোড করুন।'
              : 'Banner image failed to load. Check URL or upload directly.',
          });
          return;
        }
        finalBanner = verified;
      }

      const existing = editingTplId
        ? mailTemplates.find((m) => m.id === editingTplId)
        : undefined;

      await saveCustomMailTemplate({
        id: existing?.id,
        createdAt: existing?.createdAt,
        name: tplName,
        kind: tplKind,
        isActive: existing ? existing.isActive : true,
        headerBg: tplHeaderBg,
        headerTextColor: tplHeaderText,
        canvasBg: tplCanvasBg,
        cardBg: tplCardBg,
        accentColor: tplAccent,
        bannerImageUrl: finalBanner,
        badgeText: tplBadgeText,
        headerTitle: tplHeaderTitle,
        defaultSubject: tplDefaultSubject,
        bodyTemplate: tplBodyTemplate,
        footerNote: tplFooterNote,
      });

      const wasEdit = Boolean(editingTplId);
      resetMailTemplateForm();
      setNotice({
        type: 'ok',
        text: wasEdit
          ? bn
            ? 'মেইল টেমপ্লেট আপডেট হয়েছে!'
            : 'Mail template updated!'
          : bn
          ? 'মেইল ডিজাইন টেমপ্লেট প্রকাশিত হয়েছে!'
          : 'Mail template published for users!',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStartEditMailTpl = (tpl: CustomMailTemplate) => {
    setNotice(null);
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplKind(tpl.kind);
    setTplHeaderBg(tpl.headerBg);
    setTplHeaderText(tpl.headerTextColor);
    setTplCanvasBg(tpl.canvasBg);
    setTplCardBg(tpl.cardBg);
    setTplAccent(tpl.accentColor);
    setTplBadgeText(tpl.badgeText || '');
    setTplHeaderTitle(tpl.headerTitle || '');
    setTplDefaultSubject(tpl.defaultSubject || '');
    setTplBodyTemplate(tpl.bodyTemplate || '');
    setTplFooterNote(tpl.footerNote || '');
    setTplBannerUrl(tpl.bannerImageUrl || '');
    setBannerProbeState(
      tpl.bannerImageUrl
        ? { status: 'ok', message: bn ? 'সংরক্ষিত ব্যানার লোড হয়েছে।' : 'Saved banner loaded.' }
        : { status: 'idle' }
    );
    mailBuilderTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleImportMailTemplateJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list.slice(0, 5)) {
        if (item && typeof item === 'object') {
          await saveCustomMailTemplate({
            ...item,
            name: String(item.name || file.name.replace(/\.json$/i, '')),
            isActive: true,
          });
        }
      }
      setNotice({
        type: 'ok',
        text: bn ? 'JSON মেইল টেমপ্লেট আপলোড সফল!' : 'Mail template JSON imported!',
      });
    } catch {
      setNotice({
        type: 'err',
        text: bn ? 'সঠিক JSON মেইল টেমপ্লেট ফাইল দিন।' : 'Invalid mail template JSON file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSampleMailJson = () => {
    const sample = {
      name: 'Official Emerald Letterhead',
      kind: 'inbox_theme',
      headerBg: '#065f46',
      headerTextColor: '#ffffff',
      canvasBg: '#0b1120',
      cardBg: '#0f172a',
      accentColor: '#10b981',
      bannerImageUrl: 'https://drive.google.com/file/d/YOUR_DRIVE_FILE_ID/view?usp=sharing',
      badgeText: 'OFFICIAL',
      headerTitle: 'Anomah Mail Dispatch',
      defaultSubject: 'Official Notice: ',
      bodyTemplate: 'Hello,\n\nWrite your message details here.\n\nBest regards,',
      footerNote: 'Verified Anomah Mail (@anomah.me)',
    };
    void downloadJsonObject(sample, 'anomah-mail-template.json').then((res) => {
      if (res.ok) {
        setNotice({
          type: 'ok',
          text: bn
            ? `স্যাম্পল মেইল JSON সেভ হয়েছে (${res.fileName})`
            : `Sample mail template JSON saved (${res.fileName})`,
        });
      }
    });
  };

  const livePreviewWallpaperStyle = canvasWallpaperUrl.trim()
    ? buildWallpaperReactStyle(canvasWallpaperUrl.trim(), wallpaperOpacity, wallpaperFit, {
        overlayColor: wallpaperOverlayColor,
        position: wallpaperPosition,
        tileSize: wallpaperTileSize,
        blurPx: wallpaperBlur,
      })
    : {};

  const liveMailBannerStyle = tplBannerUrl.trim()
    ? buildWallpaperReactStyle(tplBannerUrl.trim(), 42, 'cover')
    : {};

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Studio Header & Segmented Subtabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {bn
                ? 'কাস্টম থিম, ওয়ালপেপার ও About স্টুডিও'
                : 'Custom Themes, Wallpapers & About Studio'}
            </span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {bn
              ? 'Google Drive HTTPS লিংক বা ডিভাইস থেকে ছবি আপলোড করে লাইভ প্রিভিউসহ থিম ও মেইল ডিজাইন তৈরি করুন।'
              : 'Craft themes with Google Drive HTTPS links or direct image uploads and inspect live previews before publishing.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto shrink-0">
          {(
            [
              { id: 'themes' as const, label: bn ? 'চ্যাট থিম ও ওয়ালপেপার' : 'Chat Themes', icon: Palette },
              { id: 'mail_templates' as const, label: bn ? 'মেইল টেমপ্লেট' : 'Mail Templates', icon: Mail },
              { id: 'about' as const, label: bn ? 'About এডিট' : 'About Editor', icon: Info },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setNotice(null);
                  setSubTab(t.id);
                }}
                className={`px-3 py-2 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                  subTab === t.id
                    ? 'bg-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUBTAB 1: CUSTOM CHAT THEMES & WALLPAPER STUDIO                   */}
      {/* ================================================================= */}
      {subTab === 'themes' && (
        <div className="space-y-6" ref={themeBuilderTopRef}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* PINNED LIVE PREVIEW: Sticky Top on Mobile/Tablet, Sticky Right on Desktop */}
            <div className="order-first lg:order-last lg:col-span-5 sticky top-0 z-20 bg-slate-900 pb-2 lg:pb-0">
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Eye className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-xs font-bold text-white truncate">
                      {bn ? 'লাইভ প্রিভিউ' : 'Live Preview'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400 font-mono">
                      {baseMode === 'light' ? (bn ? 'লাইট' : 'Light') : bn ? 'ডার্ক' : 'Dark'}
                      {canvasWallpaperUrl ? ` · ${wallpaperOpacity}%` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobilePreviewExpanded((p) => !p)}
                      className="lg:hidden px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {mobilePreviewExpanded ? (
                        <>
                          <ChevronUp className="w-3 h-3" />
                          <span>{bn ? 'ছোট' : 'Compact'}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3 h-3" />
                          <span>{bn ? 'বড়' : 'Expand'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Live Highlight Status Bar */}
                <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800/80">
                  {highlightTarget ? (
                    <>
                      <span className="text-amber-300 font-semibold truncate">
                        {bn ? 'দেখছেন: ' : 'Editing: '}
                        {bn ? HIGHLIGHT_LABELS[highlightTarget].bn : HIGHLIGHT_LABELS[highlightTarget].en}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHighlightTarget(null)}
                        className="text-[10px] text-slate-400 hover:text-white cursor-pointer shrink-0"
                      >
                        {bn ? 'বন্ধ' : 'Clear'}
                      </button>
                    </>
                  ) : (
                    <span className="text-slate-400 truncate">
                      {bn
                        ? 'যেকোনো সেটিংস বা প্রিভিউর অংশে ক্লিক করলে তা হাইলাইট হবে'
                        : 'Adjust a setting or tap any preview part to highlight it'}
                    </span>
                  )}
                </div>

                {/* Realistic Interactive Chat Mockup Window */}
                <div
                  className={`rounded-2xl border overflow-hidden shadow-lg flex flex-col transition-all duration-200 ${
                    mobilePreviewExpanded ? 'h-[320px]' : 'h-[195px] lg:h-[345px]'
                  }`}
                  style={{ borderColor, backgroundColor: canvasBg }}
                >
                  {/* Mock Header */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setHighlightTarget('header_panel');
                      setStudioSection('colors');
                    }}
                    className={`relative px-3 py-2 border-b flex items-center justify-between shrink-0 cursor-pointer transition ${
                      highlightTarget === 'header_panel'
                        ? 'ring-2 ring-inset ring-amber-400'
                        : ''
                    }`}
                    style={{
                      backgroundColor: panelOpacity < 100 ? hexToRgba(panelBg, panelOpacity) : panelBg,
                      borderColor,
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          highlightTarget === 'card_surface' || highlightTarget === 'accent_brand'
                            ? 'ring-2 ring-amber-400'
                            : ''
                        }`}
                        style={{ backgroundColor: cardBg, color: accentColor }}
                      >
                        A
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-bold truncate rounded px-0.5 ${
                            highlightTarget === 'name_title' || highlightTarget === 'text_primary'
                              ? 'ring-2 ring-amber-400'
                              : ''
                          }`}
                          style={{ color: textPrimary }}
                        >
                          {themeName.trim() || (bn ? 'অ্যানোমা প্রিভিউ' : 'Anomah Preview')}
                        </div>
                        <div
                          className={`text-[10px] truncate rounded px-0.5 ${
                            highlightTarget === 'accent_brand' ? 'ring-2 ring-amber-400' : ''
                          }`}
                          style={{ color: accentColor }}
                        >
                          {bn ? 'অনলাইন' : 'Online'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-mono rounded px-1 ${
                        highlightTarget === 'text_muted' ? 'ring-2 ring-amber-400' : ''
                      }`}
                      style={{ color: textMuted }}
                    >
                      10:42
                    </span>
                  </div>

                  {/* Mock Chat Canvas with Isolated Wallpaper Layer */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setHighlightTarget('canvas_wallpaper');
                      setStudioSection('wallpaper');
                    }}
                    className={`relative flex-1 overflow-hidden cursor-pointer ${
                      highlightTarget === 'canvas_wallpaper'
                        ? 'ring-2 ring-inset ring-amber-400'
                        : ''
                    }`}
                    style={{ backgroundColor: canvasBg }}
                  >
                    {canvasWallpaperUrl.trim() && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={livePreviewWallpaperStyle}
                      />
                    )}
                    <div className="relative z-[1] h-full p-3 flex flex-col justify-end gap-2">
                      <div
                        className={`self-center px-2.5 py-0.5 rounded-md text-[10px] font-semibold border backdrop-blur-xs ${
                          highlightTarget === 'card_surface' ? 'ring-2 ring-amber-400' : ''
                        }`}
                        style={{ backgroundColor: cardBg, borderColor, color: textMuted }}
                      >
                        {bn ? 'আজ' : 'Today'}
                      </div>

                      {/* Incoming bubble */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setHighlightTarget('incoming_bubble');
                          setStudioSection('colors');
                        }}
                        className={`self-start max-w-[84%] px-2.5 py-1.5 rounded-xl rounded-bl-sm border shadow-xs cursor-pointer transition ${
                          highlightTarget === 'incoming_bubble'
                            ? 'ring-2 ring-amber-400 scale-[1.02]'
                            : ''
                        }`}
                        style={{
                          backgroundColor: incomingBubbleBg,
                          color: incomingTextColor,
                          borderColor,
                        }}
                      >
                        <p className="text-[11px] leading-snug">
                          {bn
                            ? 'ওয়ালপেপার আর থিমটা খুব পরিষ্কার লাগছে!'
                            : 'This wallpaper & theme looks super crisp!'}
                        </p>
                      </div>

                      {/* Outgoing bubble */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setHighlightTarget('outgoing_bubble');
                          setStudioSection('colors');
                        }}
                        className={`self-end max-w-[84%] px-2.5 py-1.5 rounded-xl rounded-br-sm shadow-xs cursor-pointer transition ${
                          highlightTarget === 'outgoing_bubble'
                            ? 'ring-2 ring-amber-400 scale-[1.02]'
                            : ''
                        }`}
                        style={{
                          backgroundColor: outgoingBubbleBg,
                          color: outgoingTextColor,
                        }}
                      >
                        <p className="text-[11px] leading-snug">
                          {bn
                            ? 'ধন্যবাদ! এটা আমার কাস্টম ডিজাইন থিম।'
                            : 'Thanks! Custom crafted in Theme Studio.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Mock Composer */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setHighlightTarget('header_panel');
                      setStudioSection('colors');
                    }}
                    className={`px-3 py-1.5 border-t flex items-center gap-2 shrink-0 cursor-pointer ${
                      highlightTarget === 'header_panel'
                        ? 'ring-2 ring-inset ring-amber-400'
                        : ''
                    }`}
                    style={{
                      backgroundColor: panelOpacity < 100 ? hexToRgba(panelBg, panelOpacity) : panelBg,
                      borderColor,
                    }}
                  >
                    <div
                      className={`flex-1 px-2.5 py-1 rounded-lg border text-[11px] truncate ${
                        highlightTarget === 'card_surface' || highlightTarget === 'text_muted'
                          ? 'ring-2 ring-amber-400'
                          : ''
                      }`}
                      style={{ backgroundColor: cardBg, borderColor, color: textMuted }}
                    >
                      {bn ? 'বার্তা লিখুন...' : 'Type a message...'}
                    </div>
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: outgoingBubbleBg, color: outgoingTextColor }}
                    >
                      <Send className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* LEFT: CLEAN 3-STEP STUDIO CONTROLS */}
            <div className="order-last lg:order-first lg:col-span-7 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5">
              {/* Studio Header + Section Switcher */}
              <div className="space-y-3 pb-3 border-b border-slate-800/80">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>
                        {editingThemeId
                          ? bn
                            ? 'থিম এডিট মোড চালু আছে'
                            : 'Editing Existing Theme'
                          : bn
                          ? 'থিম ও ওয়ালপেপার সেটিংস স্টুডিও'
                          : 'Theme & Wallpaper Studio'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {bn
                        ? 'প্রতিটি অপশনের পাশে (?) আইকনে ক্লিক করলে বাংলায় কাজটি দেখতে পারবেন'
                        : 'Tap (?) next to any control for a clear explanation'}
                    </p>
                  </div>

                  {editingThemeId && (
                    <button
                      type="button"
                      onClick={resetThemeForm}
                      className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{bn ? 'এডিট বাতিল' : 'Cancel Edit'}</span>
                    </button>
                  )}
                </div>

                {/* 3 Clean Organized Sections */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                  {(
                    [
                      {
                        id: 'basic' as const,
                        labelBn: '১. বেসিক ও প্রিসেট',
                        labelEn: '1. Basic',
                        icon: Sparkles,
                      },
                      {
                        id: 'wallpaper' as const,
                        labelBn: '২. ওয়ালপেপার',
                        labelEn: '2. Wallpaper',
                        icon: ImageIcon,
                      },
                      {
                        id: 'colors' as const,
                        labelBn: '৩. রঙ ও বাবল',
                        labelEn: '3. Colors',
                        icon: Palette,
                      },
                    ] as const
                  ).map((sec) => {
                    const SecIcon = sec.icon;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setStudioSection(sec.id)}
                        className={`py-2 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                          studioSection === sec.id
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <SecIcon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                        <span className="truncate">{bn ? sec.labelBn : sec.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ================================================= */}
              {/* SECTION 1: BASIC IDENTITY, LIGHT/DARK & PRESETS   */}
              {/* ================================================= */}
              {studioSection === 'basic' && (
                <div className="space-y-5">
                  {/* Name & Description */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'থিমের নাম *' : 'Theme Name *'}
                        </label>
                        {renderInfoBtn('name', 'থিমের নাম সম্পর্কে জানুন')}
                      </div>
                      <input
                        type="text"
                        value={themeName}
                        onFocus={() => setHighlightTarget('name_title')}
                        onChange={(e) => {
                          setThemeName(e.target.value);
                          setHighlightTarget('name_title');
                        }}
                        placeholder={bn ? 'যেমন: স্নিগ্ধ পুষ্প বাগান' : 'e.g., Botanical Garden'}
                        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      {renderInfoBox(
                        'name',
                        'ব্যবহারকারীরা তাদের সেটিংসের থিম তালিকায় এই নামটি দেখতে পাবেন এবং প্রিভিউর উপরের শিরোনামে এটি দেখাবে।',
                        'This title is shown to users in the theme picker and preview header.'
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'সংক্ষিপ্ত বর্ণনা' : 'Short Description'}
                        </label>
                        {renderInfoBtn('desc', 'বর্ণনার কাজ জানুন')}
                      </div>
                      <input
                        type="text"
                        value={themeDesc}
                        onChange={(e) => setThemeDesc(e.target.value)}
                        placeholder={bn ? 'যেমন: ফুল-পাতার হালকা ডিজাইন' : 'Optional subtitle'}
                        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      {renderInfoBox(
                        'desc',
                        'থিম কার্ডের নিচে ছোট এক লাইনের পরিচিতি হিসেবে এটি দেখাবে (ঐচ্ছিক)।',
                        'Displayed as a short 1-line subtitle under the theme card.'
                      )}
                    </div>
                  </div>

                  {/* Base Contrast Mode: Light vs Dark */}
                  <div className="pt-4 border-t border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {bn ? 'থিমের মূল মোড (Light / Dark)' : 'Theme Base Mode'}
                        </span>
                        {renderInfoBtn('baseMode', 'লাইট ও ডার্ক মোডের কাজ জানুন')}
                      </div>

                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            handleSwitchBaseMode('light');
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className={`px-3.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                            baseMode === 'light'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {bn ? 'লাইট মোড' : 'Light Mode'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSwitchBaseMode('dark');
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className={`px-3.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                            baseMode === 'dark'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {bn ? 'ডার্ক মোড' : 'Dark Mode'}
                        </button>
                      </div>
                    </div>
                    {renderInfoBox(
                      'baseMode',
                      'উজ্জ্বল, সাদা বা হালকা রঙের ফুল-পাতার ওয়ালপেপারের জন্য অবশ্যই "লাইট মোড" দিন—এতে চ্যাটের সব বাটন ও লেখা কালো/স্পষ্ট থাকবে এবং থিম ডার্ক হবে না। গাঢ় রাতের ছবির জন্য "ডার্ক মোড" দিন।',
                      'Pick Light Mode for bright wallpapers so inputs, borders, and dark ink stay crisp. Pick Dark Mode for nocturnal wallpapers.'
                    )}
                  </div>

                  {/* Quick Harmonious Presets */}
                  <div className="pt-4 border-t border-slate-800/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {bn ? '১-ক্লিক তৈরি করা রঙের প্রিসেট' : 'One-Click Palette Presets'}
                        </span>
                        {renderInfoBtn('presets', 'প্রিসেটের কাজ জানুন')}
                      </div>
                    </div>
                    {renderInfoBox(
                      'presets',
                      'নিচের যেকোনো একটি বক্সে ক্লিক করলে সাথে সাথে মানানসই ব্যাকগ্রাউন্ড ও বাবলের রঙ বসে যাবে। এরপর চাইলে "৩. রঙ ও বাবল" ট্যাব থেকে সূক্ষ্মভাবে বদলাতে পারবেন।',
                      'Applies a curated palette in one click. You can fine-tune individual colors later in Tab 3.'
                    )}

                    <div className="space-y-2.5">
                      <div>
                        <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                          {bn ? 'উজ্জ্বল / লাইট মোড প্রিসেট' : 'Light Mode Presets'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {THEME_PALETTE_PRESETS.filter((p) => p.baseMode === 'light').map(
                            (preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  handleApplyPresetPalette(preset);
                                  setHighlightTarget('outgoing_bubble');
                                }}
                                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-left flex items-center gap-2 cursor-pointer transition"
                              >
                                <span
                                  className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                                  style={{ backgroundColor: preset.outgoingBubbleBg }}
                                />
                                <span className="text-[11px] font-semibold text-slate-200 truncate">
                                  {bn ? preset.labelBn : preset.labelEn}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                          {bn ? 'গাঢ় / ডার্ক মোড প্রিসেট' : 'Dark Mode Presets'}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {THEME_PALETTE_PRESETS.filter((p) => p.baseMode === 'dark').map(
                            (preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  handleApplyPresetPalette(preset);
                                  setHighlightTarget('outgoing_bubble');
                                }}
                                className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-left flex items-center gap-2 cursor-pointer transition"
                              >
                                <span
                                  className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                                  style={{ backgroundColor: preset.outgoingBubbleBg }}
                                />
                                <span className="text-[11px] font-semibold text-slate-200 truncate">
                                  {bn ? preset.labelBn : preset.labelEn}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* JSON Import / Export Tools */}
                  <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>{bn ? 'JSON ফাইল দিয়ে ব্যাকআপ বা আপলোড:' : 'JSON Import / Sample:'}</span>
                      {renderInfoBtn('jsonTools', 'JSON টুলের কাজ জানুন')}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={themeFileRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportThemeJson}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={handleDownloadSampleThemeJson}
                        className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Sample JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => themeFileRef.current?.click()}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{bn ? 'JSON আপলোড' : 'Import JSON'}</span>
                      </button>
                    </div>
                    {openInfoKey === 'jsonTools' && (
                      <div className="w-full">
                        {renderInfoBox(
                          'jsonTools',
                          'আগে তৈরি করা থিমের JSON ফাইল সরাসরি ইমপোর্ট করতে বা উদাহরণ ফাইল ডাউনলোড করে এডিট করতে পারবেন।',
                          'Import an exported theme JSON file or download a clean starter sample.'
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* SECTION 2: WALLPAPER, FIT, POSITION, TINT & BLUR  */}
              {/* ================================================= */}
              {studioSection === 'wallpaper' && (
                <div className="space-y-5">
                  {/* Upload or Drive Link */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {bn ? 'ছবি আপলোড বা Google Drive HTTPS লিংক' : 'Wallpaper Image or URL'}
                        </span>
                        {renderInfoBtn('wallpaperUrl', 'ওয়ালপেপার যোগ করার নিয়ম জানুন')}
                      </div>

                      <input
                        ref={wallpaperUploadRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          setHighlightTarget('canvas_wallpaper');
                          void handleUploadWallpaperFile(e);
                        }}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => wallpaperUploadRef.current?.click()}
                          className="px-3 py-1.5 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{bn ? 'ছবি আপলোড' : 'Upload Image'}</span>
                        </button>
                        {canvasWallpaperUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setCanvasWallpaperUrl('');
                              setWallpaperProbeState({ status: 'idle' });
                              setHighlightTarget('canvas_wallpaper');
                            }}
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {bn ? 'মুছুন' : 'Clear'}
                          </button>
                        )}
                      </div>
                    </div>

                    {renderInfoBox(
                      'wallpaperUrl',
                      'Google Drive থেকে ছবি আনলে ফাইলটি অবশ্যই "Anyone with the link" করবেন এবং লিংক পেস্ট করে "লিংক যাচাই" চাপুন। অথবা সরাসরি ডিভাইস থেকে ছবি আপলোড করুন—তখনই প্রিভিউর মূল ক্যানভাসে ছবিটি দেখতে পাবেন।',
                      'Paste a public Google Drive link (auto-converts) or HTTPS image URL, or upload directly from your device.'
                    )}

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={canvasWallpaperUrl}
                        onFocus={() => setHighlightTarget('canvas_wallpaper')}
                        onChange={(e) => {
                          setCanvasWallpaperUrl(e.target.value);
                          setWallpaperProbeState({ status: 'idle' });
                          setHighlightTarget('canvas_wallpaper');
                        }}
                        onBlur={() => {
                          if (canvasWallpaperUrl.trim()) {
                            void verifyWallpaperInput(canvasWallpaperUrl);
                          }
                        }}
                        placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                        className="flex-1 px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={!canvasWallpaperUrl.trim() || wallpaperProbeState.status === 'checking'}
                        onClick={() => {
                          setHighlightTarget('canvas_wallpaper');
                          void verifyWallpaperInput(canvasWallpaperUrl);
                        }}
                        className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {wallpaperProbeState.status === 'checking' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>{bn ? 'লিংক যাচাই ও সেট' : 'Verify Link'}</span>
                      </button>
                    </div>

                    {wallpaperProbeState.message && (
                      <div
                        className={`text-[11px] flex items-start gap-2 px-3 py-2 rounded-xl border ${
                          wallpaperProbeState.status === 'ok'
                            ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                            : wallpaperProbeState.status === 'err'
                            ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        {wallpaperProbeState.status === 'ok' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : wallpaperProbeState.status === 'err' ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 shrink-0 mt-0.5 animate-spin" />
                        )}
                        <span>{wallpaperProbeState.message}</span>
                      </div>
                    )}
                  </div>

                  {/* Fit & Position */}
                  <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'ওয়ালপেপার ফিট স্টাইল' : 'Wallpaper Fit'}
                        </label>
                        {renderInfoBtn('fit', 'ফিট স্টাইলের কাজ জানুন')}
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                        {(
                          [
                            { id: 'cover' as const, label: bn ? 'পূর্ণ' : 'Cover' },
                            { id: 'contain' as const, label: bn ? 'পুরোটা' : 'Contain' },
                            { id: 'repeat' as const, label: bn ? 'টাইল' : 'Tile' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setWallpaperFit(opt.id);
                              setHighlightTarget('canvas_wallpaper');
                            }}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                              wallpaperFit === opt.id
                                ? 'bg-slate-800 text-emerald-400'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {renderInfoBox(
                        'fit',
                        '"পূর্ণ (Cover)" পুরো স্ক্রিন ভরে দেখাবে। "পুরোটা (Contain)" ছবি না কেটে সম্পূর্ণ দেখাবে। "টাইল (Tile)" ছোট প্যাটার্ন বারবার বসাবে।',
                        'Cover fills the screen, Contain fits the whole image, Tile repeats it as a pattern.'
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-semibold text-slate-300">
                          {bn ? 'ফোকাস পজিশন' : 'Focal Position'}
                        </label>
                        {renderInfoBtn('position', 'ফোকাস পজিশনের কাজ জানুন')}
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                        {(
                          [
                            { id: 'top' as const, label: bn ? 'উপরে' : 'Top' },
                            { id: 'center' as const, label: bn ? 'মাঝে' : 'Center' },
                            { id: 'bottom' as const, label: bn ? 'নিচে' : 'Bottom' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setWallpaperPosition(opt.id);
                              setHighlightTarget('canvas_wallpaper');
                            }}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                              wallpaperPosition === opt.id
                                ? 'bg-slate-800 text-emerald-400'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {renderInfoBox(
                        'position',
                        'ওয়ালপেপারের ফুল বা মূল অংশটি উপরে, মাঝখানে নাকি নিচের দিকে থাকলে সবচেয়ে সুন্দর দেখায় তা এখান থেকে ঠিক করুন।',
                        'Controls whether the top, center, or bottom of your wallpaper stays anchored.'
                      )}
                    </div>
                  </div>

                  {wallpaperFit === 'repeat' && (
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-300">
                            {bn ? 'প্যাটার্ন টাইল সাইজ' : 'Pattern Tile Scale'}
                          </span>
                          {renderInfoBtn('tileSize', 'টাইল সাইজের কাজ জানুন')}
                        </div>
                        <span className="font-mono tabular-nums text-emerald-400 font-bold">
                          {wallpaperTileSize}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={420}
                        step={10}
                        value={wallpaperTileSize}
                        onChange={(e) => {
                          setWallpaperTileSize(Number(e.target.value));
                          setHighlightTarget('canvas_wallpaper');
                        }}
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                      {renderInfoBox(
                        'tileSize',
                        'টাইল মোডে প্রতিটি প্যাটার্নের আকার কত বড় বা ছোট হবে তা নির্ধারণ করে।',
                        'Adjusts the size of each repeated pattern tile.'
                      )}
                    </div>
                  )}

                  {/* Tint Color + Opacity & Blur + Panel Glass */}
                  <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-300">
                            {bn ? 'ওভারলে টিন্ট রঙ ও মাত্রা' : 'Overlay Tint & Opacity'}
                          </span>
                          {renderInfoBtn('tint', 'ওভারলে টিন্টের কাজ জানুন')}
                        </div>
                        <span className="font-mono tabular-nums text-emerald-400 font-bold">
                          {wallpaperOpacity === 0 ? (bn ? '০% (আসল)' : '0%') : `${wallpaperOpacity}%`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={wallpaperOverlayColor}
                          onChange={(e) => {
                            setWallpaperOverlayColor(e.target.value);
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="range"
                          min={0}
                          max={85}
                          step={1}
                          value={wallpaperOpacity}
                          onChange={(e) => {
                            setWallpaperOpacity(Number(e.target.value));
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className="flex-1 accent-emerald-500 cursor-pointer"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setWallpaperOpacity(0);
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                            wallpaperOpacity === 0
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {bn ? '০% আসল ছবি' : '0% Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWallpaperOverlayColor('#ffffff');
                            if (wallpaperOpacity === 0) setWallpaperOpacity(22);
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                            wallpaperOverlayColor.toLowerCase() === '#ffffff' && wallpaperOpacity > 0
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {bn ? 'সাদা ফ্রস্ট' : 'White Frost'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWallpaperOverlayColor('#060a14');
                            if (wallpaperOpacity === 0) setWallpaperOpacity(28);
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                            wallpaperOverlayColor.toLowerCase() === '#060a14' && wallpaperOpacity > 0
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {bn ? 'ডার্ক শেড' : 'Dark Scrim'}
                        </button>
                      </div>
                      {renderInfoBox(
                        'tint',
                        'ছবির ওপর হালকা সাদা বা কালো আবরণ যোগ করে। ০% রাখলে ছবিটি কোনো দাগ বা কালচে ভাব ছাড়াই একদম আসল ও উজ্জ্বল দেখাবে।',
                        'Adds a subtle color wash over the wallpaper. 0% keeps the original image vibrant.'
                      )}
                    </div>

                    <div className="space-y-3.5">
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-300">
                              {bn ? 'ব্যাকগ্রাউন্ড ব্লার' : 'Soft Blur'}
                            </span>
                            {renderInfoBtn('blur', 'ব্লারের কাজ জানুন')}
                          </div>
                          <span className="font-mono tabular-nums text-emerald-400 font-bold">
                            {wallpaperBlur}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          step={1}
                          value={wallpaperBlur}
                          onChange={(e) => {
                            setWallpaperBlur(Number(e.target.value));
                            setHighlightTarget('canvas_wallpaper');
                          }}
                          className="w-full accent-emerald-500 cursor-pointer"
                        />
                        {renderInfoBox(
                          'blur',
                          'চ্যাটের লেখা বা বাবল একটুও ঝাপসা না করে শুধু পেছনের ফুল বা নকশাকে নরমভাবে ঝাপসা করে, যাতে মেসেজ পড়তে আরাম হয়।',
                          'Softly blurs only the background wallpaper while keeping chat bubbles razor sharp.'
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-300">
                              {bn ? 'প্যানেল গ্লাস স্বচ্ছতা' : 'Panel Opacity'}
                            </span>
                            {renderInfoBtn('panelOpacity', 'প্যানেল স্বচ্ছতার কাজ জানুন')}
                          </div>
                          <span className="font-mono tabular-nums text-emerald-400 font-bold">
                            {panelOpacity}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={65}
                          max={100}
                          step={1}
                          value={panelOpacity}
                          onChange={(e) => {
                            setPanelOpacity(Number(e.target.value));
                            setHighlightTarget('header_panel');
                          }}
                          className="w-full accent-emerald-500 cursor-pointer"
                        />
                        {renderInfoBox(
                          'panelOpacity',
                          'প্রিভিউর উপরের হেডার ও নিচের মেসেজ লেখার বারটি কতটা স্বচ্ছ কাঁচের (Glass) মতো হবে তা ঠিক করে।',
                          'Controls the frosted translucency of the top header and bottom message bar.'
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* SECTION 3: ORGANIZED COLOR TOKENS WITH LIVE TARGET */}
              {/* ================================================= */}
              {studioSection === 'colors' && (
                <div className="space-y-4">
                  {(
                    [
                      {
                        groupTitleBn: 'অ্যাপ, হেডার ও কার্ডের রঙ',
                        groupTitleEn: 'App, Header & Card Surfaces',
                        items: [
                          {
                            id: 'canvasBg',
                            label: bn ? 'মূল ক্যানভাস রঙ' : 'Canvas Background',
                            val: canvasBg,
                            set: setCanvasBg,
                            target: 'canvas_wallpaper' as const,
                            infoBn:
                              'ওয়ালপেপার না থাকলে বা ছবির নিচে চ্যাটের মূল ব্যাকগ্রাউন্ডের রঙ কী হবে তা নির্ধারণ করে।',
                            infoEn: 'Main chat background color behind messages or wallpaper.',
                          },
                          {
                            id: 'panelBg',
                            label: bn ? 'হেডার ও নিচের বার' : 'Header & Bar Panel',
                            val: panelBg,
                            set: setPanelBg,
                            target: 'header_panel' as const,
                            infoBn:
                              'চ্যাটের উপরের নাম/হেডার অংশ এবং নিচের টাইপিং বারের ব্যাকগ্রাউন্ড রঙ বদলায়।',
                            infoEn: 'Background color of top header and bottom composer bar.',
                          },
                          {
                            id: 'cardBg',
                            label: bn ? 'কার্ড ও ইনপুট বক্স' : 'Cards & Input Box',
                            val: cardBg,
                            set: setCardBg,
                            target: 'card_surface' as const,
                            infoBn:
                              'মেসেজ লেখার ইনপুট বক্স, অ্যাভাটার ব্যাকগ্রাউন্ড এবং তারিখ ("আজ") ব্যাজের রঙ বদলায়।',
                            infoEn: 'Color for message input box, avatar chip, and date dividers.',
                          },
                          {
                            id: 'borderColor',
                            label: bn ? 'বর্ডার ও বিভাজন লাইন' : 'Borders & Dividers',
                            val: borderColor,
                            set: setBorderColor,
                            target: 'card_surface' as const,
                            infoBn:
                              'হেডার, বাবল এবং কার্ডগুলোর চারপাশের চিকন বর্ডার লাইনের রঙ নির্ধারণ করে।',
                            infoEn: 'Subtle divider and border line color across panels and bubbles.',
                          },
                          {
                            id: 'accentColor',
                            label: bn ? 'অনলাইন ও অ্যাকসেন্ট' : 'Online & Accent',
                            val: accentColor,
                            set: setAccentColor,
                            target: 'accent_brand' as const,
                            infoBn:
                              '"অনলাইন" স্ট্যাটাস, গুরুত্বপূর্ণ আইকন এবং সিলেক্ট করা ট্যাবের উজ্জ্বল রঙ ঠিক করে।',
                            infoEn: 'Highlight color for Online status, active icons, and accents.',
                          },
                        ],
                      },
                      {
                        groupTitleBn: 'মেসেজ বাবলের রঙ',
                        groupTitleEn: 'Message Bubbles',
                        items: [
                          {
                            id: 'outgoingBubbleBg',
                            label: bn ? 'আমার মেসেজ বাবল' : 'My Bubble Fill',
                            val: outgoingBubbleBg,
                            set: setOutgoingBubbleBg,
                            target: 'outgoing_bubble' as const,
                            infoBn:
                              'আপনি যে মেসেজগুলো পাঠাবেন (ডান পাশের বাবল) ও সেন্ড বাটনের ব্যাকগ্রাউন্ড রঙ।',
                            infoEn: 'Background color of your sent messages (right side) & send icon.',
                          },
                          {
                            id: 'outgoingTextColor',
                            label: bn ? 'আমার মেসেজের লেখা' : 'My Bubble Text',
                            val: outgoingTextColor,
                            set: setOutgoingTextColor,
                            target: 'outgoing_bubble' as const,
                            infoBn:
                              'আপনার পাঠানো মেসেজ বাবলের ভেতরের লেখার রঙ (গাঢ় বাবলে সাদা লেখা সুন্দর দেখায়)।',
                            infoEn: 'Text color inside your outgoing message bubbles.',
                          },
                          {
                            id: 'incomingBubbleBg',
                            label: bn ? 'অন্যের মেসেজ বাবল' : 'Incoming Bubble Fill',
                            val: incomingBubbleBg,
                            set: setIncomingBubbleBg,
                            target: 'incoming_bubble' as const,
                            infoBn:
                              'অন্য প্রান্ত থেকে আসা মেসেজের (বাম পাশের বাবল) ব্যাকগ্রাউন্ড রঙ।',
                            infoEn: 'Background color of received messages (left side).',
                          },
                          {
                            id: 'incomingTextColor',
                            label: bn ? 'অন্যের মেসেজের লেখা' : 'Incoming Bubble Text',
                            val: incomingTextColor,
                            set: setIncomingTextColor,
                            target: 'incoming_bubble' as const,
                            infoBn:
                              'বাম পাশের ইনকামিং মেসেজ বাবলের ভেতরের লেখার রঙ।',
                            infoEn: 'Text color inside received message bubbles.',
                          },
                        ],
                      },
                      {
                        groupTitleBn: 'সাধারণ ও হালকা লেখার রঙ',
                        groupTitleEn: 'Typography Ink Colors',
                        items: [
                          {
                            id: 'textPrimary',
                            label: bn ? 'মূল লেখার রঙ' : 'Primary Text',
                            val: textPrimary,
                            set: setTextPrimary,
                            target: 'text_primary' as const,
                            infoBn:
                              'চ্যাটের নাম, প্রোফাইল হেডার ও সব মূল শিরোনামের লেখার রঙ।',
                            infoEn: 'Main text ink for headers, chat names, and titles.',
                          },
                          {
                            id: 'textMuted',
                            label: bn ? 'হালকা লেখা ও সময়' : 'Muted Text & Time',
                            val: textMuted,
                            set: setTextMuted,
                            target: 'text_muted' as const,
                            infoBn:
                              'মেসেজের সময় (10:42), তারিখের লেখা ও "বার্তা লিখুন..." হিন্টের রঙ।',
                            infoEn: 'Subtle text color for timestamps and input placeholders.',
                          },
                        ],
                      },
                    ] as const
                  ).map((group, gIdx) => (
                    <div
                      key={group.groupTitleEn}
                      className={gIdx > 0 ? 'pt-4 border-t border-slate-800/80 space-y-2.5' : 'space-y-2.5'}
                    >
                      <div className="text-[11px] font-bold text-slate-300">
                        {bn ? group.groupTitleBn : group.groupTitleEn}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            onMouseEnter={() => setHighlightTarget(item.target)}
                            className={`px-3 py-2 bg-slate-900 border rounded-xl transition ${
                              highlightTarget === item.target
                                ? 'border-emerald-500/60'
                                : 'border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[11px] font-semibold text-slate-200 truncate">
                                  {item.label}
                                </span>
                                {renderInfoBtn(`color_${item.id}`, item.label)}
                              </div>

                              <label className="flex items-center gap-2 cursor-pointer shrink-0">
                                <span className="text-[10px] font-mono text-slate-400 uppercase">
                                  {item.val}
                                </span>
                                <input
                                  type="color"
                                  value={item.val}
                                  onFocus={() => setHighlightTarget(item.target)}
                                  onChange={(e) => {
                                    item.set(e.target.value);
                                    setHighlightTarget(item.target);
                                  }}
                                  className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                                />
                              </label>
                            </div>
                            {renderInfoBox(`color_${item.id}`, item.infoBn, item.infoEn)}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Studio Navigation & Primary Publish CTA */}
              <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {studioSection !== 'basic' && (
                    <button
                      type="button"
                      onClick={() =>
                        setStudioSection(studioSection === 'colors' ? 'wallpaper' : 'basic')
                      }
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{bn ? 'পূর্বের ধাপ' : 'Back'}</span>
                    </button>
                  )}
                  {studioSection !== 'colors' && (
                    <button
                      type="button"
                      onClick={() =>
                        setStudioSection(studioSection === 'basic' ? 'wallpaper' : 'colors')
                      }
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-400 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        {studioSection === 'basic'
                          ? bn
                            ? 'পরবর্তী: ওয়ালপেপার'
                            : 'Next: Wallpaper'
                          : bn
                          ? 'পরবর্তী: রঙ ও বাবল'
                          : 'Next: Colors'}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={busy || !themeName.trim()}
                  onClick={handleSaveTheme}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ml-auto"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : editingThemeId ? (
                    <Save className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {editingThemeId
                      ? bn
                        ? 'পরিবর্তন সেভ করুন'
                        : 'Save Theme Changes'
                      : bn
                      ? 'থিম পাবলিশ করুন'
                      : 'Publish Chat Theme'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* PUBLISHED THEMES GRID */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h4 className="text-xs font-bold text-white">
                {bn ? `সংরক্ষিত কাস্টম থিমসমূহ (${customThemes.length})` : `Published Custom Themes (${customThemes.length})`}
              </h4>
            </div>

            {customThemes.length === 0 ? (
              <div className="p-6 bg-slate-950/60 border border-slate-800 rounded-2xl text-center text-xs text-slate-400">
                {bn
                  ? 'এখনো কোনো কাস্টম থিম তৈরি করা হয়নি। ওপরের স্টুডিও থেকে আপনার প্রথম ওয়ালপেপার থিম বানান।'
                  : 'No custom themes created yet. Use the studio above to publish your first theme.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {customThemes.map((t) => {
                  const cardWallStyle = t.canvasWallpaperUrl
                    ? buildWallpaperReactStyle(
                        t.canvasWallpaperUrl,
                        typeof t.wallpaperOpacity === 'number' ? t.wallpaperOpacity : 0,
                        t.wallpaperFit || 'cover',
                        {
                          overlayColor: t.wallpaperOverlayColor,
                          position: t.wallpaperPosition,
                          tileSize: t.wallpaperTileSize,
                          blurPx: t.wallpaperBlur,
                        }
                      )
                    : {};
                  const isCurrentlyApplied = user?.customThemeId === t.id && !user?.customWallpaperUrl;

                  return (
                    <div
                      key={t.id}
                      className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-3"
                    >
                      {/* Miniature Preview WITH Isolated Wallpaper Thumbnail */}
                      <div
                        className="relative h-24 rounded-xl border overflow-hidden"
                        style={{
                          backgroundColor: t.canvasBg,
                          borderColor: t.borderColor,
                        }}
                      >
                        {t.canvasWallpaperUrl && (
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none"
                            style={cardWallStyle}
                          />
                        )}
                        <div className="relative z-[1] h-full p-2.5 flex flex-col justify-between">
                          <span
                            className="w-3/5 h-3.5 rounded-lg block shadow-xs"
                            style={{ backgroundColor: t.incomingBubbleBg }}
                          />
                          <span
                            className="w-3/5 h-3.5 rounded-lg self-end block shadow-xs"
                            style={{ backgroundColor: t.outgoingBubbleBg }}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{t.name}</div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {t.baseMode === 'light' ? 'Light' : 'Dark'}
                              {' · '}
                              {t.canvasWallpaperUrl
                                ? `${t.wallpaperFit || 'cover'} · ${t.wallpaperOpacity ?? 0}%`
                                : bn
                                ? 'সলিড রঙ'
                                : 'Solid'}
                              {t.description ? ` · ${t.description}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-semibold shrink-0 ${
                              t.isActive ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {t.isActive ? (bn ? 'লাইভ' : 'Live') : bn ? 'লুকানো' : 'Hidden'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-800/80">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditTheme(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3 h-3 text-emerald-400" />
                              <span>{bn ? 'এডিট' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyThemeToSelf(t)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                isCurrentlyApplied
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                              }`}
                            >
                              {isCurrentlyApplied
                                ? bn
                                  ? 'অ্যাপ্লাইড'
                                  : 'Applied'
                                : bn
                                ? 'ব্যবহার করুন'
                                : 'Apply'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const slug = t.name
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, '-')
                                  .replace(/^-|-$/g, '') || 'custom-theme';
                                void downloadJsonObject(t, `anomah-theme-${slug}.json`).then((res) => {
                                  if (res.ok) {
                                    setNotice({
                                      type: 'ok',
                                      text: bn
                                        ? `"${t.name}" JSON সেভ হয়েছে (${res.fileName})`
                                        : `Exported "${t.name}" JSON (${res.fileName})`,
                                    });
                                  }
                                });
                              }}
                              className="p-1.5 rounded-lg text-emerald-400 hover:bg-slate-900 cursor-pointer"
                              title={bn ? 'থিম JSON ডাউনলোড' : 'Export theme JSON'}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => saveCustomChatTheme({ ...t, isActive: !t.isActive })}
                              className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap"
                            >
                              {t.isActive ? (bn ? 'লুকান' : 'Hide') : bn ? 'চালু' : 'Show'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCustomChatTheme(t.id, t.name)}
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                              title={bn ? 'ডিলিট' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUBTAB 2: CUSTOM MAIL TEMPLATES & INBOX THEMES                    */}
      {/* ================================================================= */}
      {subTab === 'mail_templates' && (
        <div className="space-y-6" ref={mailBuilderTopRef}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-800/80">
                <h4 className="text-xs font-bold text-white">
                  {editingTplId
                    ? bn
                      ? 'মেইল টেমপ্লেট এডিট করা হচ্ছে'
                      : 'Editing Mail Template'
                    : bn
                    ? 'নতুন মেইল ইনবক্স / লেটারহেড টেমপ্লেট'
                    : 'Create Mail Inbox Theme or Stationery Template'}
                </h4>
                <div className="flex items-center gap-2 flex-wrap">
                  {editingTplId && (
                    <button
                      type="button"
                      onClick={resetMailTemplateForm}
                      className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{bn ? 'বাতিল' : 'Cancel'}</span>
                    </button>
                  )}
                  <input
                    ref={mailTplFileRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportMailTemplateJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleDownloadSampleMailJson}
                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sample JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => mailTplFileRef.current?.click()}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{bn ? 'JSON আপলোড' : 'Import JSON'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder={bn ? 'টেমপ্লেটের নাম *' : 'Template Name *'}
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                />
                <select
                  value={tplKind}
                  onChange={(e) => setTplKind(e.target.value as MailTemplateKind)}
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                >
                  <option value="compose_template">
                    {bn ? 'মেইল কম্পোজ টেমপ্লেট (Stationery)' : 'Compose Stationery Template'}
                  </option>
                  <option value="inbox_theme">
                    {bn ? 'ইনবক্স ডিজাইন ও ওয়ালপেপার থিম' : 'Inbox Background & Header Theme'}
                  </option>
                </select>
                <input
                  type="text"
                  value={tplHeaderTitle}
                  onChange={(e) => setTplHeaderTitle(e.target.value)}
                  placeholder="Header Title"
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                />
                <input
                  type="text"
                  value={tplBadgeText}
                  onChange={(e) => setTplBadgeText(e.target.value)}
                  placeholder="Badge Label (e.g. OFFICIAL)"
                  className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                />
                <input
                  type="text"
                  value={tplDefaultSubject}
                  onChange={(e) => setTplDefaultSubject(e.target.value)}
                  placeholder="Default Subject (optional)"
                  className="sm:col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              {/* Banner / Wallpaper Input with Drive Convert & Direct Upload */}
              <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    {bn ? 'ব্যানার / ইনবক্স ওয়ালপেপার (Drive / HTTPS / ফাইল)' : 'Banner / Inbox Wallpaper'}
                  </span>
                  <input
                    ref={bannerUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadBannerFile}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bannerUploadRef.current?.click()}
                      className="px-2.5 py-1.5 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{bn ? 'ছবি আপলোড' : 'Upload Image'}</span>
                    </button>
                    {tplBannerUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setTplBannerUrl('');
                          setBannerProbeState({ status: 'idle' });
                        }}
                        className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 text-slate-300 rounded-xl text-[11px] cursor-pointer"
                      >
                        {bn ? 'মুছুন' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={tplBannerUrl}
                    onChange={(e) => {
                      setTplBannerUrl(e.target.value);
                      setBannerProbeState({ status: 'idle' });
                    }}
                    onBlur={() => {
                      if (tplBannerUrl.trim()) void verifyBannerInput(tplBannerUrl);
                    }}
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                    className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    disabled={!tplBannerUrl.trim() || bannerProbeState.status === 'checking'}
                    onClick={() => void verifyBannerInput(tplBannerUrl)}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {bn ? 'যাচাই' : 'Verify'}
                  </button>
                </div>
                {bannerProbeState.message && (
                  <p
                    className={`text-[11px] ${
                      bannerProbeState.status === 'ok'
                        ? 'text-emerald-300'
                        : bannerProbeState.status === 'err'
                        ? 'text-rose-300'
                        : 'text-slate-300'
                    }`}
                  >
                    {bannerProbeState.message}
                  </p>
                )}
              </div>

              <textarea
                rows={2}
                value={tplBodyTemplate}
                onChange={(e) => setTplBodyTemplate(e.target.value)}
                placeholder="Starter body text (optional)"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                {[
                  { label: 'Header', val: tplHeaderBg, set: setTplHeaderBg },
                  { label: 'Header Text', val: tplHeaderText, set: setTplHeaderText },
                  { label: 'Canvas', val: tplCanvasBg, set: setTplCanvasBg },
                  { label: 'Card', val: tplCardBg, set: setTplCardBg },
                  { label: 'Accent', val: tplAccent, set: setTplAccent },
                ].map((c) => (
                  <label
                    key={c.label}
                    className="p-2 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between gap-1.5 cursor-pointer"
                  >
                    <span className="text-slate-300 truncate">{c.label}</span>
                    <input
                      type="color"
                      value={c.val}
                      onChange={(e) => c.set(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy || !tplName.trim()}
                  onClick={handleSaveMailTemplate}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {editingTplId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>
                    {editingTplId
                      ? bn
                        ? 'টেমপ্লেট সেভ করুন'
                        : 'Save Template'
                      : bn
                      ? 'টেমপ্লেট পাবলিশ করুন'
                      : 'Publish Template'}
                  </span>
                </button>
              </div>
            </div>

            {/* RIGHT: LIVE MAIL PREVIEW */}
            <div className="lg:col-span-5 lg:sticky lg:top-4 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>{bn ? 'লাইভ মেইল প্রিভিউ' : 'Live Mail Preview'}</span>
              </div>
              <div
                className="rounded-2xl border border-slate-800 overflow-hidden h-[300px] flex flex-col"
                style={{ backgroundColor: tplCanvasBg, ...liveMailBannerStyle }}
              >
                <div
                  className="px-3.5 py-2.5 flex items-center justify-between text-xs font-bold shrink-0"
                  style={{ backgroundColor: tplHeaderBg, color: tplHeaderText }}
                >
                  <span className="truncate">{tplHeaderTitle || 'Anomah Mail'}</span>
                  {tplBadgeText && (
                    <span className="text-[10px] opacity-85 font-mono">{tplBadgeText}</span>
                  )}
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-center">
                  <div
                    className="p-3.5 rounded-xl border border-white/10 backdrop-blur-md space-y-1.5"
                    style={{ backgroundColor: `${tplCardBg}cc` }}
                  >
                    <div className="text-xs font-bold text-white truncate">
                      {tplDefaultSubject || (bn ? 'ইনবক্স থিম প্রিভিউ' : 'Sample Mail Subject')}
                    </div>
                    <p className="text-[11px] text-slate-300 line-clamp-3 whitespace-pre-line">
                      {tplBodyTemplate ||
                        (bn
                          ? 'আপনার মেইল ইনবক্স এবং ব্যানার ওয়ালপেপার এভাবে পরিষ্কারভাবে দেখাবে।'
                          : 'Your @anomah.me inbox banner and stationery card will render cleanly like this.')}
                    </p>
                    {tplFooterNote && (
                      <div className="text-[10px] pt-1 border-t border-white/10" style={{ color: tplAccent }}>
                        {tplFooterNote}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mailTemplates.map((tpl) => {
              const bannerStyle = tpl.bannerImageUrl
                ? buildWallpaperReactStyle(tpl.bannerImageUrl, 35, 'cover')
                : {};
              return (
                <div
                  key={tpl.id}
                  className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden"
                >
                  <div
                    className="h-14 px-3.5 py-2 flex items-end justify-between text-xs font-bold"
                    style={{
                      backgroundColor: tpl.headerBg,
                      color: tpl.headerTextColor,
                      ...bannerStyle,
                    }}
                  >
                    <span className="truncate drop-shadow-xs">{tpl.name}</span>
                    <span className="text-[10px] opacity-85">{tpl.kind}</span>
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">
                      {tpl.headerTitle || tpl.defaultSubject || 'Mail Design'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditMailTpl(tpl)}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] font-semibold text-slate-200 cursor-pointer"
                      >
                        {bn ? 'এডিট' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveCustomMailTemplate({ ...tpl, isActive: !tpl.isActive })}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          tpl.isActive
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tpl.isActive ? 'Live' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomMailTemplate(tpl.id, tpl.name)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUBTAB 3: DYNAMIC ABOUT EDITOR                                    */}
      {/* ================================================================= */}
      {subTab === 'about' && (
        <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">App Display Name</label>
              <input
                type="text"
                value={aboutDraft.appName}
                onChange={(e) => setAboutDraft((p) => ({ ...p, appName: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Developer / Owner Name</label>
              <input
                type="text"
                value={aboutDraft.developerName}
                onChange={(e) => setAboutDraft((p) => ({ ...p, developerName: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Tagline (EN)</label>
              <input
                type="text"
                value={aboutDraft.taglineEn}
                onChange={(e) => setAboutDraft((p) => ({ ...p, taglineEn: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">ট্যাগলাইন (বাংলা)</label>
              <input
                type="text"
                value={aboutDraft.taglineBn}
                onChange={(e) => setAboutDraft((p) => ({ ...p, taglineBn: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Contact Address</label>
              <input
                type="text"
                value={aboutDraft.contactEmail}
                onChange={(e) => setAboutDraft((p) => ({ ...p, contactEmail: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Official Website (HTTPS)</label>
              <input
                type="url"
                value={aboutDraft.officialWebsite}
                onChange={(e) => setAboutDraft((p) => ({ ...p, officialWebsite: e.target.value }))}
                placeholder="https://anomah.me"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Description (EN)</label>
              <textarea
                rows={3}
                value={aboutDraft.descriptionEn}
                onChange={(e) => setAboutDraft((p) => ({ ...p, descriptionEn: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">বিবরণ (বাংলা)</label>
              <textarea
                rows={3}
                value={aboutDraft.descriptionBn}
                onChange={(e) => setAboutDraft((p) => ({ ...p, descriptionBn: e.target.value }))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Highlights EN (one per line)</label>
              <textarea
                rows={3}
                value={highlightsEnText}
                onChange={(e) => setHighlightsEnText(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">হাইলাইটস বাংলা (প্রতি লাইনে একটি)</label>
              <textarea
                rows={3}
                value={highlightsBnText}
                onChange={(e) => setHighlightsBnText(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAbout}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{bn ? 'About সংরক্ষণ করুন' : 'Save About Page'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
