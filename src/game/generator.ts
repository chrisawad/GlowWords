import type { GameSettings, PlacedWord, Position, Puzzle, WordEntry } from '../types';
import { bundledWords, requestWords, shuffle, supportsChallenge } from './vocabulary.ts';

const DIRECTIONS = [
  [0, 1], [1, 0], [1, 1], [1, -1],
  [0, -1], [-1, 0], [-1, -1], [-1, 1],
] as const;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// FNV-1a maps the link's string to a 32-bit state. Keep all choices, including
// filler letters and backtracking, on the same reproducible random stream.
function seededRandom(seed: string) {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomLine(size: number, length: number, random: () => number): Position[] {
  const [dr, dc] = DIRECTIONS[Math.floor(random() * DIRECTIONS.length)]!;
  const start = (step: number) => {
    const distance = step * (length - 1);
    return Math.floor(random() * (size - Math.abs(distance))) - Math.min(0, distance);
  };
  const row = start(dr);
  const col = start(dc);
  return Array.from({ length }, (_, i) => ({ row: row + dr * i, col: col + dc * i }));
}

function placeWords(entries: WordEntry[], size: number, random: () => number): Puzzle | null {
  const words = [...entries].sort((a, b) => b.word.length - a.word.length);
  const grid = Array.from({ length: size }, () => Array<string>(size).fill(''));
  const placedWords: PlacedWord[] = [];

  // Bound search by work rather than elapsed time so every device gets the same puzzle.
  let remaining = 6000;
  function search(): boolean {
    const entry = words[placedWords.length];
    if (!entry) return true;
    for (let attempt = 0; attempt < 96 && remaining > 0; attempt++) {
      remaining--;
      const cells = randomLine(size, entry.word.length, random);
      if (cells.some(({ row, col }, i) => grid[row]![col] && grid[row]![col] !== entry.word[i])) continue;
      const blanks = cells.filter(({ row, col }) => !grid[row]![col]);
      cells.forEach(({ row, col }, i) => { grid[row]![col] = entry.word.charAt(i); });
      placedWords.push({ ...entry, cells });
      if (search()) return true;
      placedWords.pop();
      // Keep shared letters belonging to an earlier word.
      for (const { row, col } of blanks) grid[row]![col] = '';
    }
    return false;
  }

  if (!search()) {
    // For difficult layouts, place the longest words on their own lines and
    // pair the shortest ones at opposite ends of the remaining lines.
    const lines = shuffle(Array.from({ length: size }, (_, i) => i), random);
    const vertical = random() < 0.5;
    for (const [i, entry] of words.entries()) {
      const second = i >= size;
      const line = lines[second ? 2 * size - i - 1 : i];
      if (line === undefined) return null;
      const offset = second ? size - entry.word.length : 0;
      const cells = Array.from({ length: entry.word.length }, (_, index) =>
        vertical ? { row: offset + index, col: line } : { row: line, col: offset + index });
      if (cells.some(({ row, col }) => grid[row]![col])) return null;
      if (random() < 0.5) cells.reverse();
      cells.forEach(({ row, col }, index) => { grid[row]![col] = entry.word.charAt(index); });
      placedWords.push({ ...entry, cells });
    }
  }

  for (const row of grid) {
    for (let col = 0; col < size; col++) {
      if (!row[col]) row[col] = ALPHABET.charAt(Math.floor(random() * ALPHABET.length));
    }
  }
  return { grid, placedWords };
}

export async function generatePuzzle(
  settings: GameSettings,
  { seed, signal }: { seed?: string; signal?: AbortSignal } = {},
): Promise<Puzzle> {
  signal?.throwIfAborted();
  if (!supportsChallenge(settings)) throw new RangeError('Unsupported puzzle settings');
  // A shared puzzle must be identical with or without a connection to the word service.
  if (seed === undefined) {
    const remote = await requestWords(settings, signal);
    signal?.throwIfAborted();
    if (remote) {
      const puzzle = placeWords(remote, settings.gridSize, Math.random);
      if (puzzle) return puzzle;
    }
  }
  const random = seed === undefined ? Math.random : seededRandom(seed);
  const words = bundledWords(settings, random);
  const puzzle = placeWords(words, settings.gridSize, random);
  if (!puzzle || puzzle.placedWords.length !== settings.wordCount) throw new Error('Cannot fit all words');
  return puzzle;
}
