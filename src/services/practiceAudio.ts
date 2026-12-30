import { normalizeWord } from '../game/rules';

interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

declare global {
  interface Window {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
    webkitAudioContext?: typeof AudioContext;
  }
}

export type PracticeState =
  | { status: 'idle' | 'preparing' | 'listening' | 'recording' | 'success' }
  | { status: 'retry'; heard: string }
  | { status: 'unavailable'; message?: string }
  | { status: 'review'; recordingUrl: string };

type Report = (state: PracticeState) => void;

export function listenForWord(
  Recognizer: RecognitionConstructor,
  acceptedWords: string[],
  signal: AbortSignal,
  report: Report,
) {
  const accepted = new Set(acceptedWords.map(normalizeWord));
  const recognition = new Recognizer();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';
  recognition.maxAlternatives = 5;

  // A recognizer can emit end after either an error or a result. Only the first outcome counts.
  let finished = false;
  const finish = (state: PracticeState) => {
    if (finished || signal.aborted) return;
    finished = true;
    report(state);
  };
  const ready = () => {
    if (!finished && !signal.aborted) report({ status: 'listening' });
  };
  recognition.onstart = ready;
  recognition.onaudiostart = ready;
  recognition.onresult = event => {
    const alternatives = Array.from(event.results[0] ?? [], item => item.transcript).filter(Boolean);
    const matched = alternatives.some(text => accepted.has(normalizeWord(text)));
    finish(matched ? { status: 'success' } : { status: 'retry', heard: alternatives[0] ?? '' });
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      finish({ status: 'unavailable', message: 'You can still listen. Check microphone and speech permissions in your browser, then try again.' });
    } else {
      finish({ status: 'retry', heard: '' });
    }
  };
  recognition.onend = () => finish({ status: 'retry', heard: '' });
  signal.addEventListener('abort', () => {
    recognition.onstart = recognition.onaudiostart = recognition.onend = null;
    recognition.onresult = recognition.onerror = null;
    recognition.abort();
  }, { once: true });
  recognition.start();
}

export function stopTracks(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function recordWord(stream: MediaStream, signal: AbortSignal, report: Report) {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  const stop = () => {
    if (recorder.state === 'recording') recorder.stop();
  };
  const timeout = window.setTimeout(stop, 5000);
  const release = () => {
    window.clearTimeout(timeout);
    stopTracks(stream);
    recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
  };
  signal.addEventListener('abort', () => {
    release();
    stop();
  }, { once: true });

  recorder.ondataavailable = event => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onerror = () => {
    release();
    report({ status: 'unavailable' });
  };
  recorder.onstop = () => {
    release();
    const recording = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
    if (!recording.size) {
      report({ status: 'unavailable' });
      return;
    }
    const recordingUrl = URL.createObjectURL(recording);
    signal.addEventListener('abort', () => URL.revokeObjectURL(recordingUrl), { once: true });
    report({ status: 'review', recordingUrl });
  };
  recorder.start();
  report({ status: 'recording' });
  return stop;
}

export function playCelebrationSound() {
  try {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const gain = context.createGain();
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.05);

    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index % 2 ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      const start = context.currentTime + index * 0.16;
      oscillator.start(start);
      oscillator.stop(start + 0.34);
    });

    window.setTimeout(() => void context.close(), 1400);
  } catch {
    // Celebration audio is decorative; the reward never depends on it.
  }
}
