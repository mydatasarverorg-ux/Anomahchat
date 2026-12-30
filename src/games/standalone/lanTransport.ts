import type { UserProfile } from '../../types/chat';
import type { GamePlayerSeat, GameRoom, GameRoomSettings, GameTeamId } from '../../types/gaming';
import { createInitialAnomahRoyaleState } from '../anomahRoyale/AnomahRoyaleGame';
import type { RoyaleMapId } from '../anomahRoyale/maps';

interface AndroidLanBridge {
  isAvailable(): boolean;
  getNetworkInfo(): string;
  updateHostRoomSummary(roomSummaryJson: string): void;
  startHost(roomSummaryJson: string): void;
  sendToClient(clientId: string, json: string): void;
  broadcastToClients(json: string): void;
  stopHost(): void;
  discoverHosts(): void;
  connectToHost(ip: string, port: number): void;
  sendToHost(json: string): void;
  disconnectClient(): void;
}

export interface LanNetworkInfo {
  ip: string;
  hasLan: boolean;
  hostPort: number;
  hosting: boolean;
  connected: boolean;
  nativeSupported: boolean;
}

export interface DiscoveredLanRoom {
  ip: string;
  port: number;
  roomCode: string;
  roomName: string;
  hostName: string;
  mapId: RoyaleMapId;
  playerCount: number;
  maxPlayers: number;
  via?: 'native' | 'web_tab';
}

type LanPacket =
  | { type: 'join_req'; playerId: string; displayName: string; outfitId: string; gunSkin: string }
  | { type: 'room_snapshot'; room: GameRoom }
  | { type: 'state_patch'; fields: Record<string, unknown>; senderId: string }
  | { type: 'toggle_ready'; playerId: string }
  | { type: 'update_loadout'; playerId: string; outfitId: string; gunSkin: string }
  | { type: 'leave_req'; playerId: string }
  | { type: 'host_closed' }
  | { type: 'discover_probe'; replyChannelId: string }
  | { type: 'discover_reply'; summary: DiscoveredLanRoom };

function getNativeLanBridge(): AndroidLanBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { AnomahLanBridge?: AndroidLanBridge }).AnomahLanBridge;
}

function decodeBase64Utf8(b64: string): string {
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

export function isNativeLanAvailable(): boolean {
  try {
    return Boolean(getNativeLanBridge()?.isAvailable());
  } catch {
    return false;
  }
}

export function readLanNetworkInfo(): LanNetworkInfo {
  const native = getNativeLanBridge();
  if (native) {
    try {
      const parsed = JSON.parse(native.getNetworkInfo()) as Partial<LanNetworkInfo>;
      return {
        ip: typeof parsed.ip === 'string' ? parsed.ip : '',
        hasLan: Boolean(parsed.hasLan),
        hostPort: typeof parsed.hostPort === 'number' ? parsed.hostPort : 28491,
        hosting: Boolean(parsed.hosting),
        connected: Boolean(parsed.connected),
        nativeSupported: true,
      };
    } catch {
      return {
        ip: '',
        hasLan: false,
        hostPort: 28491,
        hosting: false,
        connected: false,
        nativeSupported: true,
      };
    }
  }
  return {
    ip: typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost',
    hasLan: false,
    hostPort: 28491,
    hosting: false,
    connected: false,
    nativeSupported: false,
  };
}

export function buildLanQrPayload(params: {
  ip: string;
  port: number;
  roomCode: string;
  hostName: string;
}): string {
  return `ANOMAH_LAN|${params.ip}|${params.port}|${params.roomCode}|${encodeURIComponent(
    params.hostName || 'Host'
  )}`;
}

export function parseLanQrPayload(raw: string): { ip: string; port: number; roomCode?: string } | null {
  const text = (raw || '').trim();
  if (!text) return null;
  if (text.startsWith('ANOMAH_LAN|')) {
    const parts = text.split('|');
    const ip = (parts[1] || '').trim();
    const port = Number(parts[2] || '28491') || 28491;
    const roomCode = (parts[3] || '').trim() || undefined;
    if (ip) return { ip, port, roomCode };
  }
  const hostPortMatch = text.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?$/);
  if (hostPortMatch) {
    return {
      ip: hostPortMatch[1],
      port: Number(hostPortMatch[2] || '28491') || 28491,
    };
  }
  return null;
}

/**
 * Applies dotted field patches like `gameState.players.uid.x` or `gameState.vehicles`
 * onto a cloned GameRoom cleanly (same semantics as Firestore dotted-path updates).
 */
export function applyDottedPatchesToRoom(
  room: GameRoom,
  fields: Record<string, unknown>
): GameRoom {
  const nextGameState: Record<string, unknown> = { ...(room.gameState || {}) };

  for (const [fullPath, value] of Object.entries(fields)) {
    if (!fullPath.startsWith('gameState.')) continue;
    const segments = fullPath.slice('gameState.'.length).split('.');
    if (segments.length === 0) continue;

    let cursor: Record<string, unknown> = nextGameState;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      const existing = cursor[seg];
      const clonedChild =
        existing && typeof existing === 'object' && !Array.isArray(existing)
          ? { ...(existing as Record<string, unknown>) }
          : {};
      cursor[seg] = clonedChild;
      cursor = clonedChild;
    }
    cursor[segments[segments.length - 1]] = value;
  }

  return {
    ...room,
    stateVersion: (room.stateVersion || 1) + 1,
    gameState: nextGameState,
    updatedAt: new Date().toISOString(),
  };
}

export function createStandaloneRoyaleRoom(params: {
  host: UserProfile;
  isOfflineSolo: boolean;
  outfitId: string;
  gunSkin: string;
  settings?: Partial<GameRoomSettings>;
}): GameRoom {
  const nowIso = new Date().toISOString();
  const roomCode = String(Math.floor(1000 + Math.random() * 9000));
  const seat: GamePlayerSeat = {
    displayName: params.host.displayName || 'Survivor',
    seat: 0,
    team: 'alpha',
    outfitId: params.outfitId,
    gunSkin: params.gunSkin,
    isReady: true,
    isHost: true,
    score: 0,
    status: 'joined',
    joinedAt: nowIso,
  };
  return {
    id: `lan_${Date.now().toString(36)}`,
    roomCode,
    gameId: 'anomah_royale',
    gameTitle: params.isOfflineSolo ? 'Anomah Royale · Solo' : 'Anomah Royale · Wi-Fi LAN',
    engineKey: 'anomah_royale',
    hostUid: params.host.userId,
    hostName: params.host.displayName || 'Host',
    visibility: 'private',
    status: 'waiting',
    minPlayers: 1,
    maxPlayers: params.isOfflineSolo ? 1 : 10,
    playerIds: [params.host.userId],
    playerProfiles: { [params.host.userId]: seat },
    invitedUids: [],
    roundNumber: 1,
    stateVersion: 1,
    gameState: {},
    settings: {
      isRanked: false,
      turnTimerSec: 0,
      allowSpectators: false,
      royaleMode: 'blitz',
      royaleView: '3d',
      teamFormat: params.isOfflineSolo ? 'ffa' : 'squad_vs_bots',
      mapId: 'valley',
      routeId: 'center',
      botCount: params.isOfflineSolo ? 5 : 4,
      botDifficulty: 'normal',
      ...params.settings,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

const WEB_LAN_CHANNEL = 'anomah_royale_lan_v1';

export class StandaloneLanSession {
  private role: 'solo' | 'host' | 'client';
  private room: GameRoom;
  private onRoomUpdate: (room: GameRoom) => void;
  private onStatusMessage?: (msg: string) => void;
  private onRemoteClosed?: () => void;
  private clientIdToUid = new Map<string, string>();
  private bc: BroadcastChannel | null = null;
  private hostIp = '';
  private hostPort = 28491;
  private emitTimer: number | null = null;
  private dirtyHighFreq = false;
  private disposed = false;

  constructor(params: {
    role: 'solo' | 'host' | 'client';
    initialRoom: GameRoom;
    onRoomUpdate: (room: GameRoom) => void;
    onStatusMessage?: (msg: string) => void;
    onRemoteClosed?: () => void;
  }) {
    this.role = params.role;
    this.room = params.initialRoom;
    this.onRoomUpdate = params.onRoomUpdate;
    this.onStatusMessage = params.onStatusMessage;
    this.onRemoteClosed = params.onRemoteClosed;
  }

  getRoom(): GameRoom {
    return this.room;
  }

  getEndpoint(): { ip: string; port: number } {
    return { ip: this.hostIp, port: this.hostPort };
  }

  private scheduleReactNotify(immediate = false) {
    if (this.disposed) return;
    if (immediate) {
      if (this.emitTimer !== null) {
        window.clearTimeout(this.emitTimer);
        this.emitTimer = null;
      }
      this.dirtyHighFreq = false;
      this.onRoomUpdate(this.room);
      return;
    }
    this.dirtyHighFreq = true;
    if (this.emitTimer !== null) return;
    this.emitTimer = window.setTimeout(() => {
      this.emitTimer = null;
      if (this.disposed || !this.dirtyHighFreq) return;
      this.dirtyHighFreq = false;
      this.onRoomUpdate(this.room);
    }, 36);
  }

  private buildSummary(): DiscoveredLanRoom {
    return {
      ip: this.hostIp || readLanNetworkInfo().ip,
      port: this.hostPort,
      roomCode: this.room.roomCode,
      roomName: this.room.gameTitle,
      hostName: this.room.hostName,
      mapId: (this.room.settings.mapId || 'valley') as RoyaleMapId,
      playerCount: this.room.playerIds.length,
      maxPlayers: this.room.maxPlayers,
    };
  }

  private syncHostSummary() {
    if (this.role !== 'host') return;
    const native = getNativeLanBridge();
    if (native) {
      try {
        native.updateHostRoomSummary(JSON.stringify(this.buildSummary()));
      } catch {
        // Ignore
      }
    }
  }

  private broadcastPacket(pkt: LanPacket) {
    const json = JSON.stringify(pkt);
    const native = getNativeLanBridge();
    if (native) {
      try {
        if (this.role === 'host') {
          native.broadcastToClients(json);
        } else if (this.role === 'client') {
          native.sendToHost(json);
        }
      } catch {
        // Ignore
      }
    }
    if (this.bc) {
      try {
        this.bc.postMessage(pkt);
      } catch {
        // Ignore
      }
    }
  }

  startHostServer(): Promise<{ ip: string; port: number }> {
    if (this.role !== 'host') {
      return Promise.resolve({ ip: '', port: 28491 });
    }
    this.attachWebBroadcast();
    const native = getNativeLanBridge();
    const info = readLanNetworkInfo();
    this.hostIp = info.ip;
    this.hostPort = info.hostPort || 28491;

    return new Promise((resolve) => {
      if (!native) {
        resolve({ ip: this.hostIp, port: this.hostPort });
        return;
      }

      let resolved = false;
      const w = window as Window & {
        __anomahLanNative?: (eventType: string, b64: string) => void;
      };
      w.__anomahLanNative = (eventType, b64) => {
        if (this.disposed) return;
        const payload = decodeBase64Utf8(b64);
        if (eventType === 'host_started') {
          try {
            const d = JSON.parse(payload) as { ip?: string; port?: number };
            if (d.ip) this.hostIp = d.ip;
            if (d.port) this.hostPort = d.port;
          } catch {
            // Ignore
          }
          this.syncHostSummary();
          if (!resolved) {
            resolved = true;
            resolve({ ip: this.hostIp, port: this.hostPort });
          }
          this.scheduleReactNotify(true);
        } else if (eventType === 'host_packet') {
          try {
            const env = JSON.parse(payload) as { clientId: string; payload: string };
            const pkt = JSON.parse(env.payload) as LanPacket;
            this.handleHostIncomingPacket(pkt, env.clientId);
          } catch {
            // Ignore malformed packet
          }
        } else if (eventType === 'host_client_disconnected') {
          const uid = this.clientIdToUid.get(payload);
          if (uid) {
            this.clientIdToUid.delete(payload);
            this.removePlayerFromHostRoom(uid);
          }
        } else if (eventType === 'host_error') {
          this.onStatusMessage?.(payload);
          if (!resolved) {
            resolved = true;
            resolve({ ip: this.hostIp, port: this.hostPort });
          }
        }
      };

      native.startHost(JSON.stringify(this.buildSummary()));
      window.setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve({ ip: this.hostIp, port: this.hostPort });
        }
      }, 900);
    });
  }

  private attachWebBroadcast() {
    if (typeof BroadcastChannel === 'undefined' || this.bc) return;
    this.bc = new BroadcastChannel(WEB_LAN_CHANNEL);
    this.bc.onmessage = (ev: MessageEvent<LanPacket>) => {
      if (this.disposed || !ev.data) return;
      const pkt = ev.data;
      if (this.role === 'host') {
        if (pkt.type === 'discover_probe') {
          this.bc?.postMessage({
            type: 'discover_reply',
            summary: { ...this.buildSummary(), via: 'web_tab' },
          } satisfies LanPacket);
        } else {
          this.handleHostIncomingPacket(pkt);
        }
      } else if (this.role === 'client') {
        this.handleClientIncomingPacket(pkt);
      }
    };
  }

  private handleHostIncomingPacket(pkt: LanPacket, nativeClientId?: string) {
    if (pkt.type === 'join_req') {
      if (this.room.status !== 'waiting') {
        if (nativeClientId) {
          getNativeLanBridge()?.sendToClient(nativeClientId, JSON.stringify({ type: 'host_closed' }));
        }
        return;
      }
      if (nativeClientId) {
        this.clientIdToUid.set(nativeClientId, pkt.playerId);
      }
      const existing = this.room.playerProfiles[pkt.playerId];
      const alphaCount = this.room.playerIds.filter(
        (id) => (this.room.playerProfiles[id]?.team || 'alpha') === 'alpha'
      ).length;
      const bravoCount = this.room.playerIds.length - alphaCount;
      const autoTeam: GameTeamId =
        this.room.settings.teamFormat === 'team_vs_team' && alphaCount > bravoCount
          ? 'bravo'
          : 'alpha';

      const seat: GamePlayerSeat = existing ?? {
        displayName: pkt.displayName || 'Player',
        seat: this.room.playerIds.length,
        team: autoTeam,
        outfitId: pkt.outfitId || 'crimson_viper',
        gunSkin: pkt.gunSkin || 'gold',
        isReady: false,
        isHost: false,
        score: 0,
        status: 'joined',
        joinedAt: new Date().toISOString(),
      };
      const playerIds = this.room.playerIds.includes(pkt.playerId)
        ? this.room.playerIds
        : [...this.room.playerIds, pkt.playerId];
      this.room = {
        ...this.room,
        playerIds,
        playerProfiles: { ...this.room.playerProfiles, [pkt.playerId]: seat },
        updatedAt: new Date().toISOString(),
      };
      this.syncHostSummary();
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
      this.scheduleReactNotify(true);
    } else if (pkt.type === 'toggle_ready') {
      const seat = this.room.playerProfiles[pkt.playerId];
      if (!seat) return;
      this.room = {
        ...this.room,
        playerProfiles: {
          ...this.room.playerProfiles,
          [pkt.playerId]: { ...seat, isReady: !seat.isReady },
        },
        updatedAt: new Date().toISOString(),
      };
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
      this.scheduleReactNotify(true);
    } else if (pkt.type === 'update_loadout') {
      const seat = this.room.playerProfiles[pkt.playerId];
      if (!seat) return;
      this.room = {
        ...this.room,
        playerProfiles: {
          ...this.room.playerProfiles,
          [pkt.playerId]: { ...seat, outfitId: pkt.outfitId, gunSkin: pkt.gunSkin },
        },
      };
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
      this.scheduleReactNotify(true);
    } else if (pkt.type === 'leave_req') {
      this.removePlayerFromHostRoom(pkt.playerId);
    } else if (pkt.type === 'state_patch') {
      this.room = applyDottedPatchesToRoom(this.room, pkt.fields);
      this.broadcastPacket(pkt);
      this.scheduleReactNotify(false);
    }
  }

  private removePlayerFromHostRoom(uid: string) {
    if (!this.room.playerIds.includes(uid) || uid === this.room.hostUid) return;
    const nextProfiles = { ...this.room.playerProfiles };
    delete nextProfiles[uid];
    this.room = {
      ...this.room,
      playerIds: this.room.playerIds.filter((id) => id !== uid),
      playerProfiles: nextProfiles,
      updatedAt: new Date().toISOString(),
    };
    this.syncHostSummary();
    this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    this.scheduleReactNotify(true);
  }

  private handleClientIncomingPacket(pkt: LanPacket) {
    if (pkt.type === 'room_snapshot') {
      this.room = pkt.room;
      this.scheduleReactNotify(true);
    } else if (pkt.type === 'state_patch') {
      this.room = applyDottedPatchesToRoom(this.room, pkt.fields);
      this.scheduleReactNotify(false);
    } else if (pkt.type === 'host_closed') {
      this.onRemoteClosed?.();
    }
  }

  async updateLobbySettings(patch: Partial<GameRoomSettings>) {
    if (this.role === 'client') return;
    this.room = {
      ...this.room,
      settings: { ...this.room.settings, ...patch },
      updatedAt: new Date().toISOString(),
    };
    if (this.role === 'host') {
      this.syncHostSummary();
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async updateLoadout(uid: string, outfitId: string, gunSkin: string) {
    const seat = this.room.playerProfiles[uid];
    if (seat) {
      this.room = {
        ...this.room,
        playerProfiles: {
          ...this.room.playerProfiles,
          [uid]: { ...seat, outfitId, gunSkin },
        },
      };
      this.scheduleReactNotify(true);
    }
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    } else if (this.role === 'client') {
      this.broadcastPacket({ type: 'update_loadout', playerId: uid, outfitId, gunSkin });
    }
  }

  async switchPlayerTeam(uid: string, nextTeam: GameTeamId) {
    if (this.role === 'client') return;
    const seat = this.room.playerProfiles[uid];
    if (!seat) return;
    this.room = {
      ...this.room,
      playerProfiles: {
        ...this.room.playerProfiles,
        [uid]: { ...seat, team: nextTeam },
      },
    };
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async toggleReady(uid: string) {
    if (this.role === 'client') {
      this.broadcastPacket({ type: 'toggle_ready', playerId: uid });
      return;
    }
    const seat = this.room.playerProfiles[uid];
    if (!seat) return;
    this.room = {
      ...this.room,
      playerProfiles: {
        ...this.room.playerProfiles,
        [uid]: { ...seat, isReady: !seat.isReady },
      },
    };
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async startMatch() {
    if (this.role === 'client') return;
    const initialState = createInitialAnomahRoyaleState({
      playerIds: this.room.playerIds,
      playerProfiles: this.room.playerProfiles,
      settings: this.room.settings,
    });
    this.room = {
      ...this.room,
      status: 'playing',
      startedAt: new Date().toISOString(),
      stateVersion: 1,
      gameState: initialState,
      updatedAt: new Date().toISOString(),
    };
    if (this.role === 'host') {
      this.syncHostSummary();
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async patchGameFields(senderId: string, fields: Record<string, unknown>) {
    this.room = applyDottedPatchesToRoom(this.room, fields);
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'state_patch', fields, senderId });
      this.scheduleReactNotify(false);
    } else if (this.role === 'client') {
      this.broadcastPacket({ type: 'state_patch', fields, senderId });
    }
  }

  async commitFullState(nextState: Record<string, unknown>, nextTurnUid?: string, nextRoundNumber?: number) {
    if (this.role === 'client') return;
    this.room = {
      ...this.room,
      gameState: nextState,
      currentTurnUid: nextTurnUid ?? this.room.currentTurnUid,
      roundNumber: nextRoundNumber ?? this.room.roundNumber,
      stateVersion: (this.room.stateVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async finishMatch(params: {
    winnerUid?: string;
    winnerName?: string;
    finalScores?: Record<string, number>;
  }) {
    if (this.role === 'client') return;
    const nextProfiles = { ...this.room.playerProfiles };
    if (params.finalScores) {
      for (const [uid, score] of Object.entries(params.finalScores)) {
        if (nextProfiles[uid]) {
          nextProfiles[uid] = { ...nextProfiles[uid], score };
        }
      }
    }
    this.room = {
      ...this.room,
      status: 'finished',
      winnerUid: params.winnerUid,
      winnerName: params.winnerName,
      playerProfiles: nextProfiles,
      finishedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  async returnToLobby() {
    if (this.role === 'client') return;
    const nextProfiles: Record<string, GamePlayerSeat> = {};
    for (const [uid, seat] of Object.entries(this.room.playerProfiles)) {
      nextProfiles[uid] = { ...seat, isReady: seat.isHost };
    }
    this.room = {
      ...this.room,
      status: 'waiting',
      winnerUid: undefined,
      winnerName: undefined,
      gameState: {},
      playerProfiles: nextProfiles,
      updatedAt: new Date().toISOString(),
    };
    if (this.role === 'host') {
      this.syncHostSummary();
      this.broadcastPacket({ type: 'room_snapshot', room: this.room });
    }
    this.scheduleReactNotify(true);
  }

  dispose(myUserId?: string) {
    this.disposed = true;
    if (this.emitTimer !== null) {
      window.clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    if (this.role === 'host') {
      this.broadcastPacket({ type: 'host_closed' });
      try {
        getNativeLanBridge()?.stopHost();
      } catch {
        // Ignore
      }
    } else if (this.role === 'client') {
      if (myUserId) {
        this.broadcastPacket({ type: 'leave_req', playerId: myUserId });
      }
      try {
        getNativeLanBridge()?.disconnectClient();
      } catch {
        // Ignore
      }
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // Ignore
      }
      this.bc = null;
    }
  }
}

export function discoverNearbyLanRooms(): Promise<DiscoveredLanRoom[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredLanRoom>();
    const native = getNativeLanBridge();
    let bc: BroadcastChannel | null = null;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignore
        }
      }
      resolve(Array.from(found.values()));
    };

    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(WEB_LAN_CHANNEL);
      bc.onmessage = (ev: MessageEvent<LanPacket>) => {
        if (ev.data?.type === 'discover_reply' && ev.data.summary) {
          const s = ev.data.summary;
          found.set(`${s.ip}:${s.port}:${s.roomCode}`, s);
        }
      };
      bc.postMessage({ type: 'discover_probe', replyChannelId: 'scan' } satisfies LanPacket);
    }

    if (native) {
      const w = window as Window & {
        __anomahLanNative?: (eventType: string, b64: string) => void;
      };
      w.__anomahLanNative = (eventType, b64) => {
        if (eventType !== 'discover_result') return;
        try {
          const arr = JSON.parse(decodeBase64Utf8(b64)) as DiscoveredLanRoom[];
          if (Array.isArray(arr)) {
            for (const item of arr) {
              found.set(`${item.ip}:${item.port}:${item.roomCode}`, { ...item, via: 'native' });
            }
          }
        } catch {
          // Ignore
        }
        finish();
      };
      native.discoverHosts();
      window.setTimeout(finish, 1800);
    } else {
      window.setTimeout(finish, 450);
    }
  });
}

export function connectToLanHostSession(params: {
  ip: string;
  port: number;
  user: UserProfile;
  outfitId: string;
  gunSkin: string;
  onRoomUpdate: (room: GameRoom) => void;
  onRemoteClosed: () => void;
}): Promise<StandaloneLanSession> {
  return new Promise((resolve, reject) => {
    const native = getNativeLanBridge();
    let session: StandaloneLanSession | null = null;
    let bc: BroadcastChannel | null = null;
    let settled = false;

    const cleanupFailure = () => {
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignore
        }
      }
      try {
        native?.disconnectClient();
      } catch {
        // Ignore
      }
    };

    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupFailure();
      reject(new Error('Host response timeout. Check Wi-Fi or Hotspot connection.'));
    }, 6000);

    const acceptRoom = (room: GameRoom) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      session = new StandaloneLanSession({
        role: 'client',
        initialRoom: room,
        onRoomUpdate: params.onRoomUpdate,
        onRemoteClosed: params.onRemoteClosed,
      });
      if (bc) {
        (session as unknown as { bc: BroadcastChannel | null }).bc = bc;
        bc.onmessage = (ev: MessageEvent<LanPacket>) => {
          if (!ev.data) return;
          (
            session as unknown as { handleClientIncomingPacket: (p: LanPacket) => void }
          ).handleClientIncomingPacket(ev.data);
        };
      }
      resolve(session);
    };

    const joinPkt: LanPacket = {
      type: 'join_req',
      playerId: params.user.userId,
      displayName: params.user.displayName || 'Player',
      outfitId: params.outfitId,
      gunSkin: params.gunSkin,
    };

    if (native && params.ip && params.ip !== 'web_tab') {
      const w = window as Window & {
        __anomahLanNative?: (eventType: string, b64: string) => void;
      };
      w.__anomahLanNative = (eventType, b64) => {
        const text = decodeBase64Utf8(b64);
        if (eventType === 'client_connected') {
          native.sendToHost(JSON.stringify(joinPkt));
        } else if (eventType === 'client_packet') {
          try {
            const pkt = JSON.parse(text) as LanPacket;
            if (!settled && pkt.type === 'room_snapshot') {
              acceptRoom(pkt.room);
            } else if (!settled && pkt.type === 'host_closed') {
              settled = true;
              window.clearTimeout(timeout);
              cleanupFailure();
              reject(new Error('Match already started or closed by host.'));
            } else if (session) {
              (
                session as unknown as { handleClientIncomingPacket: (p: LanPacket) => void }
              ).handleClientIncomingPacket(pkt);
            }
          } catch {
            // Ignore malformed packet
          }
        } else if (eventType === 'client_error' || eventType === 'client_disconnected') {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            cleanupFailure();
            reject(new Error(text || 'Could not connect to host.'));
          } else {
            params.onRemoteClosed();
          }
        }
      };
      native.connectToHost(params.ip, params.port || 28491);
      return;
    }

    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(WEB_LAN_CHANNEL);
      bc.onmessage = (ev: MessageEvent<LanPacket>) => {
        if (!ev.data) return;
        if (!settled && ev.data.type === 'room_snapshot') {
          acceptRoom(ev.data.room);
        }
      };
      bc.postMessage(joinPkt);
      return;
    }

    window.clearTimeout(timeout);
    reject(new Error('Local Wi-Fi LAN multiplayer requires the Android app.'));
  });
}
