import { useState } from 'react';
import type { CSSProperties } from 'react';
import Icon from '../Icon';
import type { FoundWord, PlacedWord } from '../types';

interface TrailProps {
  words: PlacedWord[];
  total: number;
  found: FoundWord[];
  disabled: boolean;
  onPractice: (word: PlacedWord) => void;
}

const chipColors = ['#a18af6', '#f2aa64', '#68c9aa', '#88aee7'];

export default function WordTrail({ words, total, found, disabled, onPractice }: TrailProps) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <section className="trail-panel" aria-labelledby="trail-title">
      <div className="trail-art" aria-hidden="true" />
      <div className="trail-body">
        <div className="trail-heading">
          <h2 id="trail-title">Word trail</h2>
          <span className="count" aria-label={`${found.length} of ${total} words found`}>{found.length} / {total}</span>
          <button className="trail-toggle" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand word list' : 'Collapse word list'} aria-expanded={!collapsed}
            aria-controls="trail-list"><Icon name="list" /></button>
        </div>
        <progress value={found.length} max={total} aria-label="Words found" />
        <div id="trail-list" hidden={collapsed}>
          <ul className="word-chips">
            {words.map((word, index) => {
              const match = found.find(item => item.word === word.word);
              const color = match?.color ?? chipColors[index % chipColors.length];
              return (
                <li key={word.word}>
                  <button className={match ? 'found-word' : ''} disabled={disabled}
                    style={{ '--chip-color': color } as CSSProperties}
                    onClick={() => onPractice(word)} aria-label={`Pause and practice ${word.word.toLowerCase()}`}>
                    <span className="word-symbol" aria-hidden="true"><Icon name={match ? 'check' : 'sound'} /></span>
                    {word.word}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="practice-tip"><Icon name="sound" />Tap a word to hear it or say it aloud.</p>
        </div>
      </div>
    </section>
  );
}
