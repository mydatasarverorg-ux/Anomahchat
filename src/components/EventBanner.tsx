import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ExternalLink, Sparkles, X } from 'lucide-react';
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
  sanitizeHexColor,
  sanitizeHttpsUrl,
} from '../services/eventStudioService';
import type { EventBannerConfig, EventBannerPlacement } from '../types/chat';

interface EventBannerProps {
  placement: EventBannerPlacement;
  /** Optional override used inside Admin Event Studio live preview */
  previewBanner?: EventBannerConfig;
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

export function EventBanner({
  placement,
  previewBanner,
  isPreview = false,
  onPreviewClose,
}: EventBannerProps) {
  const { language } = useLanguage();
  const { eventUiStudio } = usePlatform();
  const bn = language === 'bn';

  const banner = previewBanner || eventUiStudio.banner;

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedCampaign, setDismissedCampaign] = useState<string | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [useDriveIframeFallback, setUseDriveIframeFallback] = useState(false);
  const confettiFiredForRef = useRef<string | null>(null);

  // Re-evaluate schedule window every 30s so banners start/end automatically
  useEffect(() => {
    if (isPreview) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [isPreview]);

  // Reset media error / fallback state if URL/type changes
  useEffect(() => {
    setMediaFailed(false);
    setUseDriveIframeFallback(false);
  }, [banner.mediaType, banner.mediaUrl]);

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
          (banner.mediaType !== 'none' && banner.mediaUrl)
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
  const safeMediaUrl = sanitizeBannerMediaUrl(banner.mediaUrl, banner.mediaType);
  const videoInfo =
    banner.mediaType === 'video' ? normalizeBannerVideoInput(banner.mediaUrl) : null;
  const mediaLayoutMode = banner.mediaLayoutMode === 'full_banner' ? 'full_banner' : 'compact';
  const bannerHeightPx = sanitizeBannerHeightPx(banner.bannerHeightPx, 56);
  const accentColor = sanitizeHexColor(banner.accentColor, '#10b981');
  const accentTextColor = getReadableTextColorForHex(accentColor);

  const handleDismiss = () => {
    if (isPreview) {
      onPreviewClose?.();
      return;
    }
    markBannerDismissedByUser(banner);
    setDismissedCampaign(banner.campaignId);
  };

  const renderVideoElement = (
    className: string,
    style?: React.CSSProperties,
    isBackdrop = false
  ) => {
    if (!videoInfo || !videoInfo.directUrl) return null;

    if (useDriveIframeFallback && videoInfo.isGoogleDrive && videoInfo.previewUrl) {
      return (
        <iframe
          src={videoInfo.previewUrl}
          title={title || 'Event video banner'}
          allow="autoplay; fullscreen"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="no-referrer"
          loading="lazy"
          className={`${className} border-0 ${isBackdrop ? 'pointer-events-none' : ''}`}
          style={style}
        />
      );
    }

    return (
      <video
        src={videoInfo.directUrl}
        autoPlay
        muted
        loop
        playsInline
        onError={() => {
          if (videoInfo.isGoogleDrive && videoInfo.previewUrl && !useDriveIframeFallback) {
            setUseDriveIframeFallback(true);
          } else {
            setMediaFailed(true);
          }
        }}
        className={`${className} object-cover bg-slate-950 ${isBackdrop ? 'pointer-events-none' : ''}`}
        style={style}
      />
    );
  };

  const renderMedia = (variant: 'strip' | 'sidebar' | 'popup') => {
    if (banner.mediaType === 'none' || !safeMediaUrl || mediaFailed) return null;

    if (banner.mediaType === 'video') {
      if (variant === 'strip') {
        const thumbH = Math.min(Math.max(bannerHeightPx - 16, 32), 110);
        const thumbW = Math.round(thumbH * 1.65);
        return renderVideoElement('rounded-lg shrink-0', {
          height: `${thumbH}px`,
          width: `${thumbW}px`,
        });
      }
      if (variant === 'sidebar') {
        return renderVideoElement('w-full rounded-xl', {
          height: `${Math.min(Math.max(bannerHeightPx, 64), 220)}px`,
        });
      }
      return renderVideoElement('w-full rounded-t-2xl', {
        height: `${Math.min(Math.max(bannerHeightPx, 100), 260)}px`,
      });
    }

    if (variant === 'strip') {
      const thumbH = Math.min(Math.max(bannerHeightPx - 16, 30), 110);
      const thumbW = Math.round(thumbH * 1.6);
      return (
        <img
          src={safeMediaUrl}
          alt={title || 'Event banner'}
          referrerPolicy="no-referrer"
          onError={() => setMediaFailed(true)}
          className="rounded-lg shrink-0 object-cover bg-slate-950"
          style={{ height: `${thumbH}px`, width: `${thumbW}px` }}
        />
      );
    }

    const blockHeight =
      variant === 'sidebar'
        ? Math.min(Math.max(bannerHeightPx, 64), 220)
        : Math.min(Math.max(bannerHeightPx, 100), 260);
    return (
      <img
        src={safeMediaUrl}
        alt={title || 'Event banner'}
        referrerPolicy="no-referrer"
        onError={() => setMediaFailed(true)}
        className={`w-full ${variant === 'sidebar' ? 'rounded-xl' : 'rounded-t-2xl'} object-cover bg-slate-950`}
        style={{ height: `${blockHeight}px` }}
      />
    );
  };

  if (placement === 'top_strip') {
    const isFullMediaStrip =
      mediaLayoutMode === 'full_banner' &&
      banner.mediaType !== 'none' &&
      Boolean(safeMediaUrl) &&
      !mediaFailed;

    if (isFullMediaStrip) {
      return (
        <div
          className="w-full relative overflow-hidden bg-slate-950 border-b border-slate-800 z-30 flex items-center justify-between gap-3 px-3.5 shadow-xs"
          style={{
            height: `${bannerHeightPx}px`,
            borderLeftWidth: '4px',
            borderLeftColor: accentColor,
          }}
        >
          {banner.mediaType === 'video' ? (
            renderVideoElement('absolute inset-0 w-full h-full', undefined, true)
          ) : (
            <img
              src={safeMediaUrl}
              alt={title || 'Event banner'}
              referrerPolicy="no-referrer"
              onError={() => setMediaFailed(true)}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-black/65 pointer-events-none" />

          <div className="relative z-10 min-w-0 flex-1 flex flex-col justify-center">
            {title && (
              <span className="font-bold text-white text-[13px] truncate drop-shadow-sm leading-tight">
                {title}
              </span>
            )}
            {message && (
              <span className="text-slate-100/95 text-[11px] truncate drop-shadow-sm mt-0.5 leading-tight">
                {message}
              </span>
            )}
          </div>

          <div className="relative z-10 flex items-center gap-2 shrink-0">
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
                className="p-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white transition cursor-pointer shrink-0"
                aria-label={bn ? 'বন্ধ করুন' : 'Dismiss banner'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      );
    }

    return (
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

        <div className="flex items-center gap-2 shrink-0">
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
    );
  }

  if (placement === 'sidebar_top') {
    return (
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
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      {cardContent}
    </div>
  );
}
