import type { GameSettings } from '../types';
import { supportsChallenge } from './vocabulary.ts';

export const levels = [
  { ageGroup: '5-6', label: 'Early reader', duration: 180, wordCount: 6, gridSize: 8 },
  { ageGroup: '7-8', label: 'Word explorer', duration: 180, wordCount: 8, gridSize: 10 },
  { ageGroup: '9-10', label: 'Puzzle pro', duration: 240, wordCount: 10, gridSize: 12 },
  { ageGroup: '11-12', label: 'Brain booster', duration: 300, wordCount: 12, gridSize: 14 },
  { ageGroup: '13+', label: 'Word master', duration: 360, wordCount: 14, gridSize: 16 },
] as const;

export const defaultSettings = levels[1];
export const durations = [60, 120, 180, 240, 300, 360];
export const counts = [6, 8, 10, 12, 14];
export const sizes = [8, 10, 12, 14, 16];

export function isChallenge(value: unknown): value is GameSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as GameSettings;
  return levels.some(level => level.ageGroup === settings.ageGroup)
    && durations.includes(settings.duration)
    && counts.includes(settings.wordCount)
    && sizes.includes(settings.gridSize)
    && supportsChallenge(settings);
}

// The same link must yield the same board regardless of a player's saved preferences.
export function linkedChallenge(url: URL) {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const param = (name: string) => fragment.get(name) ?? url.searchParams.get(name);
  const seed = param('puzzle')?.trim();
  if (!seed || seed.length > 128) return null;
  const level = levels.find(item => item.ageGroup === param('age')) ?? defaultSettings;
  const settings = {
    ageGroup: level.ageGroup,
    duration: Number(param('duration') ?? level.duration),
    wordCount: Number(param('count') ?? level.wordCount),
    gridSize: Number(param('gridSize') ?? level.gridSize),
  };
  return { seed, settings: isChallenge(settings) ? settings : level };
}
