import { useEffect } from 'react';
import type { GameEvent, Round } from '../game/engine';

export function useGameClock(
  { phase, elapsedMs, sampledAt }: Round,
  send: (event: GameEvent) => void,
) {
  useEffect(() => {
    if (phase !== 'playing') return;
    // Wake on the next visible second. The reducer measures the actual time spent playing.
    const nextSecond = sampledAt + 1000 - (elapsedMs % 1000);
    const tick = () => send({ type: 'tick' });
    const timeout = window.setTimeout(tick, Math.max(0, Math.ceil(nextSecond - performance.now())));
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [phase, elapsedMs, sampledAt, send]);
}
