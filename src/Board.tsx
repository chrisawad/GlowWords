import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { cellKey, cellsBetween, matchSelection } from './game/rules';
import type { FoundWord, Position, Puzzle } from './types';
import './Board.css';

const COLORS = ['#ff7599', '#38cbb2', '#f4bc55', '#a590f9', '#79cbed', '#e78ddb', '#a3ce6c'] as const;

interface BoardProps {
  puzzle: Puzzle;
  found: FoundWord[];
  onFound: (found: FoundWord) => void;
  disabled: boolean;
}

interface Gesture {
  pointerId: number;
  start: Position;
  secondTap: boolean;
}

function positionAt(event: PointerEvent<HTMLDivElement>): Position | null {
  // Pointer capture keeps delivering events to the first letter even after the pointer moves.
  const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-cell]');
  if (!cell || !event.currentTarget.contains(cell)) return null;
  return { row: Number(cell.dataset.row), col: Number(cell.dataset.col) };
}

function nextPosition(key: string, { row, col }: Position, size: number): Position | null {
  switch (key) {
    case 'ArrowDown': return { row: Math.min(size - 1, row + 1), col };
    case 'ArrowUp': return { row: Math.max(0, row - 1), col };
    case 'ArrowRight': return { row, col: Math.min(size - 1, col + 1) };
    case 'ArrowLeft': return { row, col: Math.max(0, col - 1) };
    case 'Home': return { row, col: 0 };
    case 'End': return { row, col: size - 1 };
    default: return null;
  }
}

function nextColor(found: FoundWord[]) {
  const used = new Set(found.map(item => item.color));
  const unused = COLORS.filter(color => !used.has(color));
  const choices = unused.length ? unused : COLORS;
  return choices[Math.floor(Math.random() * choices.length)] ?? COLORS[0];
}

export default function Board({ puzzle, found, onFound, disabled }: BoardProps) {
  const instructions = useId();
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [focusKey, setFocusKey] = useState(cellKey({ row: 0, col: 0 }));
  const [selection, setSelection] = useState<Position[]>([]);
  const [feedback, setFeedback] = useState('');
  const [miss, setMiss] = useState(false);

  const foundByCell = useMemo(() => {
    const map = new Map<string, string>();
    found.forEach(item => item.cells.forEach(cell => map.set(cellKey(cell), item.color)));
    return map;
  }, [found]);

  useEffect(() => {
    if (!miss) return;
    const timeout = window.setTimeout(() => setMiss(false), 360);
    return () => window.clearTimeout(timeout);
  }, [miss]);

  const cancel = () => {
    gesture.current = null;
    setSelection([]);
    setFeedback('');
  };

  useEffect(() => {
    if (disabled) {
      cancel();
      return;
    }
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, [disabled]);

  const choose = (start: Position | undefined, end: Position) => {
    if (!start) {
      setSelection([end]);
      setMiss(false);
      setFeedback('First letter selected. Choose the last letter.');
      return;
    }

    const cells = cellsBetween(start, end);
    const match = matchSelection(puzzle, found, cells);
    setSelection([]);
    if (match) {
      onFound({ word: match.word, color: nextColor(found), cells });
      setFeedback(`Found ${match.word}.`);
    } else if (cellKey(start) === cellKey(end)) {
      setFeedback('Selection canceled.');
    } else {
      setFeedback('Try another word.');
      setMiss(true);
    }
  };

  const begin = (event: PointerEvent<HTMLDivElement>, position: Position) => {
    if (disabled || event.button !== 0 || gesture.current) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const start = selection[0] ?? position;
    gesture.current = { pointerId: event.pointerId, start, secondTap: selection.length > 0 };
    setSelection(cellsBetween(start, position));
    setMiss(false);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (disabled || !drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event);
    if (end) setSelection(cellsBetween(drag.start, end));
  };

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event);
    if (disabled || !end) return cancel();
    gesture.current = null;
    const firstTap = !drag.secondTap && cellKey(drag.start) === cellKey(end);
    choose(firstTap ? undefined : drag.start, end);
  };

  const interrupt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === gesture.current?.pointerId) cancel();
  };

  const onKey = (event: KeyboardEvent, position: Position) => {
    if (disabled) return;
    if (event.key === 'Escape') {
      cancel();
      return;
    }
    if (gesture.current) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) choose(selection[0], position);
      return;
    }
    const next = nextPosition(event.key, position, puzzle.grid.length);
    if (!next) return;
    event.preventDefault();
    grid.current?.querySelector<HTMLElement>(`[data-row="${next.row}"][data-col="${next.col}"]`)?.focus();
    if (selection[0]) setSelection(cellsBetween(selection[0], next));
  };

  const selectedKeys = new Set(selection.map(cellKey));

  return <>
    <span hidden id={instructions}>Swipe a word or choose its first and last letters. Use arrow keys to move, Enter or Space to select, and Escape to cancel.</span>
    <div
      ref={grid}
      className={`letter-board ${miss ? 'miss' : ''}`}
      style={{ '--grid-size': puzzle.grid.length } as CSSProperties}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={interrupt}
      onLostPointerCapture={interrupt}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) cancel(); }}
      onContextMenu={event => event.preventDefault()}
      role="grid"
      aria-label="Word search letter grid"
      aria-describedby={instructions}
      aria-multiselectable="true"
      aria-disabled={disabled}
    >
      {puzzle.grid.map((row, rowIndex) => (
        <div role="row" key={rowIndex}>
          {row.map((letter, colIndex) => {
            const position = { row: rowIndex, col: colIndex };
            const key = cellKey(position);
            const foundColor = foundByCell.get(key);
            const selected = selectedKeys.has(key);
            const cellStyle = {
              '--cell-hue': (rowIndex * 41 + colIndex * 53 + 264) % 360,
              '--found-color': foundColor,
            } as CSSProperties;
            return (
              <div
                key={key}
                className={`letter-cell ${selected ? 'selecting' : ''} ${foundColor ? 'found-cell' : ''}`}
                style={cellStyle}
                data-cell="true"
                data-row={rowIndex}
                data-col={colIndex}
                role="gridcell"
                aria-selected={selected}
                tabIndex={!disabled && key === focusKey ? 0 : -1}
                onFocus={() => setFocusKey(key)}
                onPointerDown={event => begin(event, position)}
                onKeyDown={event => onKey(event, position)}
                onClick={event => { if (!disabled && event.detail === 0) choose(selection[0], position); }}
              >
                <span>{letter}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
    <span className="board-feedback" role="status">{feedback}</span>
  </>;
}
