interface NativeSpeechBridge {
  speak(text: string, rate: number, pitch: number): void;
  cancel(): void;
}

declare global {
  interface Window {
    GlowWordsNativeSpeech?: NativeSpeechBridge;
  }
}

export interface SpeechPart {
  text: string;
  rate?: number;
  pitch?: number;
}

let speechId = 0;
let fallback: number | undefined;

export function cancelSpeech() {
  // Some engines send a late end or error event after cancel().
  speechId++;
  window.clearTimeout(fallback);
  if (window.GlowWordsNativeSpeech) {
    window.GlowWordsNativeSpeech.cancel();
    return;
  }

  window.speechSynthesis?.cancel?.();
}

function speakParts(parts: SpeechPart[], onComplete?: () => void) {
  cancelSpeech();
  const id = speechId;
  const finish = () => {
    if (id !== speechId) return;
    speechId++;
    window.clearTimeout(fallback);
    onComplete?.();
  };

  try {
    const bridge = window.GlowWordsNativeSpeech;
    if (bridge) {
      for (const { text, rate = 1, pitch = 1 } of parts) bridge.speak(text, rate, pitch);
      // The Android wrapper queues speech but has no utterance completion callback.
      if (onComplete) fallback = window.setTimeout(finish, 2000 + parts.length * 600);
      return;
    }

    const synth = window.speechSynthesis;
    if (!synth?.speak || !window.SpeechSynthesisUtterance) return finish();

    // Recover a missing end event without cutting off a slow voice.
    const checkForIdle = () => {
      if (id !== speechId) return;
      if (!synth.speaking && !synth.pending) return finish();
      fallback = window.setTimeout(checkForIdle, 1000);
    };
    if (onComplete) fallback = window.setTimeout(checkForIdle, 10000);
    for (const [index, { text, rate = 1, pitch = 1 }] of parts.entries()) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = rate;
      utterance.pitch = pitch;
      if (onComplete && index === parts.length - 1) {
        utterance.onend = finish;
        utterance.onerror = finish;
      }
      synth.speak(utterance);
    }
  } catch {
    finish();
  }
}

export function speakText(text: string, rate = 0.8, pitch = 1.08) {
  speakParts([{ text, rate, pitch }]);
}

export function speakAndSpellWord(word: string, onComplete?: () => void) {
  const spoken = word.toLowerCase();
  speakParts([{ text: spoken, rate: 0.85 }, ...[...word].map(text => ({ text })), { text: spoken, rate: 0.85 }], onComplete);
}
