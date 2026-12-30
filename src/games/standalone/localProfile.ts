import type { UserProfile } from '../../types/chat';

export interface StandalonePlayerProfile {
  playerId: string;
  displayName: string;
  matches: number;
  wins: number;
  kills: number;
  bestScore: number;
}

const PROFILE_STORAGE_KEY = 'anomah_royale_standalone_profile_v1';

function createRandomPlayerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `roy_${Date.now().toString(36)}_${rand}`;
}

export function loadStandaloneProfile(): StandalonePlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StandalonePlayerProfile>;
      if (parsed && typeof parsed.playerId === 'string' && parsed.playerId) {
        return {
          playerId: parsed.playerId,
          displayName:
            typeof parsed.displayName === 'string' && parsed.displayName.trim()
              ? parsed.displayName.trim().slice(0, 24)
              : 'Survivor',
          matches: typeof parsed.matches === 'number' ? parsed.matches : 0,
          wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
          kills: typeof parsed.kills === 'number' ? parsed.kills : 0,
          bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
        };
      }
    }
  } catch {
    // Ignore storage parse failure
  }
  const fresh: StandalonePlayerProfile = {
    playerId: createRandomPlayerId(),
    displayName: `Survivor-${Math.floor(100 + Math.random() * 899)}`,
    matches: 0,
    wins: 0,
    kills: 0,
    bestScore: 0,
  };
  saveStandaloneProfile(fresh);
  return fresh;
}

export function saveStandaloneProfile(profile: StandalonePlayerProfile): StandalonePlayerProfile {
  const clean: StandalonePlayerProfile = {
    playerId: profile.playerId || createRandomPlayerId(),
    displayName: (profile.displayName || 'Survivor').trim().slice(0, 24) || 'Survivor',
    matches: Math.max(0, Math.round(profile.matches || 0)),
    wins: Math.max(0, Math.round(profile.wins || 0)),
    kills: Math.max(0, Math.round(profile.kills || 0)),
    bestScore: Math.max(0, Math.round(profile.bestScore || 0)),
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore quota failure
  }
  return clean;
}

export function recordStandaloneMatchStats(params: {
  won: boolean;
  kills: number;
  score: number;
}): StandalonePlayerProfile {
  const cur = loadStandaloneProfile();
  return saveStandaloneProfile({
    ...cur,
    matches: cur.matches + 1,
    wins: cur.wins + (params.won ? 1 : 0),
    kills: cur.kills + Math.max(0, Math.round(params.kills || 0)),
    bestScore: Math.max(cur.bestScore, Math.round(params.score || 0)),
  });
}

export function toGameUserProfile(p: StandalonePlayerProfile): UserProfile {
  const now = new Date().toISOString();
  return {
    userId: p.playerId,
    displayName: p.displayName,
    email: `${p.playerId}@local.anomah`,
    photoURL: '',
    isOnline: true,
    lastSeen: now,
    createdAt: now,
  };
}
