import { useCallback, useEffect, useReducer } from 'react';
import { startRound, transition } from '../game/engine';
import type { GameEvent } from '../game/engine';
import { generatePuzzle } from '../game/generator';
import type { GameSettings } from '../types';
import { useGameClock } from './useGameClock';

export function useGame(settings: GameSettings, waitForStart: boolean, seed?: string) {
  const [state, dispatch] = useReducer(transition, settings.duration, startRound);
  const send = useCallback((event: GameEvent) => {
    dispatch({ ...event, now: performance.now() });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    generatePuzzle(settings, { seed, signal }).then(
      puzzle => {
        if (!signal.aborted) send({ type: 'loaded', puzzle, waitForStart });
      },
      () => {
        if (!signal.aborted) send({ type: 'failed' });
      },
    );
    return () => controller.abort();
  }, [settings, seed, send, waitForStart]);

  useGameClock(state, send);
  const timeLeft = Math.ceil((state.durationMs - state.elapsedMs) / 1000);
  const elapsed = Math.floor(state.elapsedMs / 1000);
  return { state, send, timeLeft, elapsed };
}
