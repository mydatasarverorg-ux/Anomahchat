import anomahRoyaleCover from '../assets/mini_royale_cover.jpg';
import type { GameCatalogItem, GameEngineDefinition } from '../types/gaming';
import { registerGameEngine } from './registry';
import {
  AnomahRoyaleGame,
  createInitialAnomahRoyaleState,
} from './anomahRoyale/AnomahRoyaleGame';
import { MiniRoyaleGame } from './miniRoyale/MiniRoyaleGame';
import { createInitialMiniRoyaleState } from './miniRoyale/types';
import { ZoneTacticsGame } from './zoneTactics/ZoneTacticsGame';
import { createInitialZoneTacticsState } from './zoneTactics/types';

export const ANOMAH_ROYALE_ENGINE: GameEngineDefinition = {
  engineKey: 'anomah_royale',
  labelEn: 'Anomah Royale',
  labelBn: 'অ্যানোমাহ রয়্যাল',
  category: 'arcade',
  minPlayers: 1,
  maxPlayers: 10,
  supportsSoloBot: true,
  supportsSpectators: true,
  defaultStateFactory: createInitialAnomahRoyaleState,
  component: AnomahRoyaleGame,
};

// Legacy aliases kept registered so any older rooms remain playable
export const MINI_ROYALE_LEGACY_ENGINE: GameEngineDefinition = {
  engineKey: 'mini_royale_2d',
  labelEn: 'Anomah Blitz (Legacy)',
  labelBn: 'অ্যানোমাহ ব্লিটজ (Legacy)',
  category: 'arcade',
  minPlayers: 1,
  maxPlayers: 6,
  supportsSoloBot: true,
  supportsSpectators: true,
  defaultStateFactory: createInitialMiniRoyaleState,
  component: MiniRoyaleGame,
};

export const ZONE_TACTICS_LEGACY_ENGINE: GameEngineDefinition = {
  engineKey: 'zone_tactics_br',
  labelEn: 'Anomah Tactics (Legacy)',
  labelBn: 'অ্যানোমাহ ট্যাকটিক্স (Legacy)',
  category: 'strategy',
  minPlayers: 1,
  maxPlayers: 6,
  supportsSoloBot: true,
  supportsSpectators: true,
  defaultStateFactory: createInitialZoneTacticsState,
  component: ZoneTacticsGame,
};

export const BUILT_IN_GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'anomah-royale',
    slug: 'anomah-royale',
    titleEn: 'Anomah Royale',
    titleBn: 'অ্যানোমাহ রয়্যাল',
    descriptionEn:
      'Expansive 3D landscape battle royale supporting Solo, Squad vs Bots, and 2-Team Battles (up to 5v5) across 4 biome maps and 5 drop routes.',
    descriptionBn:
      'বিশাল 3D ল্যান্ডস্কেপ ব্যাটল রয়্যাল—একা, স্কোয়াড বনাম বট অথবা ২ দল লড়াই (৫ বনাম ৫ পর্যন্ত)। ৪টি 3D ম্যাপ ও ৫টি ড্রপ রুটসহ।',
    category: 'arcade',
    coverImageUrl: anomahRoyaleCover,
    accentColor: '#10b981',
    minPlayers: 1,
    maxPlayers: 10,
    supportsSoloBot: true,
    supportsSpectators: true,
    status: 'active',
    sortOrder: 1,
    engineKey: 'anomah_royale',
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    updatedBy: 'system',
  },
];

let registeredOnce = false;

export function ensureBuiltInGamesRegistered(): void {
  if (registeredOnce) return;
  registerGameEngine(ANOMAH_ROYALE_ENGINE);
  registerGameEngine(MINI_ROYALE_LEGACY_ENGINE);
  registerGameEngine(ZONE_TACTICS_LEGACY_ENGINE);
  registeredOnce = true;
}

ensureBuiltInGamesRegistered();
