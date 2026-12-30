import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import Icon from '../Icon';
import type { FoundWord, PlacedWord } from '../types';

interface TrailProps {
  words: PlacedWord[];
  total: number;
  found: FoundWord[];
  loading: boolean;
  disabled: boolean;
  onBegin?: (event: MouseEvent<HTMLButtonElement>) => void;
  onReplay?: () => void;
  onPractice?: (word: PlacedWord) => void;
}

// The last row can move even if the list's own height stays fixed (font load, rotation).
function useListOverflow(wordCount: number) {
  const list = useRef<HTMLUListElement>(null);
  const [direction, setDirection] = useState<'up' | 'down' | null>(null);
  useLayoutEffect(() => {
    const element = list.current!;
    const space = element.parentElement!;
    const updateDirection = () => {
      const clipped = element.scrollHeight > element.clientHeight + 1;
      const atEnd = element.scrollHeight - element.clientHeight - element.scrollTop <= 1;
      setDirection(clipped ? (atEnd ? 'up' : 'down') : null);
    };
    const measure = () => {
      // Leave the space below the final whole row outside the scroll area.
      // A max-height here would keep the list short after rotating back.
      const height = space.clientHeight;
      if (height && element.firstElementChild && element.scrollHeight > height + 1) {
        const first = element.firstElementChild.getBoundingClientRect().top;
        let bottom = 0;
        for (const item of element.children) {
          const edge = item.getBoundingClientRect().bottom - first;
          if (edge > height + .5) break;
          bottom = edge;
        }
        element.style.marginBottom = `${bottom ? Math.max(0, height - bottom) : 0}px`;
      } else {
        element.style.removeProperty('margin-bottom');
      }
      updateDirection();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    resize.observe(space);
    for (const item of element.children) resize.observe(item);
    element.addEventListener('scroll', updateDirection);
    measure();
    return () => {
      resize.disconnect();
      element.removeEventListener('scroll', updateDirection);
    };
  }, [wordCount]);
  return { list, direction };
}

export default function WordTrail({ words, total, found, loading, disabled, onBegin, onReplay, onPractice }: TrailProps) {
  const { list, direction } = useListOverflow(words.length);
  const showGesture = !onPractice || !found.length;
  const compact = words.length === 8 && words.every(({ word }) => word.length <= 7);

  return (
    <section className="trail-panel" aria-labelledby="trail-title">
      <div className="trail-art" aria-hidden="true" />
      <div className="trail-body">
        <div className="trail-heading">
          <h2 id="trail-title">Word trail</h2>
          <div className="segments" role="progressbar" aria-label="Words found" aria-valuemin={0}
            aria-valuemax={total} aria-valuenow={found.length} aria-valuetext={`${found.length} of ${total} words found`}>
            {Array.from({ length: total }, (_, index) => <i key={index} className={index < found.length ? 'earned' : undefined} />)}
            <span className="count" aria-hidden="true">{found.length} of {total}<span> found</span></span>
          </div>
        </div>
        <div className="trail-list" data-compact={compact || undefined}>
          <div className="word-window" style={{ '--word-count': total } as CSSProperties}>
            <ul className="word-chips" ref={list}
              tabIndex={direction && (disabled || !onPractice) ? 0 : undefined} aria-label="Puzzle words">
              {loading && Array.from({ length: total }, (_, index) => <li key={index} className="skeleton" aria-hidden="true" />)}
              {words.map(word => {
                const match = found.find(item => item.word === word.word);
                const label = word.word.toLowerCase() + (match ? ', found' : '');
                const chip = match ? 'word-chip found-word' : 'word-chip';
                const content = <>
                  {match ? <span className="word-symbol" role="img" aria-label="Found"><Icon name="check" /></span>
                    : onPractice && !disabled && <span className="word-symbol"><Icon name="sound" /></span>}
                  {word.word}
                </>;
                return (
                  <li key={word.word} style={match ? { '--chip-color': match.color } as CSSProperties : undefined}>
                    {onPractice ? (
                      <button className={chip} disabled={disabled} onClick={() => onPractice(word)}
                        aria-label={disabled ? label : `Pause and practice ${label}`}>{content}</button>
                    ) : <span className={chip}>{content}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="trail-caption">
            {direction && <p className="scroll-note" data-direction={direction}>
              <span>Scroll {direction}<span className="scroll-detail"> for more words</span></span> <Icon name="arrow" />
            </p>}
            {words.length > 0 && (!disabled || onBegin) && (
              <p className="practice-tip" aria-hidden={!!direction}>
                <span className="tip-default">
                  <Icon name={showGesture ? 'hand' : 'sound'} />
                  {showGesture ? <>
                    <span className="pointer-tip">Drag or pick the first and last letters.</span>
                    <span className="touch-tip">Swipe or tap the first and last letters.</span>
                    <span className="short-tip">Swipe or tap both ends</span>
                  </> : <>
                    <span className="pointer-tip">Choose a word to hear it or practice.</span>
                    <span className="touch-tip">Tap a word to hear it or practice.</span>
                    <span className="short-tip">Tap a word to practice</span>
                  </>}
                </span>
                <span className="tip-keys">Arrows move · Enter picks · Esc cancels</span>
              </p>
            )}
          </div>
        </div>
        {onBegin && <button className="begin" onClick={onBegin}><Icon name="play" />Start round</button>}
        {onReplay && <button className="replay-link" onClick={onReplay}>Play another puzzle <Icon name="arrow" /></button>}
      </div>
    </section>
  );
}
