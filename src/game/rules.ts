import type { FoundWord, Position, Puzzle } from '../types';

export function cellsBetween(start: Position, end: Position): Position[] {
  const rowDistance = end.row - start.row;
  const colDistance = end.col - start.col;
  const diagonal = Math.abs(rowDistance) === Math.abs(colDistance);
  const straight = rowDistance === 0 || colDistance === 0;
  if (!diagonal && !straight) return [start];

  const length = Math.max(Math.abs(rowDistance), Math.abs(colDistance)) + 1;
  const rowStep = Math.sign(rowDistance);
  const colStep = Math.sign(colDistance);
  return Array.from({ length }, (_, index) => ({
    row: start.row + rowStep * index,
    col: start.col + colStep * index,
  }));
}

export function cellKey(position: Position): string {
  return `${position.row}-${position.col}`;
}

export function matchSelection(puzzle: Puzzle, found: FoundWord[], cells: Position[]) {
  const letters = cells.map(({ row, col }) => puzzle.grid[row]?.[col]).join('');
  const reverse = [...letters].reverse().join('');
  return puzzle.placedWords.find(({ word }) =>
    (word === letters || word === reverse) && !found.some(item => item.word === word));
}

export function normalizeWord(value: string) {
  return value.toUpperCase().replace(/[^A-Z]/g, '');
}
