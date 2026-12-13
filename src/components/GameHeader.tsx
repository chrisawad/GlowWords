import Icon from '../Icon';

interface HeaderProps {
  timeLeft: number;
  won: boolean;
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

export default function GameHeader({ timeLeft, won, spellingLastWord, muted, installed, toggleSound, onShare, onSettings, onInstall }: HeaderProps) {
  const soundLabel = muted ? 'Turn sound on' : 'Turn sound off';
  const time = formatTime(timeLeft);
  return (
    <header className="game-header">
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}icons/glow-192.png`} alt="" />
        <h1>Glow <span>Words</span></h1>
      </div>
      <div className="hud">
        <div className={`timer ${timeLeft <= 30 && !won ? 'urgent' : ''}`} aria-label={`${time} remaining`}>
          <Icon name="clock" /><strong>{time}</strong>
        </div>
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
