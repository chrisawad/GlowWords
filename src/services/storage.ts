import { defaultSettings, isChallenge } from '../game/challenge.ts';
import type { BoardSide, GameSettings } from '../types';

const challengeKey = 'glowwords.challenge.v1';
const startedKey = 'glowwords.firstRoundStarted';
const mutedKey = 'glowwords.muted';
const learningModeKey = 'glowwords.learningMode';
const boardSideKey = 'glowwords.landscapeBoardSide';

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferences still apply for the current session when storage is blocked.
  }
}

export function readSettings(): GameSettings {
  try {
    const saved: unknown = JSON.parse(read(challengeKey) ?? 'null');
    if (isChallenge(saved)) return saved;
  } catch {
    // Recover from incomplete or corrupt saves.
  }
  return defaultSettings;
}

export const hasStartedRound = () => read(startedKey) === 'true';
export const rememberStart = () => save(startedKey, 'true');
export const readMuted = () => read(mutedKey) === 'true';
export const readLearningMode = () => read(learningModeKey) !== 'false';
export const readBoardSide = (): BoardSide => read(boardSideKey) === 'left' ? 'left' : 'right';
export const saveSettings = (settings: GameSettings) => save(challengeKey, JSON.stringify(settings));
export const saveMuted = (muted: boolean) => save(mutedKey, String(muted));
export const saveLearningMode = (enabled: boolean) => save(learningModeKey, String(enabled));
export const saveBoardSide = (side: BoardSide) => save(boardSideKey, side);
