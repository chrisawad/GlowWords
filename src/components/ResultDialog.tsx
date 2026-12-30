import { useEffect, useRef } from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import Icon from '../Icon';
import Modal from '../Modal';
import { createWinCelebration } from '../celebration';
import { formatTime } from './GameHeader';

function WinConfetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const celebration = createWinCelebration(canvas.current!);
    celebration.play();
    return celebration.stop;
  }, []);
  return <canvas ref={canvas} className="win-confetti" aria-hidden="true" />;
}

interface ResultProps {
  won: boolean;
  found: number;
  total: number;
  elapsed: number;
  onReview: () => void;
  onReplay: () => void;
  onSettings: () => void;
}

// A touch that finishes a word can dispatch its click after the dialog opens.
// Only accept a pointer click that started here. Keyboard and AT clicks have detail 0.
function ResultButton({ onClick, ...props }: ComponentPropsWithoutRef<'button'>) {
  const pressed = useRef(false);
  return <button {...props} type="button"
    onPointerDown={event => { pressed.current = event.isPrimary && event.button === 0; }}
    onPointerCancel={() => { pressed.current = false; }}
    onBlur={() => { pressed.current = false; }}
    onClick={event => {
      const intentional = event.detail === 0 || pressed.current;
      pressed.current = false;
      if (intentional) onClick?.(event);
    }}
  />;
}

export default function ResultDialog({ won, found, total, elapsed, onReview, onReplay, onSettings }: ResultProps) {
  return (
    <Modal titleId="result-title" className="result-dialog" onDismiss={onReview}>
      {won && <WinConfetti />}
      <ResultButton className="dialog-close" onClick={onReview} aria-label="Review finished puzzle">
        <Icon name="close" />
      </ResultButton>
      <div className="trophy" aria-hidden="true">{won ? '🏆' : '⏳'}</div>
      <h2 id="result-title">{won ? 'You found every word!' : 'Time’s up!'}</h2>
      <p>{won ? 'Every word in the garden is glowing.' : 'Here’s how far you got on the word trail.'}</p>
      <div className="result-stats">
        <div><strong>{found} / {total}</strong>Words found</div>
        <div><strong>{formatTime(elapsed)}</strong>Time used</div>
      </div>
      <div className="results-actions">
        <ResultButton className="primary-button" onClick={onReplay}>Play another puzzle <Icon name="arrow" /></ResultButton>
        <ResultButton className="show-board" onClick={onReview}><Icon name="grid" />Review puzzle</ResultButton>
        <ResultButton className="quiet-button" onClick={onSettings}>Change my challenge</ResultButton>
      </div>
    </Modal>
  );
}
