import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Info,
  Loader2,
  Mail,
  Palette,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteCustomChatTheme,
  deleteCustomMailTemplate,
  saveAboutConfig,
  saveCustomChatTheme,
  saveCustomMailTemplate,
} from '../../services/platformConfigService';
import type {
  AboutConfig,
  CustomChatTheme,
  CustomMailTemplate,
  MailTemplateKind,
} from '../../types/chat';

interface AdminDesignAboutTabProps {
  language: string;
  aboutConfig: AboutConfig;
  customThemes: CustomChatTheme[];
  mailTemplates: CustomMailTemplate[];
}

export function AdminDesignAboutTab({
  language,
  aboutConfig,
  customThemes,
  mailTemplates,
}: AdminDesignAboutTabProps) {
  const bn = language === 'bn';
  const [subTab, setSubTab] = useState<'about' | 'themes' | 'mail_templates'>('about');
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

  // Custom Chat Theme State
  const [themeName, setThemeName] = useState('');
  const [themeDesc, setThemeDesc] = useState('');
  const [canvasBg, setCanvasBg] = useState('#09101d');
  const [panelBg, setPanelBg] = useState('#0f172a');
  const [cardBg, setCardBg] = useState('#172133');
  const [borderColor, setBorderColor] = useState('#273549');
  const [accentColor, setAccentColor] = useState('#10b981');
  const [outgoingBubbleBg, setOutgoingBubbleBg] = useState('#059669');
  const [outgoingTextColor, setOutgoingTextColor] = useState('#ffffff');
  const [incomingBubbleBg, setIncomingBubbleBg] = useState('#1e293b');
  const [incomingTextColor, setIncomingTextColor] = useState('#f8fafc');
  const [canvasWallpaperUrl, setCanvasWallpaperUrl] = useState('');
  const themeFileRef = useRef<HTMLInputElement>(null);

  // Custom Mail Template State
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
  const mailTplFileRef = useRef<HTMLInputElement>(null);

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

  const handleCreateTheme = async () => {
    if (!themeName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await saveCustomChatTheme({
        name: themeName,
        description: themeDesc,
        isActive: true,
        canvasBg,
        canvasWallpaperUrl,
        panelBg,
        cardBg,
        borderColor,
        accentColor,
        outgoingBubbleBg,
        outgoingTextColor,
        incomingBubbleBg,
        incomingTextColor,
      });
      setThemeName('');
      setThemeDesc('');
      setCanvasWallpaperUrl('');
      setNotice({
        type: 'ok',
        text: bn ? 'নতুন কাস্টম চ্যাট থিম প্রকাশিত হয়েছে!' : 'Custom chat theme published!',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed.' });
    } finally {
      setBusy(false);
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
      name: 'Emerald Midnight Pro',
      description: 'Custom dark emerald template for Anomah Chat',
      canvasBg: '#071312',
      panelBg: '#0b1918',
      cardBg: '#102422',
      borderColor: '#1e3a36',
      accentColor: '#34d399',
      outgoingBubbleBg: '#059669',
      outgoingTextColor: '#ffffff',
      incomingBubbleBg: '#16302d',
      incomingTextColor: '#ecfdf5',
      textPrimary: '#f8fafc',
      textMuted: '#94a3b8',
    };
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'anomah-chat-theme-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateMailTemplate = async () => {
    if (!tplName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await saveCustomMailTemplate({
        name: tplName,
        kind: tplKind,
        isActive: true,
        headerBg: tplHeaderBg,
        headerTextColor: tplHeaderText,
        canvasBg: tplCanvasBg,
        cardBg: tplCardBg,
        accentColor: tplAccent,
        bannerImageUrl: tplBannerUrl,
        badgeText: tplBadgeText,
        headerTitle: tplHeaderTitle,
        defaultSubject: tplDefaultSubject,
        bodyTemplate: tplBodyTemplate,
        footerNote: tplFooterNote,
      });
      setTplName('');
      setNotice({
        type: 'ok',
        text: bn ? 'মেইল ডিজাইন টেমপ্লেট প্রকাশিত হয়েছে!' : 'Mail template published for users!',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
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
      kind: 'compose_template',
      headerBg: '#065f46',
      headerTextColor: '#ffffff',
      canvasBg: '#0b1120',
      cardBg: '#0f172a',
      accentColor: '#10b981',
      badgeText: 'OFFICIAL',
      headerTitle: 'Anomah Mail Dispatch',
      defaultSubject: 'Official Notice: ',
      bodyTemplate: 'Hello,\n\nWrite your message details here.\n\nBest regards,',
      footerNote: 'Verified Anomah Mail (@anomah.me)',
    };
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'anomah-mail-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-400" />
            <span>{bn ? 'About এডিটর, চ্যাট থিম ও মেইল টেমপ্লেট' : 'About Editor, Chat Themes & Mail Templates'}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {bn
              ? 'অ্যাপের About তথ্য এডিট করুন এবং ইউজারদের জন্য নিজস্ব চ্যাট থিম ও মেইল টেমপ্লেট আপলোড করুন।'
              : 'Edit live About copy and publish custom Chat Themes & Mail Templates via builder or JSON.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
          {(
            [
              { id: 'about' as const, label: bn ? 'About এডিট' : 'About Editor', icon: Info },
              { id: 'themes' as const, label: bn ? 'চ্যাট থিম' : 'Chat Themes', icon: Palette },
              { id: 'mail_templates' as const, label: bn ? 'মেইল টেমপ্লেট' : 'Mail Templates', icon: Mail },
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
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  subTab === t.id ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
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
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* SUBTAB 1: DYNAMIC ABOUT EDITOR */}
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

      {/* SUBTAB 2: CUSTOM CHAT THEMES */}
      {subTab === 'themes' && (
        <div className="space-y-4">
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold text-white">
                {bn ? 'নতুন কাস্টম চ্যাট থিম তৈরি বা JSON আপলোড' : 'Create Custom Chat Theme or Import JSON'}
              </h4>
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
                  className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => themeFileRef.current?.click()}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{bn ? 'JSON আপলোড' : 'Upload JSON'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={themeName}
                onChange={(e) => setThemeName(e.target.value)}
                placeholder={bn ? 'থিমের নাম (যেমন: Royal Emerald)' : 'Theme Name'}
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
              <input
                type="text"
                value={themeDesc}
                onChange={(e) => setThemeDesc(e.target.value)}
                placeholder={bn ? 'সংক্ষিপ্ত বর্ণনা' : 'Short description'}
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
              <input
                type="url"
                value={canvasWallpaperUrl}
                onChange={(e) => setCanvasWallpaperUrl(e.target.value)}
                placeholder="Wallpaper HTTPS URL (optional)"
                className="sm:col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 text-[11px]">
              {[
                { label: 'Canvas', val: canvasBg, set: setCanvasBg },
                { label: 'Panel', val: panelBg, set: setPanelBg },
                { label: 'Card', val: cardBg, set: setCardBg },
                { label: 'Border', val: borderColor, set: setBorderColor },
                { label: 'Accent', val: accentColor, set: setAccentColor },
                { label: 'My Bubble', val: outgoingBubbleBg, set: setOutgoingBubbleBg },
                { label: 'My Text', val: outgoingTextColor, set: setOutgoingTextColor },
                { label: 'In Bubble', val: incomingBubbleBg, set: setIncomingBubbleBg },
                { label: 'In Text', val: incomingTextColor, set: setIncomingTextColor },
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
                disabled={busy || !themeName.trim()}
                onClick={handleCreateTheme}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{bn ? 'থিম পাবলিশ করুন' : 'Publish Chat Theme'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customThemes.map((t) => (
              <div
                key={t.id}
                className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-2.5"
              >
                <div
                  className="h-14 rounded-xl border p-2 flex flex-col justify-between"
                  style={{ backgroundColor: t.canvasBg, borderColor: t.borderColor }}
                >
                  <span
                    className="w-1/2 h-2.5 rounded block"
                    style={{ backgroundColor: t.incomingBubbleBg }}
                  />
                  <span
                    className="w-1/2 h-2.5 rounded self-end block"
                    style={{ backgroundColor: t.outgoingBubbleBg }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{t.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{t.description || 'Custom Theme'}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => saveCustomChatTheme({ ...t, isActive: !t.isActive })}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        t.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {t.isActive ? 'Live' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCustomChatTheme(t.id, t.name)}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 3: CUSTOM MAIL TEMPLATES */}
      {subTab === 'mail_templates' && (
        <div className="space-y-4">
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold text-white">
                {bn ? 'নতুন মেইল ইনবক্স / লেটারহেড টেমপ্লেট' : 'Create Mail Inbox Theme or Stationery Template'}
              </h4>
              <div className="flex items-center gap-2">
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
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{bn ? 'JSON আপলোড' : 'Upload JSON'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder={bn ? 'টেমপ্লেটের নাম' : 'Template Name'}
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
                  {bn ? 'ইনবক্স ডিজাইন থিম (Inbox Theme)' : 'Inbox Background & Header Theme'}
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
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
              <input
                type="url"
                value={tplBannerUrl}
                onChange={(e) => setTplBannerUrl(e.target.value)}
                placeholder="Banner HTTPS URL (for Inbox Theme)"
                className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
              />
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
                onClick={handleCreateMailTemplate}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{bn ? 'টেমপ্লেট পাবলিশ করুন' : 'Publish Template'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mailTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden"
              >
                <div
                  className="px-3.5 py-2 flex items-center justify-between text-xs font-bold"
                  style={{ backgroundColor: tpl.headerBg, color: tpl.headerTextColor }}
                >
                  <span className="truncate">{tpl.name}</span>
                  <span className="text-[10px] opacity-80">{tpl.kind}</span>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400 truncate">
                    {tpl.headerTitle || tpl.defaultSubject || 'Mail Design'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => saveCustomMailTemplate({ ...tpl, isActive: !tpl.isActive })}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        tpl.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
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
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
