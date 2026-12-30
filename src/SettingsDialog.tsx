import { useState } from 'react';
import type { BoardSide, GameSettings } from './types';
import Icon from './Icon';
import Modal from './Modal';
import { counts, durations, isChallenge, levels, sizes } from './game/challenge';

interface SettingsProps {
  current: GameSettings;
  boardSide: BoardSide;
  onBoardSideChange: (side: BoardSide) => void;
  learningMode: boolean;
  onLearningModeChange: (enabled: boolean) => void;
  onStart: (settings: GameSettings) => void;
  onDismiss: () => void;
}

function LayoutPreview({ side }: { side: BoardSide }) {
  return (
    <svg className="layout-preview" viewBox="0 0 66 43" aria-hidden="true">
      <rect x="1" y="1" width="64" height="41" rx="7" fill="#3e3258" />
      <g transform={side === 'right' ? 'translate(26 4)' : 'translate(4 4)'}>
        <rect width="35" height="35" rx="4" fill="#fff8e5" />
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x={5 + (i % 3) * 9} y={5 + Math.floor(i / 3) * 9}
            width="7" height="7" rx="1.6" fill={i % 4 === 0 ? '#fa7697' : '#b399e9'} />
        ))}
      </g>
      <g transform={side === 'right' ? 'translate(5 8)' : 'translate(43 8)'} fill="#d4c3f4">
        <rect width="18" height="5" rx="2" fill="#ffda86" />
        <rect y="9" width="18" height="4" rx="2" />
        <rect y="16" width="18" height="4" rx="2" />
        <rect y="23" width="13" height="4" rx="2" />
      </g>
    </svg>
  );
}

export default function SettingsDialog({
  current, boardSide, onBoardSideChange, learningMode, onLearningModeChange, onStart, onDismiss,
}: SettingsProps) {
  const [draft, setDraft] = useState(current);
  return <Modal titleId="settings-title" className="puzzle-options" onDismiss={onDismiss}>
    <button type="button" className="dialog-close" onClick={onDismiss} aria-label="Close settings"><Icon name="close" /></button>
    <div className="dialog-heading">
      <div className="dialog-symbol"><Icon name="settings" /></div>
      <h2 id="settings-title">Puzzle settings</h2>
    </div>
    <form onSubmit={event => { event.preventDefault(); if (isChallenge(draft)) onStart(draft); }}>
      <div className="play-options">
        <button type="button" role="switch" aria-checked={learningMode} className="learning-setting"
          aria-labelledby="learning-title" aria-describedby="learning-hint"
          onClick={() => onLearningModeChange(!learningMode)}>
          <span id="learning-title">Learning mode</span>
          <span id="learning-hint">Hear words spelled out. Practice for bonus time.</span>
          <span className="learning-switch" aria-hidden="true">{learningMode ? 'On' : 'Off'}</span>
        </button>
        <fieldset className="board-side-setting" aria-describedby="side-hint">
          <legend>Landscape board side</legend>
          <span id="side-hint">Changes immediately</span>
          <div className="side-choices">
            {(['left', 'right'] as const).map(side => (
              <label key={side}>
                <input type="radio" name="board-side" value={side} checked={boardSide === side}
                  onChange={() => onBoardSideChange(side)} />
                <span className="side-choice">
                  <LayoutPreview side={side} />
                  <span>{side === 'left' ? 'Left' : 'Right'}</span>
                  <span className="side-check"><Icon name="check" /></span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <fieldset className="next-puzzle">
        <legend>Next puzzle</legend>
        <div className="setting-field">
          <label htmlFor="reading-level">Reading level</label>
          <select id="reading-level" value={draft.ageGroup} onChange={event => setDraft(levels.find(level => level.ageGroup === event.target.value)!)}>
            {levels.map(level => <option key={level.ageGroup} value={level.ageGroup}>Age {level.ageGroup.replace('-', '–')} · {level.label}</option>)}
          </select>
        </div>
        <div className="tune-grid">
          <div className="setting-field">
            <label htmlFor="round-time">Time</label>
            <select id="round-time" value={draft.duration} onChange={e => setDraft({ ...draft, duration: +e.target.value })}>
              {durations.map(n => <option key={n} value={n}>{n / 60} min</option>)}
            </select>
          </div>
          <div className="setting-field">
            <label htmlFor="word-count">Words</label>
            <select id="word-count" value={draft.wordCount} onChange={e => setDraft({ ...draft, wordCount: +e.target.value })}>
              {counts.map(n => <option key={n}>{n}</option>)}
            </select>
          </div>
          <div className="setting-field">
            <label htmlFor="grid-size">Grid</label>
            <select id="grid-size" value={draft.gridSize} onChange={e => setDraft({ ...draft, gridSize: +e.target.value })}>
              {sizes.map(n => <option key={n} value={n}>{n} × {n}</option>)}
            </select>
          </div>
        </div>
      </fieldset>
      <div className="settings-actions">
        <button className="primary-button" disabled={!isChallenge(draft)}>Start new puzzle <Icon name="arrow" /></button>
        <button type="button" className="quiet-button" onClick={onDismiss}>Back to current puzzle</button>
      </div>
    </form>
  </Modal>;
}
