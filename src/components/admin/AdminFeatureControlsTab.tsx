import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Palette,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Users,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_FEATURE_CONFIG,
  resetPlatformFeatureConfig,
  savePlatformFeatureConfig,
} from '../../services/platformConfigService';
import type { PlatformFeatureConfig, ThemeMode } from '../../types/chat';

type ControlSectionId = 'modules' | 'mail' | 'chat_calls' | 'groups_auth' | 'maintenance';

interface AdminFeatureControlsTabProps {
  language: string;
  currentConfig: PlatformFeatureConfig;
}

export function AdminFeatureControlsTab({
  language,
  currentConfig,
}: AdminFeatureControlsTabProps) {
  const bn = language === 'bn';
  const [section, setSection] = useState<ControlSectionId>('modules');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<PlatformFeatureConfig>(currentConfig);
  const [reservedText, setReservedText] = useState(
    (currentConfig.reservedMailHandles || []).join(', ')
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(currentConfig);
    setReservedText((currentConfig.reservedMailHandles || []).join(', '));
  }, [currentConfig]);

  const toggle = (key: keyof PlatformFeatureConfig) => {
    setDraft((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setNum = (key: keyof PlatformFeatureConfig, raw: string) => {
    const n = parseInt(raw, 10);
    setDraft((prev) => ({ ...prev, [key]: Number.isFinite(n) ? n : 0 }));
  };

  const handleSave = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const reservedList = reservedText
        .split(/[\s,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 2);
      await savePlatformFeatureConfig({
        ...draft,
        reservedMailHandles:
          reservedList.length > 0
            ? reservedList
            : DEFAULT_PLATFORM_FEATURE_CONFIG.reservedMailHandles,
      });
      setNotice({
        type: 'ok',
        text: bn
          ? 'সকল ফিচার কন্ট্রোল ও সীমা রিয়েল-টাইমে সংরক্ষিত হয়েছে!'
          : 'All feature controls and limits saved and applied live!',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save controls.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const resetVal = await resetPlatformFeatureConfig();
      setDraft(resetVal);
      setReservedText(resetVal.reservedMailHandles.join(', '));
      setNotice({
        type: 'ok',
        text: bn ? 'ডিফল্ট সেটিংস পুনরুদ্ধার করা হয়েছে।' : 'Restored default feature controls.',
      });
    } finally {
      setBusy(false);
    }
  };

  type BooleanFieldDef = {
    section: ControlSectionId;
    key: keyof PlatformFeatureConfig;
    title: string;
    desc: string;
  };

  const booleanFields: BooleanFieldDef[] = useMemo(
    () => [
      // 1. Modules & Auto-Reflow Navigation
      {
        section: 'modules',
        key: 'enableMailSystem',
        title: bn ? 'Anomah Mail (@anomah.me) সিস্টেম' : 'Anomah Mail (@anomah.me) System',
        desc: bn
          ? 'অফ করলে নেভিগেশন থেকে Mail ট্যাব সরে যাবে ও জায়গা অটো-ফিল হবে।'
          : 'When off, Mail tab disappears cleanly and nav reflows automatically.',
      },
      {
        section: 'modules',
        key: 'enableQrScanner',
        title: bn ? 'QR কোড স্ক্যানার' : 'QR Code Scanner',
        desc: bn ? 'স্ক্যান বাটন ও QR স্ক্যান ফিচার চালু/বন্ধ।' : 'Show/hide Scan QR icon & scanner.',
      },
      {
        section: 'modules',
        key: 'enableProfileShare',
        title: bn ? 'প্রোফাইল শেয়ার ও ইনভাইট লিংক' : 'Profile Share & Invite Link',
        desc: bn ? 'শেয়ার বাটন ও QR কার্ড শেয়ার চালু/বন্ধ।' : 'Show/hide Share icon & invite links.',
      },
      {
        section: 'modules',
        key: 'allowQrDownload',
        title: bn ? 'QR কোড ডাউনলোড (সেভ QR)' : 'QR Code Image Download',
        desc: bn
          ? 'অফ করলে প্রোফাইল ও গ্রুপ QR কার্ড থেকে ডাউনলোড বাটন বন্ধ থাকবে।'
          : 'Allow users to save profile and group QR cards as images.',
      },
      {
        section: 'modules',
        key: 'enableFriendsSystem',
        title: bn ? 'ফ্রেন্ডস ও রিকোয়েস্ট ট্যাব' : 'Friends & Requests Module',
        desc: bn ? 'অফ করলে নেভিগেশন থেকে Friends ট্যাব সরে যাবে।' : 'Show/hide Friends tab cleanly.',
      },
      {
        section: 'modules',
        key: 'enableSupportDesk',
        title: bn ? 'ইন-অ্যাপ সাপোর্ট ও মেইল ডেস্ক' : 'In-App Support Desk',
        desc: bn ? 'সেটিংস ও মেনুতে Support অপশন চালু/বন্ধ।' : 'Allow users to send support tickets.',
      },
      {
        section: 'modules',
        key: 'enableAboutPage',
        title: bn ? 'About Anomah Chat পেজ' : 'About Anomah Chat Page',
        desc: bn ? 'সেটিংস ও মেনুতে About সেকশন দেখানো।' : 'Show/hide About Anomah Chat section.',
      },
      {
        section: 'modules',
        key: 'enableManualUpdateCheck',
        title: bn ? 'ম্যানুয়াল APK আপডেট চেকার' : 'Manual APK Update Check',
        desc: bn ? 'সেটিংসে "Check Updates" বাটন দেখানো।' : 'Allow users to check APK updates manually.',
      },
      {
        section: 'modules',
        key: 'enablePwaInstallPrompt',
        title: bn ? 'PWA Install App প্রম্পট' : 'PWA Install App Button',
        desc: bn ? 'ব্রাউজারে Install App বাটন দেখানো।' : 'Show browser Install App banner/button.',
      },
      {
        section: 'modules',
        key: 'showGlobalAnnouncements',
        title: bn ? 'গ্লোবাল অ্যানাউন্সমেন্ট ব্যানার' : 'Global Announcement Banners',
        desc: bn ? 'অ্যাপের ওপরে নোটিশ ব্যানার প্রদর্শন।' : 'Display top broadcast banners.',
      },

      // 2. Anomah Mail Micro-Controls
      {
        section: 'mail',
        key: 'allowUserToUserMail',
        title: bn ? 'ইউজার-টু-ইউজার মেইল পাঠানো' : 'Allow User-to-User Mail Sending',
        desc: bn ? 'বন্ধ করলে কেবল পড়া যাবে, নতুন মেইল/রিপ্লাই পাঠানো যাবে না।' : 'Allow composing & replying.',
      },
      {
        section: 'mail',
        key: 'allowMailAliases',
        title: bn ? 'অ্যালিয়াস মেইল এড্রেস (`@anomah.me`)' : 'Allow Privacy Mail Aliases',
        desc: bn ? 'ইউজারেরা অতিরিক্ত অ্যালিয়াস তৈরি করতে পারবে কি না।' : 'Let users create extra alias addresses.',
      },
      {
        section: 'mail',
        key: 'allowPrimaryMailChange',
        title: bn ? 'প্রাইমারি মেইল এড্রেস পরিবর্তন' : 'Allow Primary Address Change',
        desc: bn ? 'একবার নেওয়ার পর মূল @anomah.me এড্রেস বদলানো।' : 'Allow users to change primary handle.',
      },
      {
        section: 'mail',
        key: 'allowMailAttachments',
        title: bn ? 'মেইলে ছবি/ফাইল অ্যাটাচমেন্ট' : 'Allow Mail Image Attachments',
        desc: bn ? 'মেইলের সাথে ছবি অ্যাটাচ করা চালু/বন্ধ।' : 'Enable attachments inside mail compose.',
      },
      {
        section: 'mail',
        key: 'allowMailFromNonFriends',
        title: bn ? 'অচেনা ইউজারদের মেইল গ্রহণ' : 'Allow Mail From Non-Friends',
        desc: bn ? 'বন্ধ করলে কেবল গ্রহণকৃত ফ্রেন্ডরাই মেইল পাঠাতে পারবে।' : 'Restrict mails to accepted friends only when off.',
      },

      // 3. Chat & Calls
      {
        section: 'chat_calls',
        key: 'enableAudioCalls',
        title: bn ? 'অডিও কল ফিচার' : 'Audio Calls',
        desc: bn ? 'অফ করলে চ্যাট থেকে কল আইকন সরে যাবে।' : 'Show/hide voice call button.',
      },
      {
        section: 'chat_calls',
        key: 'enableVideoCalls',
        title: bn ? 'ভিডিও কল ফিচার' : 'Video Calls',
        desc: bn ? 'অফ করলে চ্যাট থেকে ভিডিও কল আইকন সরে যাবে।' : 'Show/hide video call button.',
      },
      {
        section: 'chat_calls',
        key: 'allowImageSharing',
        title: bn ? 'চ্যাটে ছবি পাঠানো' : 'Chat Image Sharing',
        desc: bn ? 'চ্যাটে ইমেজ আপলোড বাটন চালু/বন্ধ।' : 'Allow sending images in chats.',
      },
      {
        section: 'chat_calls',
        key: 'allowImageDownload',
        title: bn ? 'চ্যাট ও মেইলের ছবি ডাউনলোড' : 'Image & Media Download',
        desc: bn
          ? 'অফ করলে ইউজাররা চ্যাটের ছবি প্রিভিউ বা মেনু থেকে ডাউনলোড করতে পারবে না।'
          : 'Allow users to download/save shared images from chat & mail.',
      },
      {
        section: 'chat_calls',
        key: 'allowVoiceNotes',
        title: bn ? 'ভয়েস নোট রেকর্ডার' : 'Voice Note Recording',
        desc: bn ? 'মাইক্রোফোন ভয়েস মেসেজ চালু/বন্ধ।' : 'Allow sending voice recordings.',
      },
      {
        section: 'chat_calls',
        key: 'allowMessageEdit',
        title: bn ? 'মেসেজ এডিট সুবিধা' : 'Allow Message Editing',
        desc: bn ? 'পাঠানো মেসেজ এডিট করা যাবে কি না।' : 'Let users edit their sent messages.',
      },
      {
        section: 'chat_calls',
        key: 'allowMessageDelete',
        title: bn ? 'মেসেজ ডিলিট সুবিধা' : 'Allow Message Deletion',
        desc: bn ? 'নিজের মেসেজ মুছে ফেলা।' : 'Let users delete sent messages.',
      },
      {
        section: 'chat_calls',
        key: 'allowDeleteConversation',
        title: bn ? 'পুরো কনভার্সেশন ডিলিট' : 'Allow Delete Conversation',
        desc: bn ? 'ইনবক্স থেকে চ্যাট মুছে ফেলা।' : 'Allow deleting chat threads.',
      },
      {
        section: 'chat_calls',
        key: 'allowMessageReplies',
        title: bn ? 'মেসেজ রিপ্লাই (Quote Reply)' : 'Allow Message Replies',
        desc: bn ? 'নির্দিষ্ট মেসেজে রিপ্লাই দেওয়ার সুবিধা।' : 'Enable reply-to-message feature.',
      },
      {
        section: 'chat_calls',
        key: 'allowEmojiReactions',
        title: bn ? 'ইমোজি রিঅ্যাকশন' : 'Allow Emoji Reactions',
        desc: bn ? 'মেসেজে ইমোজি রিঅ্যাক্ট করা।' : 'Enable message emoji reactions.',
      },
      {
        section: 'chat_calls',
        key: 'allowCopyMessageText',
        title: bn ? 'মেসেজ টেক্সট কপি' : 'Allow Copy Message Text',
        desc: bn ? 'কন্টেক্সট মেনুতে Copy অপশন দেখানো।' : 'Allow copying message text.',
      },
      {
        section: 'chat_calls',
        key: 'allowMessageSeenInfo',
        title: bn ? 'Message Seen ও ইনফো ডিটেইলস' : 'Read Receipts & Message Info',
        desc: bn ? 'কে কখন দেখল তা প্রদর্শন।' : 'Show seen avatars and message info.',
      },
      {
        section: 'chat_calls',
        key: 'allowInAppSounds',
        title: bn ? 'ইন-অ্যাপ সাউন্ড ইফেক্ট' : 'In-App Audio Sounds',
        desc: bn ? 'মেসেজ পাঠানো/আসার সাউন্ড।' : 'Enable chat audio chime effects.',
      },
      {
        section: 'chat_calls',
        key: 'allowChatFilterTabs',
        title: bn ? 'চ্যাট ফিল্টার ট্যাব (All/Groups)' : 'Sidebar Filter Tabs',
        desc: bn ? 'চ্যাট লিস্টের ওপর ফিল্টার ট্যাব প্রদর্শন।' : 'Show All / Direct / Group tabs.',
      },

      // 4. Groups & Auth
      {
        section: 'groups_auth',
        key: 'allowGroupCreation',
        title: bn ? 'নতুন গ্রুপ তৈরি' : 'Allow Group Creation',
        desc: bn ? 'সাধারণ ইউজার গ্রুপ বানাতে পারবে কি না।' : 'Allow users to create new groups.',
      },
      {
        section: 'groups_auth',
        key: 'allowPublicGroups',
        title: bn ? 'পাবলিক গ্রুপ ও সার্চ' : 'Public Groups & Discovery',
        desc: bn ? 'পাবলিক গ্রুপ তৈরি ও ডিরেক্টরিতে খোঁজা।' : 'Enable public group discovery.',
      },
      {
        section: 'groups_auth',
        key: 'allowGroupJoinRequests',
        title: bn ? 'গ্রুপ জয়েন রিকোয়েস্ট' : 'Group Join Requests',
        desc: bn ? 'অ্যাপ্রুভাল-ভিত্তিক গ্রুপে রিকোয়েস্ট পাঠানো।' : 'Allow joining groups via approval requests.',
      },
      {
        section: 'groups_auth',
        key: 'allowGroupInfoEditing',
        title: bn ? 'গ্রুপের নাম ও তথ্য এডিট' : 'Allow Group Info Editing',
        desc: bn ? 'গ্রুপ অ্যাডমিন নাম, বিবরণ ও ছবি বদলাতে পারবে।' : 'Let group admins edit group metadata.',
      },
      {
        section: 'groups_auth',
        key: 'allowGroupAdminManagement',
        title: bn ? 'গ্রুপ অ্যাডমিন প্রোমোট/রিমুভ' : 'Group Admin Role Management',
        desc: bn ? 'সদস্যদের গ্রুপ অ্যাডমিন বানানো/সরানো।' : 'Allow promoting/demoting group admins.',
      },
      {
        section: 'groups_auth',
        key: 'allowPhoneDiscovery',
        title: bn ? 'ফোন নম্বর দিয়ে সার্চ' : 'Discover Users by Phone',
        desc: bn ? 'নম্বর দিয়ে একে অপরকে খুঁজে পাওয়া।' : 'Enable privacy-hashed phone search.',
      },
      {
        section: 'groups_auth',
        key: 'allowUsernameSearch',
        title: bn ? '@username দিয়ে সার্চ' : 'Search by @username',
        desc: bn ? 'ইউজারনেম সার্চ সক্রিয় রাখা।' : 'Enable @username lookup in New Chat.',
      },
      {
        section: 'groups_auth',
        key: 'requireFriendshipToChat',
        title: bn ? 'চ্যাটের আগে ফ্রেন্ড হওয়া আবশ্যিক' : 'Require Friendship Before Chat',
        desc: bn ? 'অন করলে অপরিচিত কেউ সরাসরি মেসেজ দিতে পারবে না।' : 'Block DMs until friend request is accepted.',
      },
      {
        section: 'groups_auth',
        key: 'allowUserBlocking',
        title: bn ? 'ইউজার ব্লক করার সুবিধা' : 'Allow Blocking Users',
        desc: bn ? 'ইউজার অন্য ইউজারকে ব্লক করতে পারবে কি না।' : 'Let users block/unblock contacts.',
      },
      {
        section: 'groups_auth',
        key: 'allowNewSignups',
        title: bn ? 'নতুন অ্যাকাউন্ট খোলা (Signup)' : 'Allow New Registrations',
        desc: bn ? 'বন্ধ করলে শুধু আগের ইউজাররাই লগইন করতে পারবে।' : 'Open or pause new user signups.',
      },
      {
        section: 'groups_auth',
        key: 'enableGoogleSignIn',
        title: bn ? 'Google দিয়ে সাইন-ইন' : 'Enable Google Sign-In',
        desc: bn ? 'লগইন স্ক্রিনে Google বাটন দেখানো।' : 'Show Google One-Tap / Popup Sign-In.',
      },
      {
        section: 'groups_auth',
        key: 'enableEmailPasswordSignIn',
        title: bn ? 'ইমেইল ও পাসওয়ার্ড লগইন' : 'Email & Password Sign-In',
        desc: bn ? 'স্ট্যান্ডার্ড ইমেইল/পাসওয়ার্ড ফর্ম চালু রাখা।' : 'Enable standard email/password auth.',
      },
      {
        section: 'groups_auth',
        key: 'allowQuickTapSavedAccounts',
        title: bn ? 'ডিভাইসে অ্যাকাউন্ট মনে রাখা (Quick-Tap)' : 'Quick-Tap Saved Accounts',
        desc: bn ? 'লগইন স্ক্রিনে আগের অ্যাকাউন্ট শর্টকাট।' : 'Allow saving account shortcuts on device.',
      },
      {
        section: 'groups_auth',
        key: 'allowProfileNameEdit',
        title: bn ? 'প্রোফাইলের নাম পরিবর্তন' : 'Allow Profile Name Edit',
        desc: bn ? 'ইউজার নিজে নাম বদলাতে পারবে কি না।' : 'Let users change display name.',
      },
      {
        section: 'groups_auth',
        key: 'allowAvatarUpload',
        title: bn ? 'প্রোফাইল ছবি আপলোড' : 'Allow Avatar Upload',
        desc: bn ? 'প্রোফাইল ছবি পরিবর্তন চালু/বন্ধ।' : 'Let users upload custom profile photos.',
      },
      {
        section: 'groups_auth',
        key: 'allowUsernameChange',
        title: bn ? '@username পরিবর্তন' : 'Allow @username Change',
        desc: bn ? 'প্রোফাইল থেকে ইউজারনেম পরিবর্তন।' : 'Let users edit their @username.',
      },
      {
        section: 'groups_auth',
        key: 'allowAboutBioEdit',
        title: bn ? 'প্রোফাইল About/Bio ফিল্ড' : 'Show & Edit Profile Bio',
        desc: bn ? 'প্রোফাইলের ব্যক্তিগত বায়ো দেখানো ও এডিট।' : 'Allow editing profile bio/status.',
      },
      {
        section: 'groups_auth',
        key: 'allowSelfAccountDeletion',
        title: bn ? 'নিজের অ্যাকাউন্ট ডিলিট অপশন' : 'Allow Self Account Deletion',
        desc: bn ? 'বন্ধ করলে ইউজার নিজে অ্যাকাউন্ট ডিলিট রিকোয়েস্ট দিতে পারবে না।' : 'Show/hide Delete Account danger zone.',
      },
      {
        section: 'groups_auth',
        key: 'allowUserReports',
        title: bn ? 'মেসেজ/ইউজার রিপোর্ট সিস্টেম' : 'Allow User & Message Reports',
        desc: bn ? 'অন্যকে রিপোর্ট করার বাটন চালু/বন্ধ।' : 'Let users submit abuse/spam reports.',
      },
      {
        section: 'groups_auth',
        key: 'forceAppLockPin',
        title: bn ? 'সবার জন্য অ্যাপ-লক পিন বাধ্যতামূলক' : 'Require App-Lock PIN',
        desc: bn ? 'সব ইউজারকে নিরাপত্তার জন্য পিন সেট করতে উৎসাহিত/বাধ্য করা।' : 'Encourage/require Quick App-Lock PIN.',
      },
      {
        section: 'groups_auth',
        key: 'allowPinDeviceApproval',
        title: bn ? 'পিন দিয়ে নতুন ডিভাইস অনুমোদন' : 'Allow PIN Device Approval',
        desc: bn ? 'পুরোনো ফোন ছাড়া পিন দিয়ে নতুন ডিভাইস আনলক।' : 'Allow approving new devices via PIN.',
      },

      // 5. Maintenance & Theme
      {
        section: 'maintenance',
        key: 'allowThemeSwitching',
        title: bn ? 'থিম পরিবর্তনের অনুমতি' : 'Allow Theme Switching',
        desc: bn ? 'বন্ধ করলে সবার অ্যাপে ডিফল্ট থিম থাকবে।' : 'Let users switch themes in Preferences.',
      },
      {
        section: 'maintenance',
        key: 'allowLanguageSwitching',
        title: bn ? 'ভাষা পরিবর্তনের অনুমতি (EN / বাংলা)' : 'Allow Language Switching',
        desc: bn ? 'ইংরেজি ও বাংলা ভাষা পরিবর্তন সুবিধা।' : 'Enable English/Bengali switcher.',
      },
      {
        section: 'maintenance',
        key: 'maintenanceMode',
        title: bn ? 'মেইনটেন্যান্স মোড (অ্যাডমিন ছাড়া সবাই লক)' : 'Maintenance Mode (Non-Admins Locked)',
        desc: bn
          ? 'অন করলে অ্যাডমিন বাদে সব সাধারণ ইউজার মেইনটেন্যান্স স্ক্রিন দেখবে।'
          : 'Locks regular users behind maintenance notice while Super Admin retains full access.',
      },
    ],
    [bn]
  );

  const queryNeedle = search.trim().toLowerCase();
  const visibleToggles = useMemo(() => {
    if (queryNeedle) {
      return booleanFields.filter(
        (f) =>
          f.title.toLowerCase().includes(queryNeedle) ||
          f.desc.toLowerCase().includes(queryNeedle) ||
          String(f.key).toLowerCase().includes(queryNeedle)
      );
    }
    return booleanFields.filter((f) => f.section === section);
  }, [booleanFields, section, queryNeedle]);

  const numericRow = (
    label: string,
    key: keyof PlatformFeatureConfig,
    min: number,
    max: number,
    hint?: string
  ) => (
    <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-white">{label}</div>
        {hint && <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>}
      </div>
      <input
        type="number"
        min={min}
        max={max}
        value={Number(draft[key] ?? 0)}
        onChange={(e) => setNum(key, e.target.value)}
        className="w-24 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-white text-center focus:outline-none focus:border-emerald-500 shrink-0"
      />
    </div>
  );

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header & Global Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <span>{bn ? 'প্রোগ্রাম ফিচার ও সূক্ষ্ম নিয়ন্ত্রণ' : 'Feature & Micro-Control Center'}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {bn
              ? 'যেকোনো ফিচার অন/অফ করলে তা রিয়েল-টাইমে অদৃশ্য হয়ে জায়গা অটো-অ্যাডজাস্ট হবে।'
              : 'Toggle any module or set fine limits; disabled UI icons vanish cleanly with automatic layout reflow.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleReset}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{bn ? 'ডিফল্ট রিসেট' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{bn ? 'সব সংরক্ষণ ও প্রয়োগ' : 'Save & Apply Live'}</span>
          </button>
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

      {/* Search + Clean Sub-Tabs */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
          {(
            [
              { id: 'modules' as const, label: bn ? 'মডিউল ও ন্যাভ' : 'Modules & Nav', icon: Sliders },
              { id: 'mail' as const, label: bn ? 'Anomah Mail' : 'Anomah Mail', icon: Mail },
              { id: 'chat_calls' as const, label: bn ? 'চ্যাট ও কল' : 'Chat & Calls', icon: MessageSquare },
              { id: 'groups_auth' as const, label: bn ? 'গ্রুপ ও লগইন' : 'Groups & Auth', icon: Users },
              { id: 'maintenance' as const, label: bn ? 'থিম ও মেইনটেন্যান্স' : 'Theme & Maint.', icon: Palette },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = !queryNeedle && section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSearch('');
                  setSection(t.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  active ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative md:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={bn ? 'সেটিংস খুঁজুন...' : 'Filter controls...'}
            className="w-full pl-8 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Switch Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleToggles.map((item) => {
          const checked = Boolean(draft[item.key]);
          return (
            <div
              key={String(item.key)}
              className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">{item.title}</div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => toggle(item.key)}
                className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer ${
                  checked ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 bg-white rounded-full shadow transition-transform ${
                    checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Numeric & Custom Limits per Section */}
      {!queryNeedle && section === 'mail' && (
        <div className="space-y-3 pt-2">
          <div className="text-xs font-bold text-slate-300">
            {bn ? 'মেইল কোটা ও রিজার্ভড হ্যান্ডেল' : 'Mail Quotas & Reserved Handles'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {numericRow(bn ? 'প্রতি ইউজারে সর্বোচ্চ অ্যালিয়াস সংখ্যা' : 'Max Aliases Per User', 'maxMailAliasesPerUser', 0, 10)}
            {numericRow(bn ? 'দৈনিক মেইল পাঠানোর সীমা (০ = আনলিমিটেড)' : 'Daily Mail Limit (0 = Unlimited)', 'dailyMailSendLimit', 0, 500)}
            {numericRow(bn ? 'সর্বোচ্চ অ্যাটাচমেন্ট সাইজ (MB)' : 'Max Attachment Size (MB)', 'maxMailAttachmentSizeMb', 1, 10)}
            {numericRow(bn ? 'মেইল বডির সর্বোচ্চ অক্ষর' : 'Max Mail Body Characters', 'maxMailBodyLength', 500, 20000)}
            {numericRow(bn ? 'Trash অটো-ডিলিট (দিন)' : 'Trash Auto-Purge (Days)', 'mailTrashAutoPurgeDays', 1, 90)}
          </div>
          <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
            <label className="text-xs font-semibold text-white block">
              {bn
                ? 'রিজার্ভড / নিষিদ্ধ মেইল নাম (কমা দিয়ে লিখুন)'
                : 'Reserved / Blocked Mail Handles (comma-separated)'}
            </label>
            <input
              type="text"
              value={reservedText}
              onChange={(e) => setReservedText(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      )}

      {!queryNeedle && section === 'chat_calls' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {numericRow(bn ? 'ভয়েস নোট সর্বোচ্চ সময় (সেকেন্ড)' : 'Max Voice Note Seconds', 'maxVoiceNoteSeconds', 15, 600)}
          {numericRow(bn ? 'মেসেজ এডিট সময়সীমা (মিনিট, ০=সর্বদা)' : 'Message Edit Window (Mins, 0=Always)', 'messageEditWindowMinutes', 0, 1440)}
          {numericRow(bn ? 'মেসেজের সর্বোচ্চ অক্ষর সীমা' : 'Max Characters Per Message', 'maxMessageLength', 200, 10000)}
          {numericRow(bn ? 'কলের সর্বোচ্চ সময় (মিনিট, ০=আনলিমিটেড)' : 'Max Call Duration (Mins, 0=Unlimited)', 'maxCallDurationMinutes', 0, 240)}
        </div>
      )}

      {!queryNeedle && section === 'groups_auth' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {numericRow(bn ? 'প্রতি গ্রুপে সর্বোচ্চ সদস্য' : 'Max Members Per Group', 'maxGroupMembers', 5, 500)}
          {numericRow(bn ? 'প্রতি ইউজার সর্বোচ্চ গ্রুপ' : 'Max Groups Owned Per User', 'maxGroupsPerUser', 1, 100)}
          {numericRow(bn ? 'একই নম্বরে সর্বোচ্চ অ্যাকাউন্ট' : 'Max Accounts Per Phone', 'maxAccountsPerPhone', 1, 10)}
          {numericRow(bn ? 'নম্বর বদলানোর কুলডাউন (দিন)' : 'Phone Change Cooldown (Days)', 'phoneChangeCooldownDays', 0, 90)}
          {numericRow(bn ? 'অ্যাকাউন্ট ডিলিট গ্রেস পিরিয়ড (দিন)' : 'Account Deletion Grace (Days)', 'accountDeleteGraceDays', 0, 30)}
          {numericRow(bn ? 'দৈনিক সর্বোচ্চ ফ্রেন্ড রিকোয়েস্ট' : 'Max Friend Requests / Day', 'maxFriendRequestsPerDay', 1, 200)}
          {numericRow(bn ? 'দৈনিক সর্বোচ্চ রিপোর্ট/টিকিট' : 'Max Reports / Day', 'dailyReportLimit', 1, 50)}
        </div>
      )}

      {!queryNeedle && section === 'maintenance' && (
        <div className="space-y-3 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  {bn ? 'ডিফল্ট থিম' : 'Default Theme'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {bn ? 'নতুন বা থিম-লকড ইউজারদের জন্য' : 'Used for default / locked theme'}
                </div>
              </div>
              <select
                value={draft.defaultTheme}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, defaultTheme: e.target.value as ThemeMode }))
                }
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none"
              >
                <option value="deep-slate">Deep Slate</option>
                <option value="minimal-light">Minimal Light</option>
                <option value="telegram-blue">Telegram Blue</option>
              </select>
            </div>
            {numericRow(
              bn ? 'সর্বনিম্ন বাধ্যতামূলক APK VersionCode (০=বন্ধ)' : 'Force Min APK VersionCode (0=Off)',
              'forceMinimumVersionCode',
              0,
              999999
            )}
          </div>

          <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-400" />
              <span>{bn ? 'মেইনটেন্যান্স নোটিশ বার্তা' : 'Maintenance Mode Messages'}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">English Notice</label>
                <textarea
                  rows={2}
                  value={draft.maintenanceMessageEn}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, maintenanceMessageEn: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">বাংলা নোটিশ</label>
                <textarea
                  rows={2}
                  value={draft.maintenanceMessageBn}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, maintenanceMessageBn: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
