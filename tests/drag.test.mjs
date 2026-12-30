import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragEndpoint } from '../src/game/drag.ts';
import { cellsBetween } from '../src/game/rules.ts';

test('a drifting swipe extends one straight line in each of the eight directions', () => {
  const start = { row: 7, col: 7 };
  for (const dr of [-1, 0, 1]) {
    for (const dc of [-1, 0, 1]) {
      if (!dr && !dc) continue;
      let end = start;
      for (const distance of [1, 2, 3, 4, 5, 6, 3, 1, 0]) {
        const expected = { row: start.row + dr * distance, col: start.col + dc * distance };
        // Cross neighboring cells on alternating sides of the word.
        const drift = distance < 2 ? 0 : distance % 2 ? -.8 : .8;
        const pointer = { row: expected.row + dc * drift, col: expected.col - dr * drift };
        end = dragEndpoint(start, pointer, 16, end);
        assert.deepEqual(end, expected);
        assert.equal(cellsBetween(start, end).length, distance + 1);
      }
    }
  }
});

test('small changes near a direction boundary do not flip the line, but a clear turn does', () => {
  const start = { row: 5, col: 5 };
  const right = { row: 5, col: 10 };
  const diagonal = { row: 9, col: 9 };
  const between = { row: 7.4, col: 10 };
  assert.deepEqual(dragEndpoint(start, between, 16, right), right);
  assert.deepEqual(dragEndpoint(start, between, 16, diagonal), diagonal);
  assert.deepEqual(dragEndpoint(start, diagonal, 16, right), diagonal);
  assert.deepEqual(dragEndpoint(start, right, 16, diagonal), right);
  assert.deepEqual(dragEndpoint(start, { row: 5, col: 2 }, 16, right), { row: 5, col: 2 });
});

test('a drag stops at the last available letter and a distant release can still cancel', () => {
  const start = { row: 2, col: 2 };
  assert.deepEqual(dragEndpoint(start, { row: 2.1, col: 8.1 }, 8), { row: 2, col: 7 });
  assert.deepEqual(dragEndpoint(start, { row: -.8, col: 2.2 }, 8), { row: 0, col: 2 });
  assert.deepEqual(dragEndpoint(start, { row: 7, col: 5 }, 8), { row: 6, col: 6 });
  assert.deepEqual(dragEndpoint({ row: 1, col: 1 }, { row: -1, col: 2.6 }, 8), { row: 0, col: 2 });
  assert.equal(dragEndpoint(start, { row: 2, col: 9 }, 8), null);
});
