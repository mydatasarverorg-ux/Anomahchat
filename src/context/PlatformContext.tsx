import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { isSuperAdmin } from '../services/adminService';
import {
  DEFAULT_ABOUT_CONFIG,
  DEFAULT_PLATFORM_FEATURE_CONFIG,
  applyCustomChatThemeOverlay,
  resolveEffectiveFeatures,
  subscribeToAboutConfig,
  subscribeToCustomThemes,
  subscribeToMailTemplates,
  subscribeToPlatformFeatureConfig,
} from '../services/platformConfigService';
import {
  DEFAULT_EVENT_UI_STUDIO_CONFIG,
  subscribeToEventUiStudioConfig,
} from '../services/eventStudioService';
import type {
  AboutConfig,
  CustomChatTheme,
  CustomMailTemplate,
  EventUiStudioConfig,
  PlatformFeatureConfig,
} from '../types/chat';

interface PlatformContextValue {
  rawFeatures: PlatformFeatureConfig;
  features: PlatformFeatureConfig;
  aboutConfig: AboutConfig;
  customThemes: CustomChatTheme[];
  activeCustomThemes: CustomChatTheme[];
  mailTemplates: CustomMailTemplate[];
  activeInboxMailThemes: CustomMailTemplate[];
  activeComposeMailTemplates: CustomMailTemplate[];
  eventUiStudio: EventUiStudioConfig;
}

const PlatformContext = createContext<PlatformContextValue>({
  rawFeatures: DEFAULT_PLATFORM_FEATURE_CONFIG,
  features: DEFAULT_PLATFORM_FEATURE_CONFIG,
  aboutConfig: DEFAULT_ABOUT_CONFIG,
  customThemes: [],
  activeCustomThemes: [],
  mailTemplates: [],
  activeInboxMailThemes: [],
  activeComposeMailTemplates: [],
  eventUiStudio: DEFAULT_EVENT_UI_STUDIO_CONFIG,
});

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const { user, firebaseUser, publicAuthFlags, theme } = useAuth();
  const [rawFeatures, setRawFeatures] = useState<PlatformFeatureConfig>(
    DEFAULT_PLATFORM_FEATURE_CONFIG
  );
  const [aboutConfig, setAboutConfig] = useState<AboutConfig>(DEFAULT_ABOUT_CONFIG);
  const [customThemes, setCustomThemes] = useState<CustomChatTheme[]>([]);
  const [mailTemplates, setMailTemplates] = useState<CustomMailTemplate[]>([]);
  const [eventUiStudio, setEventUiStudio] = useState<EventUiStudioConfig>(
    DEFAULT_EVENT_UI_STUDIO_CONFIG
  );

  useEffect(() => {
    if (!firebaseUser) {
      // Pre-login: merge publicAuthFlags safely onto defaults
      setRawFeatures({
        ...DEFAULT_PLATFORM_FEATURE_CONFIG,
        allowNewSignups: publicAuthFlags.allowNewSignups !== false,
        enableGoogleSignIn: publicAuthFlags.enableGoogleSignIn !== false,
        enableEmailPasswordSignIn: publicAuthFlags.enableEmailPasswordSignIn !== false,
        enablePwaInstallPrompt: publicAuthFlags.enablePwaInstallPrompt !== false,
        allowQuickTapSavedAccounts: publicAuthFlags.allowQuickTapSavedAccounts !== false,
        maxAccountsPerPhone:
          typeof publicAuthFlags.maxAccountsPerPhone === 'number'
            ? publicAuthFlags.maxAccountsPerPhone
            : DEFAULT_PLATFORM_FEATURE_CONFIG.maxAccountsPerPhone,
        allowLanguageSwitching: publicAuthFlags.allowLanguageSwitching !== false,
        defaultTheme:
          publicAuthFlags.defaultTheme || DEFAULT_PLATFORM_FEATURE_CONFIG.defaultTheme,
        allowPinDeviceApproval: publicAuthFlags.allowPinDeviceApproval !== false,
        maintenanceMode: publicAuthFlags.maintenanceMode === true,
        maintenanceMessageEn:
          publicAuthFlags.maintenanceMessageEn ||
          DEFAULT_PLATFORM_FEATURE_CONFIG.maintenanceMessageEn,
        maintenanceMessageBn:
          publicAuthFlags.maintenanceMessageBn ||
          DEFAULT_PLATFORM_FEATURE_CONFIG.maintenanceMessageBn,
      });
      setAboutConfig(DEFAULT_ABOUT_CONFIG);
      setCustomThemes([]);
      setMailTemplates([]);
      setEventUiStudio(DEFAULT_EVENT_UI_STUDIO_CONFIG);
      applyCustomChatThemeOverlay(null);
      return;
    }

    const activeOnly = !isSuperAdmin(firebaseUser.email);
    const unsubFeatures = subscribeToPlatformFeatureConfig(setRawFeatures);
    const unsubAbout = subscribeToAboutConfig(setAboutConfig);
    const unsubThemes = subscribeToCustomThemes(setCustomThemes, activeOnly);
    const unsubMailTpls = subscribeToMailTemplates(setMailTemplates, activeOnly);
    const unsubEventStudio = subscribeToEventUiStudioConfig(setEventUiStudio);

    return () => {
      unsubFeatures();
      unsubAbout();
      unsubThemes();
      unsubMailTpls();
      unsubEventStudio();
    };
  }, [
    firebaseUser?.uid,
    publicAuthFlags.allowNewSignups,
    publicAuthFlags.enableGoogleSignIn,
    publicAuthFlags.enableEmailPasswordSignIn,
    publicAuthFlags.enablePwaInstallPrompt,
    publicAuthFlags.allowQuickTapSavedAccounts,
    publicAuthFlags.maxAccountsPerPhone,
    publicAuthFlags.allowLanguageSwitching,
    publicAuthFlags.defaultTheme,
    publicAuthFlags.allowPinDeviceApproval,
    publicAuthFlags.maintenanceMode,
    publicAuthFlags.maintenanceMessageEn,
    publicAuthFlags.maintenanceMessageBn,
  ]);

  const features = useMemo(
    () => resolveEffectiveFeatures(rawFeatures, user),
    [rawFeatures, user]
  );

  const activeCustomThemes = useMemo(
    () => customThemes.filter((t) => t.isActive),
    [customThemes]
  );

  const activeInboxMailThemes = useMemo(
    () => mailTemplates.filter((t) => t.isActive && t.kind === 'inbox_theme'),
    [mailTemplates]
  );

  const activeComposeMailTemplates = useMemo(
    () => mailTemplates.filter((t) => t.isActive && t.kind === 'compose_template'),
    [mailTemplates]
  );

  // Apply user's selected custom theme and/or personal wallpaper overlay + sync light/dark baseMode
  useEffect(() => {
    const syncBaseAttribute = (mode: string, metaHex: string) => {
      document.documentElement.setAttribute('data-theme', mode);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', metaHex);
      }
    };

    if (!features.allowThemeSwitching) {
      const forcedTheme = features.defaultTheme || 'deep-slate';
      syncBaseAttribute(
        forcedTheme,
        forcedTheme === 'minimal-light'
          ? '#f8fafc'
          : forcedTheme === 'telegram-blue'
          ? '#0e1621'
          : '#0b1120'
      );
      applyCustomChatThemeOverlay(null, null, 0);
      return;
    }

    const selectedId = user?.customThemeId;
    const found = selectedId
      ? activeCustomThemes.find((t) => t.id === selectedId) || null
      : null;

    if (found) {
      const targetAttr = found.baseMode === 'light' ? 'minimal-light' : 'deep-slate';
      syncBaseAttribute(targetAttr, found.panelBg || (found.baseMode === 'light' ? '#f8fafc' : '#0b1120'));
    } else {
      syncBaseAttribute(
        theme,
        theme === 'minimal-light' ? '#f8fafc' : theme === 'telegram-blue' ? '#0e1621' : '#0b1120'
      );
    }

    applyCustomChatThemeOverlay(found, {
      url: user?.customWallpaperUrl || '',
      dim: typeof user?.customWallpaperDim === 'number' ? user.customWallpaperDim : 0,
      overlayColor: user?.customWallpaperOverlayColor || null,
      blur: typeof user?.customWallpaperBlur === 'number' ? user.customWallpaperBlur : 0,
      fit: user?.customWallpaperFit || 'cover',
    });
  }, [
    theme,
    user?.customThemeId,
    user?.customWallpaperUrl,
    user?.customWallpaperDim,
    user?.customWallpaperOverlayColor,
    user?.customWallpaperBlur,
    user?.customWallpaperFit,
    activeCustomThemes,
    features.allowThemeSwitching,
    features.defaultTheme,
  ]);

  const value = useMemo(
    () => ({
      rawFeatures,
      features,
      aboutConfig,
      customThemes,
      activeCustomThemes,
      mailTemplates,
      activeInboxMailThemes,
      activeComposeMailTemplates,
      eventUiStudio,
    }),
    [
      rawFeatures,
      features,
      aboutConfig,
      customThemes,
      activeCustomThemes,
      mailTemplates,
      activeInboxMailThemes,
      activeComposeMailTemplates,
      eventUiStudio,
    ]
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform() {
  return useContext(PlatformContext);
}
