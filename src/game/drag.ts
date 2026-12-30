import type { Position } from '../types';

const directionStep = Math.PI / 4;
const keepDirection = Math.cos(Math.PI / 6);

// Pointer coordinates are in cells, with integer values at letter centers.
// Keep the puzzle rules exact by snapping only the endpoint of a drag.
export function dragEndpoint(start: Position, point: Position, size: number, previous = start): Position | null {
  const last = size - 1;
  // Allow an extra cell of finger travel beyond the board. Releasing farther
  // away still cancels, and projecting never extends the highlight off the grid.
  if (point.row < -1.5 || point.row > last + 1.5 || point.col < -1.5 || point.col > last + 1.5) return null;
  const row = Math.max(0, Math.min(last, point.row)) - start.row;
  const col = Math.max(0, Math.min(last, point.col)) - start.col;
  if (Math.abs(row) < .5 && Math.abs(col) < .5) return start;

  // The eight directions meet halfway at 22.5°. Hold the current line until
  // the finger turns 30° so small movements at that boundary don't flicker.
  const angle = Math.atan2(row, col);
  let direction = Math.round(angle / directionStep) * directionStep;
  if (previous.row !== start.row || previous.col !== start.col) {
    const prior = Math.atan2(previous.row - start.row, previous.col - start.col);
    if (Math.cos(angle - prior) >= keepDirection) direction = prior;
  }
  const dr = Math.round(Math.sin(direction));
  const dc = Math.round(Math.cos(direction));
  // Project onto the chosen line. A diagonal step moves one cell on both axes.
  const steps = Math.round((row * dr + col * dc) / (dr * dr + dc * dc));
  const length = Math.min(
    Math.max(1, steps),
    dr === 0 ? last : dr > 0 ? last - start.row : start.row,
    dc === 0 ? last : dc > 0 ? last - start.col : start.col,
  );
  return { row: start.row + length * dr, col: start.col + length * dc };
}
