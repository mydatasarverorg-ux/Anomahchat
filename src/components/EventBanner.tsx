import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import {
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Tv,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import {
  getReadableTextColorForHex,
  isBannerDismissedByUser,
  isEventBannerActiveNow,
  markBannerDismissedByUser,
  normalizeBannerVideoInput,
  sanitizeBannerHeightPx,
  sanitizeBannerMediaUrl,
  sanitizeFocalPercent,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  sanitizeMediaZoom,
  sanitizeOverlayOpacity,
} from '../services/eventStudioService';
import type { EventBannerConfig, EventBannerPlacement } from '../types/chat';

interface EventBannerProps {
  placement: EventBannerPlacement;
  /** Optional override used inside Admin Event Studio live preview */
  previewBanner?: EventBannerConfig;
  /** Optional viewport override for Admin Studio Desktop / Mobile preview */
  previewViewport?: 'desktop' | 'mobile';
  /** Disables session/localStorage dismiss persistence in preview mode */
  isPreview?: boolean;
  onPreviewClose?: () => void;
}

export function triggerEventConfetti(accentColor?: string) {
  try {
    const accent = sanitizeHexColor(accentColor, '#10b981');
    confetti({
      particleCount: 65,
      spread: 68,
      origin: { y: 0.55 },
      colors: [accent, '#f59e0b', '#38bdf8', '#f43f5e', '#ffffff'],
      disableForReducedMotion: true,
    });
  } catch {
    // ignore confetti errors in restricted environments
  }
}

function useIsMobileViewport(override?: 'desktop' | 'mobile'): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (override) return override === 'mobile';
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (override) {
      setIsMobile(override === 'mobile');
      return;
    }
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, [override]);

  return override ? override === 'mobile' : isMobile;
}

interface SmartBannerVideoProps {
  rawUrl: string;
  title: string;
  className: string;
  style?: React.CSSProperties;
  isBackdrop?: boolean;
  onAllFailed?: () => void;
  onFallbackStateChange?: (usingIframe: boolean) => void;
}

/**
 * Plays direct MP4/WebM or Google Drive video links strictly MUTED in-line,
 * cycling through Google Drive direct stream candidates before falling back
 * to a sandboxed Google Drive preview iframe if direct streaming is blocked.
 */
function SmartBannerVideo({
  rawUrl,
  title,
  className,
  style,
  isBackdrop = false,
  onAllFailed,
  onFallbackStateChange,
}: SmartBannerVideoProps) {
  const videoInfo = useMemo(() => normalizeBannerVideoInput(rawUrl), [rawUrl]);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [useIframe, setUseIframe] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readyRef = useRef(false);

  useEffect(() => {
    setCandidateIdx(0);
    setUseIframe(false);
    readyRef.current = false;
    onFallbackStateChange?.(false);
  }, [rawUrl, onFallbackStateChange]);

  const activeSrc = videoInfo.streamCandidates[candidateIdx] || '';

  const enforceMuted = (el: HTMLVideoElement | null) => {
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    if (el.volume !== 0) {
      el.volume = 0;
    }
  };

  // Fallback timer specifically for Google Drive links that silently stall in WebView
  useEffect(() => {
    if (useIframe || !videoInfo.isGoogleDrive || !activeSrc) return;
    readyRef.current = false;
    const timer = window.setTimeout(() => {
      if (readyRef.current) return;
      if (candidateIdx + 1 < videoInfo.streamCandidates.length) {
        setCandidateIdx((prev) => prev + 1);
      } else if (videoInfo.previewUrl) {
        setUseIframe(true);
        onFallbackStateChange?.(true);
      }
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [activeSrc, candidateIdx, useIframe, videoInfo.isGoogleDrive, videoInfo.previewUrl, videoInfo.streamCandidates.length, onFallbackStateChange]);

  const handleVideoError = () => {
    if (candidateIdx + 1 < videoInfo.streamCandidates.length) {
      setCandidateIdx((prev) => prev + 1);
      return;
    }
    if (videoInfo.isGoogleDrive && videoInfo.previewUrl) {
      setUseIframe(true);
      onFallbackStateChange?.(true);
      return;
    }
    onAllFailed?.();
  };

  if (!videoInfo.directUrl) return null;

  if (useIframe && videoInfo.isGoogleDrive && videoInfo.previewUrl) {
    return (
      <iframe
        src={videoInfo.previewUrl}
        title={title || 'Event video banner'}
        allow="autoplay; fullscreen"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="no-referrer"
        loading="lazy"
        className={`${className} border-0 bg-slate-950 ${isBackdrop ? 'pointer-events-none' : ''}`}
        style={style}
      />
    );
  }

  return (
    <video
      ref={videoRef}
      key={activeSrc}
      src={activeSrc}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      onLoadedMetadata={(e) => {
        enforceMuted(e.currentTarget);
      }}
      onCanPlay={(e) => {
        readyRef.current = true;
        enforceMuted(e.currentTarget);
        const playPromise = e.currentTarget.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Autoplay blocked silently; still shows first frame cleanly
          });
        }
      }}
      onPlay={(e) => enforceMuted(e.currentTarget)}
      onVolumeChange={(e) => enforceMuted(e.currentTarget)}
      onError={handleVideoError}
      className={`${className} object-cover bg-slate-950 ${isBackdrop ? 'pointer-events-none' : ''}`}
      style={style}
    />
  );
}

export interface EventVideoTvModalProps {
  open: boolean;
  onClose: () => void;
  rawVideoUrl: string;
  title?: string;
  message?: string;
  accentColor?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  language?: string;
}

/**
 * In-app cinema / mini-TV player modal that opens when a user taps a banner video.
 * Always plays full uncropped video strictly MUTED inside the app.
 */
export function EventVideoTvModal({
  open,
  onClose,
  rawVideoUrl,
  title = '',
  message = '',
  accentColor = '#10b981',
  ctaLabel = '',
  ctaUrl = '',
  language = 'en',
}: EventVideoTvModalProps) {
  const bn = language === 'bn';
  const videoInfo = useMemo(() => normalizeBannerVideoInput(rawVideoUrl), [rawVideoUrl]);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [useIframe, setUseIframe] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readyRef = useRef(false);

  const safeAccent = sanitizeHexColor(accentColor, '#10b981');
  const accentTextColor = getReadableTextColorForHex(safeAccent);
  const safeCtaUrl = sanitizeHttpsUrl(ctaUrl, 500);

  useEffect(() => {
    if (!open) return;
    setCandidateIdx(0);
    setUseIframe(false);
    setVideoFailed(false);
    setIsPlaying(true);
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);
    readyRef.current = false;
  }, [open, rawVideoUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const activeSrc = videoInfo.streamCandidates[candidateIdx] || '';

  useEffect(() => {
    if (!open || useIframe || !videoInfo.isGoogleDrive || !activeSrc) return;
    readyRef.current = false;
    const timer = window.setTimeout(() => {
      if (readyRef.current) return;
      if (candidateIdx + 1 < videoInfo.streamCandidates.length) {
        setCandidateIdx((prev) => prev + 1);
      } else if (videoInfo.previewUrl) {
        setUseIframe(true);
      }
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [open, activeSrc, candidateIdx, useIframe, videoInfo.isGoogleDrive, videoInfo.previewUrl, videoInfo.streamCandidates.length]);

  if (!open || !videoInfo.directUrl) return null;

  const enforceMuted = (el: HTMLVideoElement | null) => {
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    if (el.volume !== 0) {
      el.volume = 0;
    }
  };

  const togglePlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    enforceMuted(el);
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleReplay = () => {
    const el = videoRef.current;
    if (!el) return;
    enforceMuted(el);
    el.currentTime = 0;
    el.play().catch(() => {});
    setIsPlaying(true);
  };

  const handleSeek = (val: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const nextTime = (Math.min(100, Math.max(0, val)) / 100) * el.duration;
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
    setProgress(val);
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleVideoError = () => {
    if (candidateIdx + 1 < videoInfo.streamCandidates.length) {
      setCandidateIdx((prev) => prev + 1);
      return;
    }
    if (videoInfo.isGoogleDrive && videoInfo.previewUrl) {
      setUseIframe(true);
      return;
    }
    setVideoFailed(true);
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title || (bn ? 'ইভেন্ট ভিডিও প্লেয়ার' : 'Event Video Player')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* TV Top Bezel */}
        <div
          className="h-1 w-full shrink-0"
          style={{ backgroundColor: safeAccent }}
        />
        <div className="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: safeAccent, color: accentTextColor }}
            >
              <Tv className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                {title || (bn ? 'ইভেন্ট ভিডিও' : 'Event Video')}
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                <VolumeX className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">
                  {useIframe
                    ? bn
                      ? 'অ্যাপের ভেতরে Google Drive প্লেয়ার চালু আছে'
                      : 'Playing inside app via Google Drive player'
                    : bn
                    ? 'অডিও ছাড়া (মিউট) মোডে চলছে'
                    : 'Playing muted (no audio)'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={bn ? 'বন্ধ করুন' : 'Close player'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Screen */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center shrink-0">
          {useIframe && videoInfo.isGoogleDrive && videoInfo.previewUrl ? (
            <iframe
              src={videoInfo.previewUrl}
              title={title || 'Event video player'}
              allow="autoplay; fullscreen"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-presentation"
              referrerPolicy="no-referrer"
              className="w-full h-full border-0 bg-black"
            />
          ) : videoFailed ? (
            <div className="p-6 text-center space-y-2">
              <Tv className="w-10 h-10 text-slate-500 mx-auto" />
              <p className="text-xs sm:text-sm text-slate-300">
                {bn
                  ? 'ভিডিওটি এখন লোড করা যাচ্ছে না। লিংকটি পাবলিক ("Anyone with the link → Viewer") আছে কি না দেখুন।'
                  : 'Unable to load this video right now. Verify the link is publicly viewable.'}
              </p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                key={activeSrc}
                src={activeSrc}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                onClick={togglePlayPause}
                onLoadedMetadata={(e) => {
                  enforceMuted(e.currentTarget);
                  setDuration(e.currentTarget.duration || 0);
                }}
                onCanPlay={(e) => {
                  readyRef.current = true;
                  enforceMuted(e.currentTarget);
                  e.currentTarget
                    .play()
                    .then(() => setIsPlaying(true))
                    .catch(() => setIsPlaying(false));
                }}
                onPlay={(e) => {
                  enforceMuted(e.currentTarget);
                  setIsPlaying(true);
                }}
                onPause={() => setIsPlaying(false)}
                onVolumeChange={(e) => enforceMuted(e.currentTarget)}
                onTimeUpdate={(e) => {
                  const el = e.currentTarget;
                  setCurrentTime(el.currentTime || 0);
                  if (el.duration > 0) {
                    setProgress((el.currentTime / el.duration) * 100);
                  }
                }}
                onError={handleVideoError}
                className="w-full h-full object-contain bg-black cursor-pointer"
              />

              {/* Subtle muted status tag */}
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 border border-white/10 text-white text-[10.5px] font-semibold inline-flex items-center gap-1.5 pointer-events-none">
                <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                <span>{bn ? 'মিউট' : 'MUTED'}</span>
              </div>

              {/* Center play button when paused */}
              {!isPlaying && (
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/65 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center transition cursor-pointer shadow-xl"
                  aria-label={bn ? 'চালু করুন' : 'Play'}
                >
                  <Play className="w-6 h-6 ml-0.5" />
                </button>
              )}

              {/* Slim TV Control Bar */}
              <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
                  aria-label={isPlaying ? (bn ? 'থামান' : 'Pause') : bn ? 'চালু করুন' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleReplay}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
                  aria-label={bn ? 'আবার চালু করুন' : 'Replay'}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={progress}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label={bn ? 'ভিডিও টাইমলাইন' : 'Video progress'}
                  className="flex-1 h-1 accent-emerald-400 cursor-pointer"
                />
                <span className="text-[10.5px] font-mono text-slate-200 tabular-nums shrink-0">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Details & CTA footer */}
        {(message || (safeCtaUrl && ctaLabel)) && (
          <div className="p-4 bg-slate-900 border-t border-slate-800 space-y-3 overflow-y-auto">
            {message && (
              <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed whitespace-pre-line">
                {message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {safeCtaUrl && ctaLabel && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition hover:opacity-90"
                  style={{ backgroundColor: safeAccent, color: accentTextColor }}
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
              >
                {bn ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalNode, document.body);
}

export function EventBanner({
  placement,
  previewBanner,
  previewViewport,
  isPreview = false,
  onPreviewClose,
}: EventBannerProps) {
  const { language } = useLanguage();
  const { eventUiStudio } = usePlatform();
  const bn = language === 'bn';
  const isMobile = useIsMobileViewport(previewViewport);

  const banner = previewBanner || eventUiStudio.banner;

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedCampaign, setDismissedCampaign] = useState<string | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [tvModalOpen, setTvModalOpen] = useState(false);
  const confettiFiredForRef = useRef<string | null>(null);

  // Re-evaluate schedule window every 30s so banners start/end automatically
  useEffect(() => {
    if (isPreview) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [isPreview]);

  const effectiveRawMediaUrl =
    isMobile && banner.mobileMediaUrl?.trim() ? banner.mobileMediaUrl : banner.mediaUrl;

  // Reset media error state if URL/type changes
  useEffect(() => {
    setMediaFailed(false);
  }, [banner.mediaType, effectiveRawMediaUrl]);

  // Reset local dismiss override when campaignId changes
  useEffect(() => {
    if (dismissedCampaign && dismissedCampaign !== banner.campaignId) {
      setDismissedCampaign(null);
    }
  }, [banner.campaignId, dismissedCampaign]);

  const matchesPlacement = banner.placement === placement;
  const activeNow = isPreview
    ? Boolean(
        banner.titleEn ||
          banner.titleBn ||
          banner.messageEn ||
          banner.messageBn ||
          (banner.mediaType !== 'none' && effectiveRawMediaUrl)
      )
    : isEventBannerActiveNow(banner, nowMs);

  const isDismissed = isPreview
    ? false
    : dismissedCampaign === banner.campaignId || isBannerDismissedByUser(banner);

  const shouldRender = matchesPlacement && activeNow && !isDismissed;

  // Trigger optional celebration confetti once per campaign session when popup opens
  useEffect(() => {
    if (
      !isPreview &&
      shouldRender &&
      placement === 'popup_modal' &&
      banner.showConfetti &&
      confettiFiredForRef.current !== banner.campaignId
    ) {
      confettiFiredForRef.current = banner.campaignId;
      triggerEventConfetti(banner.accentColor);
    }
  }, [isPreview, shouldRender, placement, banner.showConfetti, banner.campaignId, banner.accentColor]);

  if (!shouldRender) return null;

  const title = (bn ? banner.titleBn || banner.titleEn : banner.titleEn || banner.titleBn).trim();
  const message = (
    bn ? banner.messageBn || banner.messageEn : banner.messageEn || banner.messageBn
  ).trim();
  const ctaLabel = (
    bn ? banner.ctaLabelBn || banner.ctaLabelEn : banner.ctaLabelEn || banner.ctaLabelBn
  ).trim();
  const safeCtaUrl = sanitizeHttpsUrl(banner.ctaUrl, 500);
  const safeMediaUrl = sanitizeBannerMediaUrl(effectiveRawMediaUrl, banner.mediaType);

  const desktopLayoutMode = banner.mediaLayoutMode === 'full_banner' ? 'full_banner' : 'compact';
  const desktopHeightPx = sanitizeBannerHeightPx(banner.bannerHeightPx, 64, 360);
  const mediaLayoutMode = isMobile
    ? banner.mobileMediaLayoutMode === 'full_banner'
      ? 'full_banner'
      : banner.mobileMediaLayoutMode === 'compact'
      ? 'compact'
      : desktopLayoutMode
    : desktopLayoutMode;
  const bannerHeightPx = isMobile
    ? sanitizeBannerHeightPx(banner.mobileBannerHeightPx ?? Math.min(desktopHeightPx, 84), 56, 280)
    : desktopHeightPx;

  const focalX = sanitizeFocalPercent(banner.mediaFocalX, 50);
  const focalY = sanitizeFocalPercent(banner.mediaFocalY, 50);
  const mediaZoom = sanitizeMediaZoom(banner.mediaZoom, 1);
  const overlayOpacity = sanitizeOverlayOpacity(banner.overlayOpacity, 55);
  const textAlign =
    banner.textAlign === 'center' || banner.textAlign === 'right' ? banner.textAlign : 'left';
  const enableVideoPopup = banner.enableVideoPopup !== false;
  const canOpenTvModal =
    banner.mediaType === 'video' && Boolean(safeMediaUrl) && enableVideoPopup;

  const accentColor = sanitizeHexColor(banner.accentColor, '#10b981');
  const accentTextColor = getReadableTextColorForHex(accentColor);

  const framingStyle: React.CSSProperties = {
    objectPosition: `${focalX}% ${focalY}%`,
    transform: mediaZoom > 1 ? `scale(${mediaZoom})` : undefined,
    transformOrigin: `${focalX}% ${focalY}%`,
  };

  const handleDismiss = () => {
    if (isPreview) {
      onPreviewClose?.();
      return;
    }
    markBannerDismissedByUser(banner);
    setDismissedCampaign(banner.campaignId);
  };

  const openTvModal = () => {
    if (!canOpenTvModal) return;
    setTvModalOpen(true);
  };

  const tvModalElement = canOpenTvModal ? (
    <EventVideoTvModal
      open={tvModalOpen}
      onClose={() => setTvModalOpen(false)}
      rawVideoUrl={effectiveRawMediaUrl}
      title={title}
      message={message}
      accentColor={accentColor}
      ctaLabel={ctaLabel}
      ctaUrl={safeCtaUrl}
      language={language}
    />
  ) : null;

  const renderMedia = (variant: 'strip' | 'sidebar' | 'popup') => {
    if (banner.mediaType === 'none' || !safeMediaUrl || mediaFailed) return null;

    if (banner.mediaType === 'video') {
      if (variant === 'strip') {
        const thumbH = Math.min(Math.max(bannerHeightPx - 16, 34), 120);
        const thumbW = Math.round(thumbH * 1.65);
        return (
          <div
            className={`relative rounded-lg shrink-0 overflow-hidden bg-slate-950 ${
              canOpenTvModal ? 'cursor-pointer group' : ''
            }`}
            style={{ height: `${thumbH}px`, width: `${thumbW}px` }}
            onClick={canOpenTvModal ? openTvModal : undefined}
            role={canOpenTvModal ? 'button' : undefined}
            tabIndex={canOpenTvModal ? 0 : undefined}
            onKeyDown={
              canOpenTvModal
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTvModal();
                    }
                  }
                : undefined
            }
            aria-label={canOpenTvModal ? (bn ? 'বড় পর্দায় ভিডিও দেখুন' : 'Watch video') : undefined}
          >
            <SmartBannerVideo
              rawUrl={effectiveRawMediaUrl}
              title={title}
              className="w-full h-full"
              style={framingStyle}
              isBackdrop
              onAllFailed={() => setMediaFailed(true)}
            />
            {canOpenTvModal && (
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition flex items-center justify-center">
                <span className="w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center shadow">
                  <Play className="w-3 h-3 ml-0.5" />
                </span>
              </div>
            )}
          </div>
        );
      }

      const blockHeight =
        variant === 'sidebar'
          ? Math.min(Math.max(bannerHeightPx, 64), 260)
          : Math.min(Math.max(bannerHeightPx, 110), 300);

      return (
        <div
          className={`relative w-full overflow-hidden bg-slate-950 ${
            variant === 'sidebar' ? 'rounded-xl' : 'rounded-t-2xl'
          } ${canOpenTvModal ? 'cursor-pointer group' : ''}`}
          style={{ height: `${blockHeight}px` }}
          onClick={canOpenTvModal ? openTvModal : undefined}
          role={canOpenTvModal ? 'button' : undefined}
          tabIndex={canOpenTvModal ? 0 : undefined}
          onKeyDown={
            canOpenTvModal
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openTvModal();
                  }
                }
              : undefined
          }
          aria-label={canOpenTvModal ? (bn ? 'টিভি প্লেয়ারে দেখুন' : 'Open in TV player') : undefined}
        >
          <SmartBannerVideo
            rawUrl={effectiveRawMediaUrl}
            title={title}
            className="w-full h-full"
            style={framingStyle}
            isBackdrop
            onAllFailed={() => setMediaFailed(true)}
          />
          {canOpenTvModal && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openTvModal();
              }}
              className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/70 hover:bg-black/85 border border-white/15 text-white text-[10px] font-semibold inline-flex items-center gap-1 shadow transition cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span>{bn ? 'টিভি ভিউ' : 'Watch'}</span>
            </button>
          )}
        </div>
      );
    }

    if (variant === 'strip') {
      const thumbH = Math.min(Math.max(bannerHeightPx - 16, 32), 120);
      const thumbW = Math.round(thumbH * 1.6);
      return (
        <div
          className="rounded-lg shrink-0 overflow-hidden bg-slate-950"
          style={{ height: `${thumbH}px`, width: `${thumbW}px` }}
        >
          <img
            src={safeMediaUrl}
            alt={title || 'Event banner'}
            referrerPolicy="no-referrer"
            onError={() => setMediaFailed(true)}
            className="w-full h-full object-cover"
            style={framingStyle}
          />
        </div>
      );
    }

    const blockHeight =
      variant === 'sidebar'
        ? Math.min(Math.max(bannerHeightPx, 64), 260)
        : Math.min(Math.max(bannerHeightPx, 110), 300);
    return (
      <div
        className={`w-full overflow-hidden bg-slate-950 ${
          variant === 'sidebar' ? 'rounded-xl' : 'rounded-t-2xl'
        }`}
        style={{ height: `${blockHeight}px` }}
      >
        <img
          src={safeMediaUrl}
          alt={title || 'Event banner'}
          referrerPolicy="no-referrer"
          onError={() => setMediaFailed(true)}
          className="w-full h-full object-cover"
          style={framingStyle}
        />
      </div>
    );
  };

  if (placement === 'top_strip') {
    const isFullMediaStrip =
      mediaLayoutMode === 'full_banner' &&
      banner.mediaType !== 'none' &&
      Boolean(safeMediaUrl) &&
      !mediaFailed;

    if (isFullMediaStrip) {
      const alignClass =
        textAlign === 'center'
          ? 'items-center text-center'
          : textAlign === 'right'
          ? 'items-end text-right'
          : 'items-start text-left';
      const scrimAlpha = overlayOpacity / 100;

      return (
        <>
          <div
            className={`w-full relative overflow-hidden bg-slate-950 border-b border-slate-800 z-30 flex items-center justify-between gap-3 px-3.5 sm:px-5 shadow-xs ${
              canOpenTvModal ? 'cursor-pointer group' : ''
            }`}
            style={{
              height: `${bannerHeightPx}px`,
              borderLeftWidth: '4px',
              borderLeftColor: accentColor,
            }}
            onClick={canOpenTvModal ? openTvModal : undefined}
          >
            {banner.mediaType === 'video' ? (
              <SmartBannerVideo
                rawUrl={effectiveRawMediaUrl}
                title={title}
                className="absolute inset-0 w-full h-full"
                style={framingStyle}
                isBackdrop
                onAllFailed={() => setMediaFailed(true)}
              />
            ) : (
              <img
                src={safeMediaUrl}
                alt={title || 'Event banner'}
                referrerPolicy="no-referrer"
                onError={() => setMediaFailed(true)}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={framingStyle}
              />
            )}

            {/* Dynamic legibility scrim */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  textAlign === 'center'
                    ? `linear-gradient(180deg, rgba(2,6,23,${scrimAlpha * 0.75}) 0%, rgba(2,6,23,${scrimAlpha}) 50%, rgba(2,6,23,${scrimAlpha * 0.85}) 100%)`
                    : `linear-gradient(90deg, rgba(2,6,23,${scrimAlpha * 1.05}) 0%, rgba(2,6,23,${scrimAlpha * 0.55}) 55%, rgba(2,6,23,${scrimAlpha * 0.85}) 100%)`,
              }}
            />

            <div className={`relative z-10 min-w-0 flex-1 flex flex-col justify-center ${alignClass}`}>
              {title && (
                <span
                  className={`font-bold text-white drop-shadow-sm leading-tight truncate max-w-full ${
                    bannerHeightPx >= 130 ? 'text-base sm:text-xl' : 'text-[13px] sm:text-sm'
                  }`}
                >
                  {title}
                </span>
              )}
              {message && (
                <span
                  className={`text-slate-100/95 drop-shadow-sm mt-0.5 leading-snug max-w-2xl ${
                    bannerHeightPx >= 130
                      ? 'text-xs sm:text-[13px] line-clamp-2'
                      : 'text-[11px] truncate max-w-full'
                  }`}
                >
                  {message}
                </span>
              )}
            </div>

            <div
              className="relative z-10 flex items-center gap-1.5 sm:gap-2 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {canOpenTvModal && (
                <button
                  type="button"
                  onClick={openTvModal}
                  className="px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/85 border border-white/20 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 shadow-sm transition cursor-pointer whitespace-nowrap"
                  title={bn ? 'অ্যাপের ভেতরে বড় ভিডিও দেখুন' : 'Watch full muted video'}
                >
                  <Tv className="w-3 h-3" />
                  <span className="hidden sm:inline">{bn ? 'দেখুন' : 'Watch'}</span>
                </button>
              )}
              {safeCtaUrl && ctaLabel && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition hover:opacity-90 whitespace-nowrap shadow-sm"
                  style={{ backgroundColor: accentColor, color: accentTextColor }}
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {banner.dismissMode !== 'always' || isPreview ? (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition cursor-pointer shrink-0"
                  aria-label={bn ? 'বন্ধ করুন' : 'Dismiss banner'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          </div>
          {tvModalElement}
        </>
      );
    }

    return (
      <>
        <div
          className="w-full px-3.5 py-1.5 bg-slate-900 border-b border-slate-800 text-xs flex items-center justify-between gap-3 z-30 shadow-xs"
          style={{
            minHeight: `${bannerHeightPx}px`,
            borderLeftWidth: '4px',
            borderLeftColor: accentColor,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {renderMedia('strip') || (
              <span
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: accentColor, color: accentTextColor }}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </span>
            )}
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {title && (
                <span className="font-semibold text-white text-[12px] truncate max-w-[260px] sm:max-w-none">
                  {title}
                </span>
              )}
              {message && (
                <span className="text-slate-300 text-[11px] truncate max-w-[320px] sm:max-w-none">
                  {message}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canOpenTvModal && (
              <button
                type="button"
                onClick={openTvModal}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] font-semibold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
              >
                <Tv className="w-3 h-3" />
                <span className="hidden sm:inline">{bn ? 'দেখুন' : 'Watch'}</span>
              </button>
            )}
            {safeCtaUrl && ctaLabel && (
              <a
                href={safeCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition hover:opacity-90 whitespace-nowrap"
                style={{ backgroundColor: accentColor, color: accentTextColor }}
              >
                <span>{ctaLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {banner.dismissMode !== 'always' || isPreview ? (
              <button
                type="button"
                onClick={handleDismiss}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
                aria-label={bn ? 'বন্ধ করুন' : 'Dismiss banner'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>
        {tvModalElement}
      </>
    );
  }

  if (placement === 'sidebar_top') {
    return (
      <>
        <div
          className="mx-3 mt-2.5 mb-1 p-2.5 rounded-2xl bg-slate-800/70 border border-slate-700/70 space-y-2 relative"
          style={{ borderTopWidth: '3px', borderTopColor: accentColor }}
        >
          {(banner.dismissMode !== 'always' || isPreview) && (
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-2 right-2 p-1 rounded-lg bg-slate-900/80 text-slate-300 hover:text-white transition cursor-pointer z-10"
              aria-label={bn ? 'বন্ধ করুন' : 'Dismiss banner'}
            >
              <X className="w-3 h-3" />
            </button>
          )}

          {renderMedia('sidebar')}

          {(title || message || (safeCtaUrl && ctaLabel)) && (
            <div className="space-y-1.5 pr-4">
              {title && (
                <div className="text-[12.5px] font-bold text-white leading-snug">{title}</div>
              )}
              {message && (
                <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">{message}</p>
              )}
              {safeCtaUrl && ctaLabel && (
                <a
                  href={safeCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold mt-0.5 transition hover:opacity-90"
                  style={{ backgroundColor: accentColor, color: accentTextColor }}
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>
        {tvModalElement}
      </>
    );
  }

  // popup_modal placement
  const cardContent = (
    <div
      className={`w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden relative ${
        isPreview ? '' : 'animate-in zoom-in-95 fade-in duration-150'
      }`}
    >
      <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />

      {(banner.dismissMode !== 'always' || isPreview) && (
        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer z-10 border border-slate-700/60"
          aria-label={bn ? 'বন্ধ করুন' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {renderMedia('popup')}

      <div className="p-5 space-y-3">
        {!safeMediaUrl || mediaFailed ? (
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: accentColor, color: accentTextColor }}
          >
            <Sparkles className="w-5 h-5" />
          </div>
        ) : null}

        {title && <h3 className="text-base font-bold text-white leading-snug">{title}</h3>}
        {message && (
          <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed whitespace-pre-line">
            {message}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2">
          {safeCtaUrl && ctaLabel && (
            <a
              href={safeCtaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition hover:opacity-90"
              style={{ backgroundColor: accentColor, color: accentTextColor }}
            >
              <span>{ctaLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
          >
            {bn ? 'ঠিক আছে' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );

  if (isPreview) {
    return (
      <>
        {cardContent}
        {tvModalElement}
      </>
    );
  }

  return (
    <>
      <div
        className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        {cardContent}
      </div>
      {tvModalElement}
    </>
  );
}
