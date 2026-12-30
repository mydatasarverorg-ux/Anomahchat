import type { GameEngineProps, GameRoom } from '../../types/gaming';
import { AnomahRoyale3DGame } from '../miniRoyale3d/AnomahRoyale3DGame';
import { MiniRoyaleGame } from '../miniRoyale/MiniRoyaleGame';
import { createInitialMiniRoyaleState } from '../miniRoyale/types';
import { ZoneTacticsGame } from '../zoneTactics/ZoneTacticsGame';
import { createInitialZoneTacticsState } from '../zoneTactics/types';
import { resolveRoyaleMode } from './maps';

export function createInitialAnomahRoyaleState(
  room: Pick<GameRoom, 'playerIds' | 'playerProfiles' | 'settings'>
): Record<string, unknown> {
  const mode = resolveRoyaleMode(room.settings?.royaleMode);
  if (mode === 'tactics') {
    return createInitialZoneTacticsState(room);
  }
  const base = createInitialMiniRoyaleState(room);
  // Store explicit mode so blitz3d renders our expansive Three.js 3D island
  return { ...base, mode: 'blitz' };
}

export function AnomahRoyaleGame(props: GameEngineProps) {
  const gsMode =
    props.room.gameState && typeof props.room.gameState.mode === 'string'
      ? props.room.gameState.mode
      : undefined;
  const mode = resolveRoyaleMode(gsMode ?? props.room.settings?.royaleMode);

  if (mode === 'tactics') {
    return <ZoneTacticsGame {...props} />;
  }
  if (props.room.settings?.royaleView === '2d') {
    return <MiniRoyaleGame {...props} />;
  }
  return <AnomahRoyale3DGame {...props} />;
}
