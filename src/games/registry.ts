import type { GameEngineDefinition } from '../types/gaming';

/**
 * Central plugin registry for all playable multiplayer game engines.
 *
 * When a new game is built (for example: Ludo, Tic-Tac-Toe, Chess, Quiz Battle, Cards),
 * implement GameEngineDefinition and add it to REGISTERED_GAME_ENGINES (or call
 * registerGameEngine). The Gaming Hub lobby, room codes, invitations, ready checks,
 * live chat, score tracking, history, and Admin catalog automatically support it.
 */
const ENGINE_MAP = new Map<string, GameEngineDefinition>();

export function registerGameEngine(definition: GameEngineDefinition): void {
  const key = definition.engineKey.trim().toLowerCase();
  if (!key) return;
  ENGINE_MAP.set(key, { ...definition, engineKey: key });
}

export function getGameEngine(engineKey?: string | null): GameEngineDefinition | null {
  if (!engineKey) return null;
  return ENGINE_MAP.get(engineKey.trim().toLowerCase()) || null;
}

export function listRegisteredGameEngines(): GameEngineDefinition[] {
  return Array.from(ENGINE_MAP.values());
}

export function isGameEngineReady(engineKey?: string | null): boolean {
  return Boolean(getGameEngine(engineKey));
}
