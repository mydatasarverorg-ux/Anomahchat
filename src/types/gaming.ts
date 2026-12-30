import type { ComponentType } from 'react';
import type { Friendship, UserProfile } from './chat';

export type GameCategory =
  | 'board'
  | 'card'
  | 'trivia'
  | 'puzzle'
  | 'arcade'
  | 'strategy';

export type GameCatalogStatus =
  | 'active'
  | 'coming_soon'
  | 'maintenance'
  | 'disabled';

export interface GameCatalogItem {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  category: GameCategory;
  coverImageUrl?: string;
  accentColor: string;
  minPlayers: number;
  maxPlayers: number;
  supportsSoloBot: boolean;
  supportsSpectators: boolean;
  status: GameCatalogStatus;
  sortOrder: number;
  engineKey: string;
  rulesSummaryEn?: string;
  rulesSummaryBn?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type GameRoomVisibility = 'public' | 'friends' | 'private';

export type GameRoomStatus =
  | 'waiting'
  | 'starting'
  | 'playing'
  | 'paused'
  | 'finished'
  | 'cancelled';

export type GameTeamId = 'alpha' | 'bravo';

export type RoyaleTeamFormat = 'ffa' | 'squad_vs_bots' | 'team_vs_team';

export interface GamePlayerSeat {
  displayName: string;
  photoURL?: string;
  seat: number;
  team?: GameTeamId;
  outfitId?: string;
  gunSkin?: string;
  isReady: boolean;
  isHost: boolean;
  score: number;
  status: 'joined' | 'left' | 'disconnected';
  joinedAt: string;
}

export interface GameRoomSettings {
  isRanked: boolean;
  turnTimerSec: number;
  allowSpectators: boolean;
  royaleMode?: 'blitz' | 'tactics';
  royaleView?: '3d' | '2d';
  teamFormat?: RoyaleTeamFormat;
  mapId?: 'valley' | 'dunes' | 'harbor' | 'snow' | 'airfield' | 'caldera' | 'jungle';
  routeId?: 'random' | 'north' | 'center' | 'east' | 'west';
  botCount?: number;
  botDifficulty?: 'easy' | 'normal' | 'pro';
}

export interface GameRoomCodeIndex {
  code: string;
  roomId: string;
  gameId: string;
  hostUid: string;
  visibility: GameRoomVisibility;
  status: GameRoomStatus;
  updatedAt: string;
}

export interface GameRoom {
  id: string;
  roomCode: string;
  gameId: string;
  gameTitle: string;
  engineKey: string;
  hostUid: string;
  hostName: string;
  hostPhoto?: string;
  visibility: GameRoomVisibility;
  status: GameRoomStatus;
  minPlayers: number;
  maxPlayers: number;
  playerIds: string[];
  playerProfiles: Record<string, GamePlayerSeat>;
  invitedUids: string[];
  currentTurnUid?: string;
  winnerUid?: string;
  winnerName?: string;
  roundNumber: number;
  stateVersion: number;
  gameState: Record<string, unknown>;
  settings: GameRoomSettings;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export type GameInviteStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'cancelled';

export interface GameInvite {
  id: string;
  roomId: string;
  roomCode: string;
  gameId: string;
  gameTitle: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  recipientUid: string;
  recipientName: string;
  status: GameInviteStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface GameRoomMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  kind: 'chat' | 'system';
  createdAt: string;
}

export interface GameResultRecord {
  id: string;
  roomId: string;
  gameId: string;
  gameTitle: string;
  participantIds: string[];
  winnerUid?: string;
  winnerName?: string;
  scores: Record<string, number>;
  durationSec: number;
  completedAt: string;
}

export interface PlayerGameStats {
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  totalPoints: number;
  byGame: Record<string, { gameTitle: string; played: number; wins: number; bestScore: number }>;
}

/**
 * Standard contract passed to every future game plugin mounted inside GameArena.
 * New games only need to implement this interface and register in src/games/registry.ts.
 */
export interface GameEngineProps {
  room: GameRoom;
  currentUser: UserProfile;
  friendships: Friendship[];
  language: 'en' | 'bn';
  isHost: boolean;
  isSpectator: boolean;
  soundEnabled: boolean;
  /** True when the host arena CSS-rotates a portrait mobile viewport into 90deg landscape. */
  isCssRotated?: boolean;
  onCommitState: (params: {
    nextState: Record<string, unknown>;
    nextTurnUid?: string;
    nextRoundNumber?: number;
    scoreUpdates?: Record<string, number>;
  }) => Promise<void>;
  onPatchStateFields?: (fields: Record<string, unknown>) => Promise<void>;
  onFinishMatch: (params: {
    winnerUid?: string;
    winnerName?: string;
    finalScores?: Record<string, number>;
  }) => Promise<void>;
  onPauseToggle: (pause: boolean) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export interface GameEngineDefinition {
  engineKey: string;
  labelEn: string;
  labelBn: string;
  category: GameCategory;
  minPlayers: number;
  maxPlayers: number;
  supportsSoloBot: boolean;
  supportsSpectators: boolean;
  defaultStateFactory: (room: Pick<GameRoom, 'playerIds' | 'playerProfiles' | 'settings'>) => Record<string, unknown>;
  component: ComponentType<GameEngineProps>;
}
