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
  pendingTap?: Position;
  cell: HTMLDivElement;
  downX: number;
  downY: number;
  lastEndpoint?: Position;
}

function positionAt(event: PointerEvent<HTMLDivElement>, drag: Gesture, size: number): Position | null {
  const rect = drag.cell.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  // A small wobble across a tile boundary still counts as a tap.
  const tolerance = Math.min(8, rect.width / 4);
  if (!drag.lastEndpoint && Math.hypot(event.clientX - drag.downX, event.clientY - drag.downY) < tolerance) {
    return drag.start;
  }
  const dy = (event.clientY - rect.top) / rect.height - .5;
  const dx = (event.clientX - rect.left) / rect.width - .5;
  const point = { row: drag.start.row + dy, col: drag.start.col + dx };
  return dragEndpoint(drag.start, point, size, drag.lastEndpoint);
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
  const [pointerFocus, setPointerFocus] = useState(false);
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
    // Keep a single tab stop for keyboard users without drawing a focus ring
    // over the pointer selection on browsers that give script focus :focus-visible.
    setPointerFocus(true);
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    // A saved first letter is only the start of a second tap, never a new swipe.
    gesture.current = {
      pointerId: event.pointerId, start: position, pendingTap: selection[0],
      cell: event.currentTarget, downX: event.clientX, downY: event.clientY,
    };
    setSelection([position]);
    setFeedback('');
    setMiss(false);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (disabled || !drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event, drag, puzzle.grid.length);
    const previous = drag.lastEndpoint ?? drag.start;
    if (!end || (end.row === previous.row && end.col === previous.col)) return;
    drag.lastEndpoint = end;
    setSelection(cellsBetween(drag.start, end));
  };

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const end = positionAt(event, drag, puzzle.grid.length);
    if (disabled || !end) return cancel();
    gesture.current = null;
    const tap = !drag.lastEndpoint && cellKey(drag.start) === cellKey(end);
    choose(tap ? drag.pendingTap : drag.start, end);
  };

  const interrupt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === gesture.current?.pointerId) cancel();
  };

  const onKey = (event: KeyboardEvent, position: Position) => {
    if (disabled || (gesture.current && event.key !== 'Escape')) return;
    const next = nextPosition(event.key, position, puzzle.grid.length);
    const select = event.key === 'Enter' || event.key === ' ';
    if (!next && !select && event.key !== 'Escape') return;
    event.preventDefault();
    setPointerFocus(false);
    if (next) {
      grid.current?.querySelector<HTMLElement>(`[data-row="${next.row}"][data-col="${next.col}"]`)?.focus();
      if (selection[0]) setSelection(cellsBetween(selection[0], next));
    } else if (select) {
      if (!event.repeat) choose(selection[0], position);
    } else {
      cancel();
    }
  };

  const selectedKeys = new Set(selection.map(cellKey));
  const letters = selection.map(({ row, col }) => puzzle.grid[row]?.[col]).join('');

  return <>
    <span hidden id={instructions}>Swipe a word or choose its first and last letters. Use arrow keys to move, Enter or Space to select, and Escape to cancel.</span>
    {letters && <span className="move-feedback" aria-hidden="true">{letters}</span>}
    <div
      ref={grid}
      className={`letter-board ${miss ? 'miss' : ''}`}
      data-pointer-focus={pointerFocus || undefined}
      style={{ '--grid-size': puzzle.grid.length } as CSSProperties}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={interrupt}
      onLostPointerCapture={interrupt}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setPointerFocus(false);
          cancel();
        }
      }}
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
