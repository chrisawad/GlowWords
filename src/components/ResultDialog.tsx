import { useEffect, useRef } from 'react';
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

export default function ResultDialog({ won, found, total, elapsed, onReview, onReplay, onSettings }: ResultProps) {
  return (
    <Modal titleId="result-title" className="result-dialog" onDismiss={onReview}>
      {won && <WinConfetti />}
      <button className="dialog-close" onClick={onReview} aria-label="Review finished puzzle">
        <Icon name="close" />
      </button>
      <div className="trophy" aria-hidden="true">{won ? '🏆' : '⏳'}</div>
      <h2 id="result-title">{won ? 'You found every spark!' : 'Time’s up!'}</h2>
      <p>{won ? 'Every word in the garden is glowing.' : 'Here’s how far you got on the word trail.'}</p>
      <div className="result-stats">
        <div><strong>{found} / {total}</strong>Words found</div>
        <div><strong>{formatTime(elapsed)}</strong>Time used</div>
      </div>
      <button className="primary-button" onClick={onReplay}>Play another puzzle <Icon name="arrow" /></button>
      <button className="quiet-button" onClick={onSettings}>Change my challenge</button>
    </Modal>
  );
}
