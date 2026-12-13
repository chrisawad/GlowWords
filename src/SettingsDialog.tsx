import { useState } from 'react';
import type { BoardSide, GameSettings } from './types';
import Icon from './Icon';
import Modal from './Modal';
import { counts, durations, isChallenge, levels, sizes } from './game/challenge';

export default function SettingsDialog({ current, boardSide, onBoardSideChange, onStart, onDismiss }: {
  boardSide: BoardSide; onBoardSideChange: (side: BoardSide) => void;
  current: GameSettings; onStart: (settings: GameSettings) => void; onDismiss: () => void;
}) {
  const [draft, setDraft] = useState(current);
  return <Modal titleId="settings-title" onDismiss={onDismiss}>
    <button type="button" className="dialog-close" onClick={onDismiss} aria-label="Close settings"><Icon name="close" /></button>
    <div className="dialog-symbol"><Icon name="settings" /></div>
    <h2 id="settings-title">Puzzle settings</h2>
    <div className="board-side-setting">
      <label htmlFor="board-side">Landscape board side</label>
      <select id="board-side" value={boardSide} onChange={event => onBoardSideChange(event.target.value as BoardSide)}>
        <option value="left">Left</option>
        <option value="right">Right</option>
      </select>
    </div>
    <p>Choose a challenge for your next word search.</p>
    <form onSubmit={event => { event.preventDefault(); if (isChallenge(draft)) onStart(draft); }}>
      <div className="setting-field">
        <label htmlFor="reading-level">Reading level</label>
        <select id="reading-level" value={draft.ageGroup} onChange={event => setDraft(levels.find(level => level.ageGroup === event.target.value)!)}>
          {levels.map(level => <option key={level.ageGroup} value={level.ageGroup}>Age {level.ageGroup.replace('-', '–')} · {level.label}</option>)}
        </select>
      </div>
      <div className="tune-grid">
        <div className="setting-field">
          <label htmlFor="round-time">Time</label>
          <select id="round-time" value={draft.duration} onChange={e => setDraft({ ...draft, duration: +e.target.value })}>{durations.map(n => <option key={n} value={n}>{n / 60} min</option>)}</select>
        </div>
        <div className="setting-field">
          <label htmlFor="word-count">Words</label>
          <select id="word-count" value={draft.wordCount} onChange={e => setDraft({ ...draft, wordCount: +e.target.value })}>{counts.map(n => <option key={n}>{n}</option>)}</select>
        </div>
        <div className="setting-field">
          <label htmlFor="grid-size">Grid</label>
          <select id="grid-size" value={draft.gridSize} onChange={e => setDraft({ ...draft, gridSize: +e.target.value })}>{sizes.map(n => <option key={n} value={n}>{n} × {n}</option>)}</select>
        </div>
      </div>
      <button className="primary-button" disabled={!isChallenge(draft)}>Start new puzzle <Icon name="arrow" /></button>
    </form>
    <button type="button" className="quiet-button" onClick={onDismiss}>Back to current puzzle</button>
  </Modal>;
}
