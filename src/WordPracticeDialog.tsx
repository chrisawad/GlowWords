import './wordPractice.css';
import Icon from './Icon';
import Modal from './Modal';
import { useWordPractice } from './hooks/useWordPractice';
import type { PracticeState } from './services/practiceAudio';

interface WordPracticeDialogProps {
  word: string;
  acceptedTranscriptions: string[];
  muted: boolean;
  onComplete: (bonusSeconds: number) => void;
}

function practiceMessage(state: PracticeState, word: string, canUseMic: boolean) {
  if (!window.isSecureContext) return 'Listen, then say the word aloud. Open Glow Words over HTTPS to use your microphone.';
  if (!canUseMic) return 'Listen, then say the word aloud. This browser supports practice without a microphone.';

  switch (state.status) {
    case 'preparing': return 'Getting the microphone ready… wait for “Go!” before speaking.';
    case 'listening': return `Go! Say “${word.toLowerCase()}” now.`;
    case 'recording': return 'Recording… say the word, then tap stop.';
    case 'review': return 'Listen back. If it sounds right, celebrate your practice!';
    case 'retry':
      return state.heard
        ? `I heard “${state.heard}”. Let’s try once more!`
        : 'I didn’t catch that. Let’s try once more!';
    case 'unavailable': return state.message ?? 'The microphone is unavailable. You can listen or try again.';
    default: return 'Tap a letter to hear it, or try the whole word.';
  }
}

export default function WordPracticeDialog({ word, acceptedTranscriptions, muted, onComplete }: WordPracticeDialogProps) {
  const {
    state, canUseMic, micActive, recognitionSupported, practicedByListening,
    readWord, readLetter, tryWord, stopRecording, confirmRecording, returnToGame,
  } = useWordPractice(word, acceptedTranscriptions, muted, onComplete);
  const { status } = state;
  const longWord = word.length >= 9;

  return (
    <Modal
      titleId="practice-title"
      descriptionId="practice-message"
      className={`practice-card ${status === 'success' ? 'practice-success' : ''} ${longWord ? 'long-word' : ''}`}
      onDismiss={returnToGame}
    >
      {status === 'success' && (
        <div className="practice-party" aria-hidden="true">
          {Array.from({ length: 32 }, (_, index) => <i key={index} />)}
        </div>
      )}

      {status !== 'success' && (
        <button className="practice-close" type="button" onClick={returnToGame} aria-label="Return to game">
          <Icon name="close" />
        </button>
      )}

      <div className="practice-mascot" aria-hidden="true">
        {status === 'success' ? '🎉' : status === 'preparing' ? '⏳' : status === 'listening' || status === 'recording' ? '👂' : '✨'}
      </div>
      <span className="practice-eyebrow">
        {status === 'success' ? 'Super speaking!' : <><Icon name="pause" />{longWord && 'Word practice · '}Timer paused</>}
      </span>
      <h2 id="practice-title">
        {status === 'success' ? 'You said it!' : longWord ? word : 'Word practice'}
      </h2>

      {status === 'success' ? (
        <>
          <div className="practice-success-word">{word}</div>
          <p id="practice-message">Amazing job! You earned <strong>20 bonus seconds.</strong></p>
          <div className="practice-bonus" aria-label="Twenty bonus seconds">+20</div>
        </>
      ) : (
        <>
          <div className="practice-letters" aria-label={`Spell ${word.toLowerCase()}`}>
            {word.split('').map((letter, index) => (
              <button
                key={`${letter}-${index}`}
                type="button"
                onClick={() => readLetter(letter)}
                disabled={micActive}
                aria-label={`Hear the letter ${letter}`}
              >
                {letter}
              </button>
            ))}
          </div>

          <p id="practice-message" className={`practice-message practice-message-${status}`} aria-live="polite">
            {practiceMessage(state, word, canUseMic)}
          </p>

          {state.status === 'review' && (
            <div className="practice-review">
              <audio controls src={state.recordingUrl} aria-label="Your word practice recording" />
              <button type="button" onClick={confirmRecording}>That sounded great!</button>
            </div>
          )}

          <div className="practice-actions">
            <button className="practice-listen" type="button" onClick={readWord} disabled={micActive}>
              <span aria-hidden="true"><Icon name="sound" /></span>
              <span><strong>Hear the word</strong><small>Listen and say it out loud</small></span>
            </button>

            <button
              className={`practice-record ${status === 'preparing' ? 'is-preparing' : ''} ${status === 'listening' || status === 'recording' ? 'is-listening' : ''}`}
              type="button"
              onClick={status === 'recording' ? stopRecording : tryWord}
              disabled={!canUseMic || status === 'preparing' || status === 'listening'}
              aria-describedby="practice-message"
            >
              <span className="record-dot" aria-hidden="true"><Icon name="mic" /></span>
              <span>
                <strong>{status === 'preparing' ? 'Getting ready…' : status === 'listening' ? 'Go! I’m listening' : status === 'recording' ? 'Stop recording' : 'Say the word'}</strong>
                <small>{!window.isSecureContext ? 'Microphone needs HTTPS' : !canUseMic ? 'Microphone unavailable' : status === 'preparing' ? 'Please wait before speaking' : recognitionSupported ? `Say “${word.toLowerCase()}”` : 'Record and listen back'}</small>
              </span>
            </button>
          </div>

          <button className="practice-return" type="button" onClick={returnToGame}>
            <Icon name="arrow" />Return to game{practicedByListening ? ' · +10 seconds' : ''}
          </button>
        </>
      )}
    </Modal>
  );
}
