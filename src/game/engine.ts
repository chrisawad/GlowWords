import type { FoundWord, PlacedWord, Puzzle } from '../types';

export type Panel =
  | { kind: 'settings' | 'install' | 'sharing' | 'share-link' }
  | { kind: 'practice'; word: PlacedWord };

type Phase = 'loading' | 'ready' | 'error' | 'playing' | 'paused' | 'won' | 'expired' | 'reviewing';

export interface Round {
  phase: Phase;
  panel: Panel | null;
  puzzle: Puzzle | null;
  found: FoundWord[];
  durationMs: number;
  elapsedMs: number;
  sampledAt: number;
}

export type GameEvent =
  | { type: 'loaded'; puzzle: Puzzle; waitForStart?: boolean }
  | { type: 'begin' }
  | { type: 'failed' }
  | { type: 'tick' }
  | { type: 'found'; item: FoundWord }
  | { type: 'open'; panel: Panel }
  | { type: 'close' }
  | { type: 'shareFinished'; fallback: boolean }
  | { type: 'practiceFinished'; bonus: number }
  | { type: 'review' };

export function startRound(seconds: number): Round {
  return {
    phase: 'loading', panel: null, puzzle: null, found: [],
    durationMs: seconds * 1000, elapsedMs: 0, sampledAt: 0,
  };
}

// Every input settles the active time first, even when the browser delayed the clock callback.
function advance(state: Round, now: number): Round {
  if (state.phase !== 'playing') return state;
  const elapsedMs = state.elapsedMs + Math.max(0, now - state.sampledAt);
  if (elapsedMs >= state.durationMs) {
    return { ...state, phase: 'expired', elapsedMs: state.durationMs };
  }
  return { ...state, elapsedMs, sampledAt: now };
}

function closePanel(state: Round, now: number): Round {
  return {
    ...state,
    panel: null,
    phase: state.phase === 'paused' ? 'playing' : state.phase,
    sampledAt: now,
  };
}

export function transition(previous: Round, event: GameEvent & { now: number }): Round {
  const state = advance(previous, event.now);
  switch (event.type) {
    case 'loaded':
      if (state.phase !== 'loading') return state;
      if (event.waitForStart) return { ...state, puzzle: event.puzzle, phase: 'ready' };
      return { ...state, puzzle: event.puzzle, phase: state.panel ? 'paused' : 'playing', sampledAt: event.now };
    case 'begin':
      if (state.phase !== 'ready' || state.panel) return state;
      return { ...state, phase: 'playing', sampledAt: event.now };
    case 'failed':
      return state.phase === 'loading' ? { ...state, phase: 'error' } : state;
    case 'tick':
      return state;
    case 'open':
      if (state.panel || state.phase === 'won' || state.phase === 'expired') return state;
      if (event.panel.kind === 'practice' && state.phase !== 'playing') return state;
      return { ...state, panel: event.panel, phase: state.phase === 'playing' ? 'paused' : state.phase };
    case 'close':
      return state.panel ? closePanel(state, event.now) : state;
    case 'practiceFinished':
      if (state.panel?.kind !== 'practice') return state;
      return { ...closePanel(state, event.now), durationMs: state.durationMs + event.bonus * 1000 };
    case 'shareFinished':
      if (state.panel?.kind !== 'sharing') return state;
      return event.fallback ? { ...state, panel: { kind: 'share-link' } } : closePanel(state, event.now);
    case 'found': {
      if (state.phase !== 'playing' || !state.puzzle) return state;
      if (state.found.some(item => item.word === event.item.word)) return state;
      if (!state.puzzle.placedWords.some(item => item.word === event.item.word)) return state;
      const found = [...state.found, event.item];
      return { ...state, found, phase: found.length === state.puzzle.placedWords.length ? 'won' : 'playing' };
    }
    case 'review':
      return state.phase === 'won' || state.phase === 'expired' ? { ...state, phase: 'reviewing' } : state;
  }
}
