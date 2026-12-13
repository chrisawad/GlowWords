import { cancelSpeech, speakAndSpellWord } from './speech';
import { createWinAudio } from '../winAudio';

export function createRoundAudio() {
  const win = createWinAudio();
  let context: AudioContext | undefined;

  function stop() {
    cancelSpeech();
    win.stop();
  }

  function prepareWin() {
    // Unlock audio during the player's gesture. Playback waits for the last spoken word.
    try {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      context ??= new Audio();
      void context.resume().catch(() => {});
      void win.prepare(context);
    } catch { /* The spoken word and visual celebration can still run. */ }
  }

  function found(word: string, onWin?: () => void) {
    if (!onWin) return speakAndSpellWord(word);
    speakAndSpellWord(word, () => {
      onWin();
      if (context) void win.play(context);
    });
  }

  function close() {
    stop();
    void context?.close();
    context = undefined;
  }

  return { prepareWin, found, stop, close };
}

export function playEndTone() {
  try {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    const context = new Audio();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.connect(gain).connect(context.destination);
    oscillator.frequency.setValueAtTime(330, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(220, context.currentTime + .16);
    gain.gain.setValueAtTime(.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .22);
    oscillator.onended = () => { void context.close(); };
    oscillator.start();
    oscillator.stop(context.currentTime + .23);
  } catch { /* Audio is optional. */ }
}
