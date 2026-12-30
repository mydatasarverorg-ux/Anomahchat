import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { SUPER_ADMIN_EMAIL, logAdminAction } from './adminService';
import { getGameEngine } from '../games/registry';
import type { UserProfile } from '../types/chat';
import type {
  GameCatalogItem,
  GameCatalogStatus,
  GameCategory,
  GameInvite,
  GamePlayerSeat,
  GameResultRecord,
  GameRoom,
  GameRoomCodeIndex,
  GameRoomMessage,
  GameRoomSettings,
  GameRoomVisibility,
  GameTeamId,
  PlayerGameStats,
} from '../types/gaming';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_TTL_MS = 15 * 60 * 1000;

function assertVerifiedAdmin(): string {
  const cur = auth.currentUser;
  if (!cur || !cur.emailVerified || cur.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
    throw new Error('Verified Super Admin authentication required.');
  }
  return cur.email.trim().toLowerCase();
}

function sanitizeHexColor(val: unknown, fallback = '#10b981'): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeSafeHttpsUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString().slice(0, 500) : '';
  } catch {
    return '';
  }
}

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateRoomCode(): string {
  let code = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
  }
  return code;
}

export function isValidRoomCodeFormat(raw: string): boolean {
  return /^[A-Z0-9]{6}$/.test(raw.trim().toUpperCase());
}

function normalizeCategory(val: unknown): GameCategory {
  if (
    val === 'board' ||
    val === 'card' ||
    val === 'trivia' ||
    val === 'puzzle' ||
    val === 'arcade' ||
    val === 'strategy'
  ) {
    return val;
  }
  return 'board';
}

function normalizeCatalogStatus(val: unknown): GameCatalogStatus {
  if (val === 'active' || val === 'coming_soon' || val === 'maintenance' || val === 'disabled') {
    return val;
  }
  return 'coming_soon';
}

function normalizeCatalogItem(raw: Partial<GameCatalogItem> & { id: string }): GameCatalogItem {
  const nowIso = new Date().toISOString();
  const minPlayers = Math.max(1, Math.min(12, Math.round(Number(raw.minPlayers) || 2)));
  const maxPlayers = Math.max(minPlayers, Math.min(12, Math.round(Number(raw.maxPlayers) || 4)));
  const slug = String(raw.slug || raw.id)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  const engineKey = String(raw.engineKey || slug)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 64);
  const item: GameCatalogItem = {
    id: sanitizeId(raw.id, 'game'),
    slug: slug || 'game',
    titleEn: String(raw.titleEn || 'Untitled Game').trim().slice(0, 80),
    titleBn: String(raw.titleBn || raw.titleEn || 'নতুন গেম').trim().slice(0, 80),
    descriptionEn: String(raw.descriptionEn || '').trim().slice(0, 400),
    descriptionBn: String(raw.descriptionBn || raw.descriptionEn || '').trim().slice(0, 400),
    category: normalizeCategory(raw.category),
    accentColor: sanitizeHexColor(raw.accentColor, '#10b981'),
    minPlayers,
    maxPlayers,
    supportsSoloBot: Boolean(raw.supportsSoloBot),
    supportsSpectators: Boolean(raw.supportsSpectators),
    status: normalizeCatalogStatus(raw.status),
    sortOrder: Math.max(0, Math.min(999, Math.round(Number(raw.sortOrder) || 0))),
    engineKey: engineKey || 'custom_engine',
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso,
    updatedBy: typeof raw.updatedBy === 'string' && raw.updatedBy ? raw.updatedBy : SUPER_ADMIN_EMAIL,
  };
  const cover = sanitizeSafeHttpsUrl(raw.coverImageUrl);
  if (cover) item.coverImageUrl = cover;
  if (typeof raw.rulesSummaryEn === 'string' && raw.rulesSummaryEn.trim()) {
    item.rulesSummaryEn = raw.rulesSummaryEn.trim().slice(0, 600);
  }
  if (typeof raw.rulesSummaryBn === 'string' && raw.rulesSummaryBn.trim()) {
    item.rulesSummaryBn = raw.rulesSummaryBn.trim().slice(0, 600);
  }
  return item;
}

// ====================================================
// Game Catalog (Admin-managed extensible slots)
// ====================================================

export function subscribeToGameCatalog(
  callback: (items: GameCatalogItem[]) => void
): Unsubscribe {
  const q = query(collection(db, 'games'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => normalizeCatalogItem({ ...(d.data() as Partial<GameCatalogItem>), id: d.id }))
        .sort((a, b) => (a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.titleEn.localeCompare(b.titleEn)));
      callback(items);
    },
    (err) => {
      console.warn('Game catalog subscription notice:', err);
      callback([]);
    }
  );
}

export async function saveGameCatalogItem(
  input: Partial<GameCatalogItem> & { id?: string; titleEn: string; engineKey: string }
): Promise<GameCatalogItem> {
  const adminEmail = assertVerifiedAdmin();
  const nowIso = new Date().toISOString();
  const id = input.id
    ? sanitizeId(input.id, 'game')
    : sanitizeId(input.slug || input.engineKey || input.titleEn, 'game');
  const normalized = normalizeCatalogItem({
    ...input,
    id,
    createdAt: input.createdAt || nowIso,
    updatedAt: nowIso,
    updatedBy: adminEmail,
  });

  try {
    await setDoc(doc(db, 'games', normalized.id), normalized);
    await logAdminAction(
      'manage_game_catalog',
      `Saved game catalog item "${normalized.titleEn}" (engine=${normalized.engineKey}, status=${normalized.status})`,
      adminEmail,
      normalized.id,
      normalized.titleEn
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `games/${normalized.id}`);
    throw err;
  }
}

export async function deleteGameCatalogItem(gameId: string, titleEn?: string): Promise<void> {
  const adminEmail = assertVerifiedAdmin();
  try {
    await deleteDoc(doc(db, 'games', gameId));
    await logAdminAction(
      'manage_game_catalog',
      `Deleted game catalog item "${titleEn || gameId}"`,
      adminEmail,
      gameId,
      titleEn || gameId
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `games/${gameId}`);
    throw err;
  }
}

// ====================================================
// Game Rooms & Live Multiplayer State
// ====================================================

function buildSystemMessagePayload(roomId: string, text: string): GameRoomMessage {
  const id = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    roomId,
    senderUid: 'system',
    senderName: 'System',
    text: text.slice(0, 500),
    kind: 'system',
    createdAt: new Date().toISOString(),
  };
}

async function appendSystemRoomMessage(roomId: string, text: string): Promise<void> {
  const msg = buildSystemMessagePayload(roomId, text);
  try {
    await setDoc(doc(db, 'game_rooms', roomId, 'messages', msg.id), msg);
  } catch {
    // Non-critical notice log
  }
}

async function syncRoomCodeIndex(
  code: string,
  payload: Omit<GameRoomCodeIndex, 'code' | 'updatedAt'>
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const docData: GameRoomCodeIndex = {
    code: cleanCode,
    ...payload,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'game_room_codes', cleanCode), docData);
}

export function subscribeToPublicGameRooms(
  callback: (rooms: GameRoom[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'game_rooms'),
    where('visibility', '==', 'public'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => ({ ...(d.data() as GameRoom), id: d.id }))
        .filter((r) => r.status === 'waiting' || r.status === 'playing' || r.status === 'paused')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callback(rooms);
    },
    (err) => {
      console.warn('Public game rooms subscription notice:', err);
      callback([]);
    }
  );
}

export function subscribeToMyGameRooms(
  uid: string,
  callback: (rooms: GameRoom[]) => void
): Unsubscribe {
  if (!uid) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'game_rooms'),
    where('playerIds', 'array-contains', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => ({ ...(d.data() as GameRoom), id: d.id }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callback(rooms);
    },
    (err) => {
      console.warn('My game rooms subscription notice:', err);
      callback([]);
    }
  );
}

export function subscribeToAllGameRoomsForAdmin(
  callback: (rooms: GameRoom[]) => void
): Unsubscribe {
  const q = query(collection(db, 'game_rooms'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => ({ ...(d.data() as GameRoom), id: d.id }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callback(rooms);
    },
    (err) => {
      console.warn('Admin game rooms subscription notice:', err);
      callback([]);
    }
  );
}

export function subscribeToGameRoom(
  roomId: string,
  callback: (room: GameRoom | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'game_rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback({ ...(snap.data() as GameRoom), id: snap.id });
    },
    (err) => {
      console.warn('Game room subscription notice:', err);
      callback(null);
    }
  );
}

export async function createGameRoom(params: {
  host: UserProfile;
  game?: GameCatalogItem | null;
  customTitle?: string;
  engineKey?: string;
  visibility: GameRoomVisibility;
  minPlayers?: number;
  maxPlayers?: number;
  settings?: Partial<GameRoomSettings>;
}): Promise<GameRoom> {
  const nowIso = new Date().toISOString();
  const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Ensure unique 6-character room code
  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const existingCode = await getDoc(doc(db, 'game_room_codes', roomCode)).catch(() => null);
    if (!existingCode || !existingCode.exists()) break;
    roomCode = generateRoomCode();
  }

  const gameId = params.game?.id || 'open_lobby';
  const gameTitle = (
    params.customTitle?.trim() ||
    params.game?.titleEn ||
    'Multiplayer Lobby'
  ).slice(0, 80);
  const engineKey = (params.game?.engineKey || params.engineKey || 'lobby_sandbox')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 64);

  const minPlayers = Math.max(1, Math.min(12, Math.round(params.minPlayers ?? params.game?.minPlayers ?? 2)));
  const maxPlayers = Math.max(
    minPlayers,
    Math.min(12, Math.round(params.maxPlayers ?? params.game?.maxPlayers ?? 4))
  );

  const hostTeamFormat =
    params.settings?.teamFormat === 'squad_vs_bots' ||
    params.settings?.teamFormat === 'team_vs_team' ||
    params.settings?.teamFormat === 'ffa'
      ? params.settings.teamFormat
      : undefined;

  const hostSeat: GamePlayerSeat = {
    displayName: (params.host.displayName || 'Player').slice(0, 80),
    seat: 1,
    ...(hostTeamFormat && hostTeamFormat !== 'ffa' ? { team: 'alpha' as GameTeamId } : {}),
    isReady: true,
    isHost: true,
    score: 0,
    status: 'joined',
    joinedAt: nowIso,
  };
  if (params.host.photoURL && params.host.photoURL.length <= 2000 && /^https?:\/\//i.test(params.host.photoURL)) {
    hostSeat.photoURL = params.host.photoURL;
  }

  const settings: GameRoomSettings = {
    isRanked: Boolean(params.settings?.isRanked),
    turnTimerSec: Math.max(0, Math.min(300, Math.round(params.settings?.turnTimerSec ?? 0))),
    allowSpectators:
      params.settings?.allowSpectators !== undefined
        ? Boolean(params.settings.allowSpectators)
        : Boolean(params.game?.supportsSpectators),
  };
  if (params.settings?.royaleMode === 'blitz' || params.settings?.royaleMode === 'tactics') {
    settings.royaleMode = params.settings.royaleMode;
  }
  if (params.settings?.royaleView === '3d' || params.settings?.royaleView === '2d') {
    settings.royaleView = params.settings.royaleView;
  }
  if (hostTeamFormat) {
    settings.teamFormat = hostTeamFormat;
  }
  if (
    params.settings?.mapId === 'valley' ||
    params.settings?.mapId === 'dunes' ||
    params.settings?.mapId === 'harbor' ||
    params.settings?.mapId === 'snow' ||
    params.settings?.mapId === 'airfield' ||
    params.settings?.mapId === 'caldera' ||
    params.settings?.mapId === 'jungle'
  ) {
    settings.mapId = params.settings.mapId;
  }
  if (
    params.settings?.routeId === 'random' ||
    params.settings?.routeId === 'north' ||
    params.settings?.routeId === 'center' ||
    params.settings?.routeId === 'east' ||
    params.settings?.routeId === 'west'
  ) {
    settings.routeId = params.settings.routeId;
  }
  if (typeof params.settings?.botCount === 'number' && Number.isFinite(params.settings.botCount)) {
    settings.botCount = Math.max(0, Math.min(9, Math.round(params.settings.botCount)));
  }
  if (
    params.settings?.botDifficulty === 'easy' ||
    params.settings?.botDifficulty === 'normal' ||
    params.settings?.botDifficulty === 'pro'
  ) {
    settings.botDifficulty = params.settings.botDifficulty;
  }

  const room: GameRoom = {
    id: roomId,
    roomCode,
    gameId,
    gameTitle,
    engineKey,
    hostUid: params.host.userId,
    hostName: hostSeat.displayName,
    ...(hostSeat.photoURL ? { hostPhoto: hostSeat.photoURL } : {}),
    visibility: params.visibility,
    status: 'waiting',
    minPlayers,
    maxPlayers,
    playerIds: [params.host.userId],
    playerProfiles: { [params.host.userId]: hostSeat },
    invitedUids: [],
    roundNumber: 1,
    stateVersion: 1,
    gameState: {},
    settings,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'game_rooms', roomId), room);
    await syncRoomCodeIndex(roomCode, {
      roomId,
      gameId,
      hostUid: params.host.userId,
      visibility: params.visibility,
      status: 'waiting',
    });
    await appendSystemRoomMessage(roomId, `${hostSeat.displayName} created room #${roomCode}`);
    return room;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `game_rooms/${roomId}`);
    throw err;
  }
}

export async function resolveRoomByCode(rawCode: string): Promise<GameRoom | null> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!isValidRoomCodeFormat(cleanCode)) {
    throw new Error('Room code must be 6 letters or numbers.');
  }
  const idxSnap = await getDoc(doc(db, 'game_room_codes', cleanCode));
  if (!idxSnap.exists()) return null;
  const idx = idxSnap.data() as GameRoomCodeIndex;
  const roomSnap = await getDoc(doc(db, 'game_rooms', idx.roomId));
  if (!roomSnap.exists()) return null;
  return { ...(roomSnap.data() as GameRoom), id: roomSnap.id };
}

export async function joinGameRoom(roomId: string, user: UserProfile): Promise<GameRoom> {
  const roomRef = doc(db, 'game_rooms', roomId);
  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error('Room not found or has been closed.');
    }
    const room = { ...(snap.data() as GameRoom), id: snap.id };
    if (room.playerIds.includes(user.userId)) {
      return room;
    }
    if (room.status !== 'waiting') {
      throw new Error('This match has already started or ended.');
    }
    if (room.playerIds.length >= room.maxPlayers) {
      throw new Error('This room is already full.');
    }

    const usedSeats = new Set(Object.values(room.playerProfiles || {}).map((p) => p.seat));
    let nextSeat = 1;
    while (usedSeats.has(nextSeat) && nextSeat <= 24) nextSeat++;

    const nowIso = new Date().toISOString();
    let assignedTeam: GameTeamId | undefined;
    if (room.settings?.teamFormat === 'squad_vs_bots') {
      assignedTeam = 'alpha';
    } else if (room.settings?.teamFormat === 'team_vs_team') {
      const profiles = Object.values(room.playerProfiles || {});
      const alphaCount = profiles.filter((p) => (p.team || 'alpha') === 'alpha').length;
      const bravoCount = profiles.filter((p) => p.team === 'bravo').length;
      assignedTeam = alphaCount <= bravoCount ? 'alpha' : 'bravo';
    }

    const newSeat: GamePlayerSeat = {
      displayName: (user.displayName || 'Player').slice(0, 80),
      seat: nextSeat,
      ...(assignedTeam ? { team: assignedTeam } : {}),
      isReady: false,
      isHost: false,
      score: 0,
      status: 'joined',
      joinedAt: nowIso,
    };
    if (user.photoURL && user.photoURL.length <= 2000 && /^https?:\/\//i.test(user.photoURL)) {
      newSeat.photoURL = user.photoURL;
    }

    const nextPlayerIds = [...room.playerIds, user.userId];
    const nextProfiles = {
      ...room.playerProfiles,
      [user.userId]: newSeat,
    };
    await updateDoc(roomRef, {
      playerIds: nextPlayerIds,
      playerProfiles: nextProfiles,
      updatedAt: nowIso,
    });
    await appendSystemRoomMessage(roomId, `${newSeat.displayName} joined the room.`);
    return {
      ...room,
      playerIds: nextPlayerIds,
      playerProfiles: nextProfiles,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_rooms/${roomId}`);
    throw err;
  }
}

export async function leaveGameRoom(room: GameRoom, user: UserProfile): Promise<void> {
  if (room.status === 'finished' || room.status === 'cancelled') {
    return;
  }
  const roomRef = doc(db, 'game_rooms', room.id);
  const nowIso = new Date().toISOString();
  try {
    if (room.hostUid === user.userId && room.status === 'waiting' && room.playerIds.length <= 1) {
      await deleteDoc(doc(db, 'game_room_codes', room.roomCode)).catch(() => {});
      await deleteDoc(roomRef);
      return;
    }
    if (room.hostUid === user.userId) {
      await appendSystemRoomMessage(room.id, `${user.displayName} closed the room.`);
      await updateDoc(roomRef, {
        status: 'cancelled',
        finishedAt: nowIso,
        updatedAt: nowIso,
      });
      await syncRoomCodeIndex(room.roomCode, {
        roomId: room.id,
        gameId: room.gameId,
        hostUid: room.hostUid,
        visibility: room.visibility,
        status: 'cancelled',
      }).catch(() => {});
      return;
    }

    await appendSystemRoomMessage(room.id, `${user.displayName} left the room.`);
    const nextPlayerIds = room.playerIds.filter((id) => id !== user.userId);
    const nextProfiles = { ...room.playerProfiles };
    if (room.status === 'waiting') {
      delete nextProfiles[user.userId];
    } else if (nextProfiles[user.userId]) {
      nextProfiles[user.userId] = {
        ...nextProfiles[user.userId],
        status: 'left',
        isReady: false,
      };
    }

    await updateDoc(roomRef, {
      playerIds: nextPlayerIds,
      playerProfiles: nextProfiles,
      updatedAt: nowIso,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_rooms/${room.id}`);
    throw err;
  }
}

export async function toggleGamePlayerReady(
  room: GameRoom,
  uid: string,
  nextReady: boolean
): Promise<void> {
  const existing = room.playerProfiles[uid];
  if (!existing || room.status !== 'waiting') return;
  const nowIso = new Date().toISOString();
  const nextProfiles = {
    ...room.playerProfiles,
    [uid]: {
      ...existing,
      isReady: nextReady,
    },
  };
  await updateDoc(doc(db, 'game_rooms', room.id), {
    playerProfiles: nextProfiles,
    updatedAt: nowIso,
  });
}

export async function switchGamePlayerTeam(
  room: GameRoom,
  targetUid: string,
  nextTeam: GameTeamId
): Promise<void> {
  const existing = room.playerProfiles[targetUid];
  if (!existing || room.status !== 'waiting') return;
  if (existing.team === nextTeam) return;
  const nowIso = new Date().toISOString();
  const nextProfiles = {
    ...room.playerProfiles,
    [targetUid]: {
      ...existing,
      team: nextTeam,
    },
  };
  await updateDoc(doc(db, 'game_rooms', room.id), {
    playerProfiles: nextProfiles,
    updatedAt: nowIso,
  });
}

export async function updateGamePlayerLoadout(
  room: GameRoom,
  uid: string,
  outfitId: string,
  gunSkin: string
): Promise<void> {
  const existing = room.playerProfiles[uid];
  if (!existing || room.status !== 'waiting') return;
  const nowIso = new Date().toISOString();
  const nextProfiles = {
    ...room.playerProfiles,
    [uid]: {
      ...existing,
      outfitId: outfitId.slice(0, 32),
      gunSkin: gunSkin.slice(0, 32),
    },
  };
  await updateDoc(doc(db, 'game_rooms', room.id), {
    playerProfiles: nextProfiles,
    updatedAt: nowIso,
  });
}

export async function updateGameRoomLobbySettings(
  room: GameRoom,
  patch: Partial<GameRoomSettings>
): Promise<void> {
  if (room.status !== 'waiting') return;
  const nowIso = new Date().toISOString();
  const nextSettings: GameRoomSettings = {
    ...room.settings,
    ...patch,
  };
  await updateDoc(doc(db, 'game_rooms', room.id), {
    settings: nextSettings,
    updatedAt: nowIso,
  });
}

export async function kickGamePlayer(room: GameRoom, targetUid: string): Promise<void> {
  if (targetUid === room.hostUid) return;
  const targetName = room.playerProfiles[targetUid]?.displayName || 'Player';
  const nowIso = new Date().toISOString();
  const nextPlayerIds = room.playerIds.filter((id) => id !== targetUid);
  const nextProfiles = { ...room.playerProfiles };
  delete nextProfiles[targetUid];
  await updateDoc(doc(db, 'game_rooms', room.id), {
    playerIds: nextPlayerIds,
    playerProfiles: nextProfiles,
    updatedAt: nowIso,
  });
  await appendSystemRoomMessage(room.id, `${targetName} was removed by host.`);
}

export async function startGameMatch(room: GameRoom): Promise<void> {
  const nowIso = new Date().toISOString();
  const engine = getGameEngine(room.engineKey);
  const initialState = engine
    ? engine.defaultStateFactory({
        playerIds: room.playerIds,
        playerProfiles: room.playerProfiles,
        settings: room.settings,
      })
    : {};

  await updateDoc(doc(db, 'game_rooms', room.id), {
    status: 'playing',
    startedAt: nowIso,
    updatedAt: nowIso,
    currentTurnUid: room.playerIds[0] || room.hostUid,
    roundNumber: 1,
    stateVersion: (room.stateVersion || 1) + 1,
    gameState: initialState,
  });
  await syncRoomCodeIndex(room.roomCode, {
    roomId: room.id,
    gameId: room.gameId,
    hostUid: room.hostUid,
    visibility: room.visibility,
    status: 'playing',
  }).catch(() => {});
  await appendSystemRoomMessage(room.id, 'Match started.');
}

export async function pauseOrResumeGameMatch(room: GameRoom, pause: boolean): Promise<void> {
  const nextStatus = pause ? 'paused' : 'playing';
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'game_rooms', room.id), {
    status: nextStatus,
    updatedAt: nowIso,
  });
  await appendSystemRoomMessage(room.id, pause ? 'Match paused by host.' : 'Match resumed.');
}

export async function commitGameEngineState(
  room: GameRoom,
  params: {
    nextState: Record<string, unknown>;
    nextTurnUid?: string;
    nextRoundNumber?: number;
    scoreUpdates?: Record<string, number>;
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const nextProfiles = { ...room.playerProfiles };
  if (params.scoreUpdates) {
    for (const [uid, score] of Object.entries(params.scoreUpdates)) {
      if (nextProfiles[uid]) {
        nextProfiles[uid] = {
          ...nextProfiles[uid],
          score: Number.isFinite(score) ? Math.round(score) : nextProfiles[uid].score,
        };
      }
    }
  }

  const updatePayload: Record<string, unknown> = {
    gameState: params.nextState,
    stateVersion: (room.stateVersion || 1) + 1,
    playerProfiles: nextProfiles,
    updatedAt: nowIso,
  };
  if (params.nextTurnUid !== undefined) {
    updatePayload.currentTurnUid = params.nextTurnUid;
  }
  if (typeof params.nextRoundNumber === 'number' && params.nextRoundNumber >= 1) {
    updatePayload.roundNumber = Math.round(params.nextRoundNumber);
  }
  await updateDoc(doc(db, 'game_rooms', room.id), updatePayload);
}

/**
 * Lightweight dot-path patch helper so multiple players in real-time games
 * (such as Mini Royale 2D) can update their own slice of gameState without
 * overwriting each other's positions.
 */
export async function patchGameEngineFields(
  roomId: string,
  stateVersion: number,
  dotFields: Record<string, unknown>
): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'game_rooms', roomId), {
    ...dotFields,
    stateVersion: Math.max(1, (stateVersion || 1) + 1),
    updatedAt: nowIso,
  });
}

export async function finishGameMatch(
  room: GameRoom,
  params: {
    winnerUid?: string;
    winnerName?: string;
    finalScores?: Record<string, number>;
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  const nextProfiles = { ...room.playerProfiles };
  const scores: Record<string, number> = {};
  for (const uid of room.playerIds) {
    const updatedScore =
      params.finalScores && typeof params.finalScores[uid] === 'number'
        ? Math.round(params.finalScores[uid])
        : nextProfiles[uid]?.score || 0;
    scores[uid] = updatedScore;
    if (nextProfiles[uid]) {
      nextProfiles[uid] = { ...nextProfiles[uid], score: updatedScore };
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: 'finished',
    playerProfiles: nextProfiles,
    finishedAt: nowIso,
    updatedAt: nowIso,
  };
  if (params.winnerUid) {
    updatePayload.winnerUid = params.winnerUid;
    updatePayload.winnerName = (
      params.winnerName ||
      nextProfiles[params.winnerUid]?.displayName ||
      'Winner'
    ).slice(0, 80);
  }

  await updateDoc(doc(db, 'game_rooms', room.id), updatePayload);
  await syncRoomCodeIndex(room.roomCode, {
    roomId: room.id,
    gameId: room.gameId,
    hostUid: room.hostUid,
    visibility: room.visibility,
    status: 'finished',
  }).catch(() => {});

  const startedMs = room.startedAt ? Date.parse(room.startedAt) : Date.parse(room.createdAt);
  const durationSec = Math.max(0, Math.round((Date.now() - (Number.isFinite(startedMs) ? startedMs : Date.now())) / 1000));
  const recordId = `hist_${room.id}`;
  const historyPayload: GameResultRecord = {
    id: recordId,
    roomId: room.id,
    gameId: room.gameId,
    gameTitle: room.gameTitle,
    participantIds: room.playerIds,
    scores,
    durationSec,
    completedAt: nowIso,
    ...(params.winnerUid ? { winnerUid: params.winnerUid } : {}),
    ...(updatePayload.winnerName ? { winnerName: String(updatePayload.winnerName) } : {}),
  };
  await setDoc(doc(db, 'game_history', recordId), historyPayload).catch((err) => {
    console.warn('Could not write game history record:', err);
  });
  await appendSystemRoomMessage(
    room.id,
    params.winnerName ? `Match finished · Winner: ${params.winnerName}` : 'Match finished.'
  );
}

export async function deleteGameRoomByAdmin(room: GameRoom): Promise<void> {
  const adminEmail = assertVerifiedAdmin();
  try {
    await deleteDoc(doc(db, 'game_room_codes', room.roomCode)).catch(() => {});
    await deleteDoc(doc(db, 'game_rooms', room.id));
    await logAdminAction(
      'moderate_game_room',
      `Closed/deleted game room #${room.roomCode} (${room.gameTitle})`,
      adminEmail,
      room.id,
      room.gameTitle
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `game_rooms/${room.id}`);
    throw err;
  }
}

// ====================================================
// Room Live Chat
// ====================================================

export function subscribeToGameRoomMessages(
  roomId: string,
  callback: (messages: GameRoomMessage[]) => void
): Unsubscribe {
  const q = query(collection(db, 'game_rooms', roomId, 'messages'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as GameRoomMessage), id: d.id }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      callback(list);
    },
    (err) => {
      console.warn('Room chat subscription notice:', err);
      callback([]);
    }
  );
}

export async function sendGameRoomMessage(
  roomId: string,
  sender: UserProfile,
  rawText: string
): Promise<void> {
  const text = rawText.trim().slice(0, 500);
  if (!text) return;
  const id = `gmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const msg: GameRoomMessage = {
    id,
    roomId,
    senderUid: sender.userId,
    senderName: (sender.displayName || 'Player').slice(0, 80),
    text,
    kind: 'chat',
    createdAt: new Date().toISOString(),
  };
  if (sender.photoURL && sender.photoURL.length <= 2000 && /^https?:\/\//i.test(sender.photoURL)) {
    msg.senderPhoto = sender.photoURL;
  }
  await setDoc(doc(db, 'game_rooms', roomId, 'messages', id), msg);
}

// ====================================================
// Direct Friend Game Invitations
// ====================================================

export function subscribeToMyGameInvites(
  uid: string,
  callback: (invites: GameInvite[]) => void
): Unsubscribe {
  if (!uid) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'game_invites'),
    where('recipientUid', '==', uid),
    where('status', '==', 'pending'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const invites = snap.docs
        .map((d) => ({ ...(d.data() as GameInvite), id: d.id }))
        .filter((inv) => {
          const exp = Date.parse(inv.expiresAt);
          return !Number.isFinite(exp) || exp > nowMs;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(invites);
    },
    (err) => {
      console.warn('Game invites subscription notice:', err);
      callback([]);
    }
  );
}

export async function sendGameInvite(params: {
  room: GameRoom;
  sender: UserProfile;
  recipientUid: string;
  recipientName: string;
}): Promise<GameInvite> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + INVITE_TTL_MS).toISOString();
  const id = `ginv_${params.room.id}_${params.recipientUid}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

  const invite: GameInvite = {
    id,
    roomId: params.room.id,
    roomCode: params.room.roomCode,
    gameId: params.room.gameId,
    gameTitle: params.room.gameTitle,
    senderUid: params.sender.userId,
    senderName: (params.sender.displayName || 'Player').slice(0, 80),
    recipientUid: params.recipientUid,
    recipientName: (params.recipientName || 'Friend').slice(0, 80),
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt,
  };
  if (
    params.sender.photoURL &&
    params.sender.photoURL.length <= 2000 &&
    /^https?:\/\//i.test(params.sender.photoURL)
  ) {
    invite.senderPhoto = params.sender.photoURL;
  }

  // Record recipient in room's invitedUids so friends/private room security allows entry
  if (!params.room.invitedUids.includes(params.recipientUid) && params.room.invitedUids.length < 20) {
    const nextInvited = [...params.room.invitedUids, params.recipientUid];
    await updateDoc(doc(db, 'game_rooms', params.room.id), {
      invitedUids: nextInvited,
      updatedAt: nowIso,
    });
  }

  await setDoc(doc(db, 'game_invites', id), invite);
  return invite;
}

export async function respondToGameInvite(
  invite: GameInvite,
  action: 'accepted' | 'declined',
  user: UserProfile
): Promise<GameRoom | null> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'game_invites', invite.id), {
    status: action,
    updatedAt: nowIso,
  });
  if (action === 'accepted') {
    return joinGameRoom(invite.roomId, user);
  }
  return null;
}

export async function cancelGameInvite(inviteId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'game_invites', inviteId), {
    status: 'cancelled',
    updatedAt: nowIso,
  });
}

// ====================================================
// Match History & Aggregated Real Stats
// ====================================================

export function subscribeToMyGameHistory(
  uid: string,
  callback: (records: GameResultRecord[]) => void
): Unsubscribe {
  if (!uid) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'game_history'),
    where('participantIds', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const records = snap.docs
        .map((d) => ({ ...(d.data() as GameResultRecord), id: d.id }))
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      callback(records);
    },
    (err) => {
      console.warn('Game history subscription notice:', err);
      callback([]);
    }
  );
}

export function computePlayerGameStats(records: GameResultRecord[], uid: string): PlayerGameStats {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalPoints = 0;
  const byGame: PlayerGameStats['byGame'] = {};

  for (const r of records) {
    const myScore = typeof r.scores?.[uid] === 'number' ? r.scores[uid] : 0;
    totalPoints += myScore;

    const isDraw = !r.winnerUid;
    const isWin = r.winnerUid === uid;
    if (isDraw) draws++;
    else if (isWin) wins++;
    else losses++;

    if (!byGame[r.gameId]) {
      byGame[r.gameId] = {
        gameTitle: r.gameTitle,
        played: 0,
        wins: 0,
        bestScore: myScore,
      };
    }
    byGame[r.gameId].played++;
    if (isWin) byGame[r.gameId].wins++;
    if (myScore > byGame[r.gameId].bestScore) byGame[r.gameId].bestScore = myScore;
  }

  const totalMatches = records.length;
  return {
    totalMatches,
    wins,
    losses,
    draws,
    winRate: totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0,
    totalPoints,
    byGame,
  };
}
