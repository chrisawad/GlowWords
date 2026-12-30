import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { dragEndpoint } from './game/drag';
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
  pressed: Position;
  cell: HTMLDivElement;
  end: Position;
  secondTap: boolean;
}

function positionAt(event: PointerEvent<HTMLDivElement>, drag: Gesture, size: number): Position | null {
  const rect = drag.cell.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const dy = (event.clientY - rect.top) / rect.height - .5;
  const dx = (event.clientX - rect.left) / rect.width - .5;
  // A second tap should choose precisely the letter the player pressed.
  if (drag.secondTap && Math.abs(dy) < .5 && Math.abs(dx) < .5) return drag.pressed;
  const point = { row: drag.pressed.row + dy, col: drag.pressed.col + dx };
  return dragEndpoint(drag.start, point, size, drag.end);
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

// One unit per cell keeps the endpoints centered at every grid size and orientation.
function WordPath({ cells, color }: { cells: Position[]; color?: string }) {
  const first = cells[0];
  const last = cells.at(-1);
  if (!first || !last) return null;
  const ends = { x1: first.col + .5, y1: first.row + .5, x2: last.col + .5, y2: last.row + .5 };
  return <g>
    <line {...ends} stroke="var(--paper)" strokeWidth={color ? .82 : .96} />
    {!color && <line {...ends} stroke="#5a388a" strokeWidth=".90" />}
    <line {...ends} stroke={color ?? '#e3d2ff'} strokeWidth=".76" />
  </g>;
}

export default function Board({ puzzle, found, onFound, disabled }: BoardProps) {
  const instructions = useId();
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [focusKey, setFocusKey] = useState(cellKey({ row: 0, col: 0 }));
  const [selection, setSelection] = useState<Position[]>([]);
  const [feedback, setFeedback] = useState('');
  const [miss, setMiss] = useState(false);

  const foundCells = useMemo(() => new Set(found.flatMap(item => item.cells.map(cellKey))), [found]);

  useEffect(() => {
    if (!miss) return;
    const timeout = window.setTimeout(() => setMiss(false), 1700);
    return () => window.clearTimeout(timeout);
  }, [miss]);

  const cancel = () => {
    gesture.current = null;
    setMiss(false);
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
    const cells = cellsBetween(start, position);
    gesture.current = {
      pointerId: event.pointerId, start, pressed: position, cell: event.currentTarget,
      end: cells.at(-1)!, secondTap: selection.length > 0,
    };
    setSelection(cells);
    setMiss(false);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (disabled || !drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event, drag, puzzle.grid.length);
    if (!end || (end.row === drag.end.row && end.col === drag.end.col)) return;
    const cells = cellsBetween(drag.start, end);
    drag.end = cells.at(-1)!;
    setSelection(cells);
  };

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event, drag, puzzle.grid.length);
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
  const letters = selection.map(({ row, col }) => puzzle.grid[row]?.[col]).join('');

  return <>
    <span hidden id={instructions}>Swipe a word or choose its first and last letters. Use arrow keys to move, Enter or Space to select, and Escape to cancel.</span>
    {letters && <span className="move-feedback" aria-hidden="true">{letters}</span>}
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
            const selected = selectedKeys.has(key);
            const cellStyle = { '--cell-hue': (rowIndex * 41 + colIndex * 53 + 264) % 360 } as CSSProperties;
            return (
              <div
                key={key}
                className={`letter-cell ${selected ? 'selecting' : ''} ${foundCells.has(key) ? 'found-cell' : ''}`}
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
      <svg className="word-paths" aria-hidden="true" viewBox={`0 0 ${puzzle.grid.length} ${puzzle.grid.length}`} strokeLinecap="round">
        {found.map(item => <WordPath key={item.word} cells={item.cells} color={item.color} />)}
        <WordPath cells={selection} />
      </svg>
    </div>
    <span className="board-feedback" data-miss={miss || undefined} role="status">{feedback}</span>
  </>;
}
