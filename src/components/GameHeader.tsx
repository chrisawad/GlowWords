import type { ReactNode } from 'react';
import Icon from '../Icon';

interface HeaderProps {
  timer?: ReactNode;
  spellingLastWord: boolean;
  muted: boolean;
  installed: boolean;
  toggleSound: () => void;
  onShare: () => void;
  onSettings: () => void;
  onInstall: () => void;
}

export function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function RoundTimer({ timeLeft, won }: { timeLeft: number; won: boolean }) {
  const time = formatTime(timeLeft);
  const urgent = timeLeft <= 30 && !won;
  return (
    <div className={urgent ? 'timer urgent' : 'timer'} role="timer" aria-label={`${time} remaining`}>
      {urgent ? <span aria-hidden="true">!</span> : <Icon name="clock" />}
      <strong>{time}</strong>
    </div>
  );
}

export default function GameHeader({ timer, spellingLastWord, muted, installed, toggleSound, onShare, onSettings, onInstall }: HeaderProps) {
  const soundLabel = muted ? 'Turn sound on' : 'Turn sound off';
  return (
    <header className="game-header">
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}icons/glow-192.png`} alt="" />
        <h1>Glow <span>Words</span></h1>
      </div>
      <div className="hud">
        {timer}
        <button className="hud-button" onClick={toggleSound} aria-label={soundLabel} title={soundLabel}>
          <Icon name={muted ? 'muted' : 'sound'} />
        </button>
        <button className="hud-button share-button" disabled={spellingLastWord} onClick={onShare} aria-label="Share Glow Words" title="Share Glow Words">
          <Icon name="share" /><span>Share</span>
        </button>
        <button className="hud-button" disabled={spellingLastWord} onClick={onSettings} aria-haspopup="dialog" aria-label="Settings" title="Settings">
          <Icon name="settings" />
        </button>
        {!installed && (
          <button className="hud-button install-button" disabled={spellingLastWord} onClick={onInstall} aria-haspopup="dialog" aria-label="Install Glow Words" title="Install Glow Words">
            <Icon name="install" /><span>Install</span>
          </button>
        )}
      </div>
    </header>
  );
}
