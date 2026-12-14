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
import type {
  AboutConfig,
  CustomChatTheme,
  CustomMailTemplate,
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
});

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const { user, firebaseUser, publicAuthFlags } = useAuth();
  const [rawFeatures, setRawFeatures] = useState<PlatformFeatureConfig>(
    DEFAULT_PLATFORM_FEATURE_CONFIG
  );
  const [aboutConfig, setAboutConfig] = useState<AboutConfig>(DEFAULT_ABOUT_CONFIG);
  const [customThemes, setCustomThemes] = useState<CustomChatTheme[]>([]);
  const [mailTemplates, setMailTemplates] = useState<CustomMailTemplate[]>([]);

  useEffect(() => {
    if (!firebaseUser) {
      // Pre-login: merge publicAuthFlags safely onto defaults
      setRawFeatures({
        ...DEFAULT_PLATFORM_FEATURE_CONFIG,
        allowNewSignups: publicAuthFlags.allowNewSignups !== false,
        enableGoogleSignIn: publicAuthFlags.enableGoogleSignIn !== false,
        enableEmailPasswordSignIn: publicAuthFlags.enableEmailPasswordSignIn !== false,
        enablePwaInstallPrompt: publicAuthFlags.enablePwaInstallPrompt !== false,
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
      applyCustomChatThemeOverlay(null);
      return;
    }

    const activeOnly = !isSuperAdmin(firebaseUser.email);
    const unsubFeatures = subscribeToPlatformFeatureConfig(setRawFeatures);
    const unsubAbout = subscribeToAboutConfig(setAboutConfig);
    const unsubThemes = subscribeToCustomThemes(setCustomThemes, activeOnly);
    const unsubMailTpls = subscribeToMailTemplates(setMailTemplates, activeOnly);

    return () => {
      unsubFeatures();
      unsubAbout();
      unsubThemes();
      unsubMailTpls();
    };
  }, [
    firebaseUser?.uid,
    publicAuthFlags.allowNewSignups,
    publicAuthFlags.enableGoogleSignIn,
    publicAuthFlags.enableEmailPasswordSignIn,
    publicAuthFlags.enablePwaInstallPrompt,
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

  // Apply user's selected custom theme overlay (if active & theme switching allowed)
  useEffect(() => {
    const selectedId = user?.customThemeId;
    if (!selectedId || !features.allowThemeSwitching) {
      applyCustomChatThemeOverlay(null);
      return;
    }
    const found = activeCustomThemes.find((t) => t.id === selectedId) || null;
    applyCustomChatThemeOverlay(found);
  }, [user?.customThemeId, activeCustomThemes, features.allowThemeSwitching]);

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
    ]
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform() {
  return useContext(PlatformContext);
}
