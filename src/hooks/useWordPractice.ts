import { useEffect, useRef, useState } from 'react';
import { cancelSpeech, speakText } from '../services/speech';
import { listenForWord, playCelebrationSound, recordWord, stopTracks } from '../services/practiceAudio';
import type { PracticeState } from '../services/practiceAudio';

const CELEBRATION_MS = 2600;

export function useWordPractice(word: string, acceptedTranscriptions: string[], muted: boolean, onComplete: (bonus: number) => void) {
  const [state, setState] = useState<PracticeState>({ status: 'idle' });
  const [practicedByListening, setPracticedByListening] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const stopRecording = useRef<(() => void) | null>(null);

  const Recognizer = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const recordingSupported = typeof MediaRecorder === 'function' && typeof navigator.mediaDevices?.getUserMedia === 'function';
  const canUseMic = window.isSecureContext && Boolean(Recognizer || recordingSupported);
  const micActive = state.status === 'preparing' || state.status === 'listening' || state.status === 'recording';

  useEffect(() => () => {
    attempt.current?.abort();
    cancelSpeech();
  }, []);

  useEffect(() => {
    if (state.status !== 'success') return;
    if (!muted) playCelebrationSound();
    const timeout = window.setTimeout(() => onComplete(20), CELEBRATION_MS);
    return () => window.clearTimeout(timeout);
  }, [muted, onComplete, state.status]);

  const readWord = () => {
    setPracticedByListening(true);
    speakText(word.toLowerCase(), 0.72);
  };

  const tryWord = async () => {
    if (!canUseMic || micActive || state.status === 'success') return;
    cancelSpeech();
    attempt.current?.abort();
    const controller = new AbortController();
    attempt.current = controller;
    const { signal } = controller;
    setState({ status: 'preparing' });
    let stream: MediaStream | undefined;
    try {
      // Permission may arrive after the player has already closed the dialog.
      stream = await navigator.mediaDevices?.getUserMedia?.({ audio: true });
      if (signal.aborted) {
        stopTracks(stream);
        return;
      }
      if (Recognizer) {
        stopTracks(stream);
        listenForWord(Recognizer, [word, ...acceptedTranscriptions], signal, setState);
      } else if (stream) {
        stopRecording.current = recordWord(stream, signal, setState);
      } else {
        setState({ status: 'unavailable' });
      }
    } catch (error) {
      stopTracks(stream);
      if (signal.aborted) return;
      controller.abort();
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'You can still listen. To speak, allow microphone access and try again.'
        : 'You can still listen. Check that a microphone is connected and try again.';
      setState({ status: 'unavailable', message });
    }
  };

  const returnToGame = () => {
    if (state.status === 'success') onComplete(20);
    else onComplete(practicedByListening ? 10 : 0);
  };

  return {
    state,
    canUseMic,
    micActive,
    recognitionSupported: Boolean(Recognizer),
    practicedByListening,
    readWord,
    readLetter: (letter: string) => speakText(letter, 0.65),
    tryWord,
    stopRecording: () => stopRecording.current?.(),
    confirmRecording: () => setState({ status: 'success' }),
    returnToGame,
  };
}
