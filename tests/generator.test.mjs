import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counts, levels, sizes } from '../src/game/challenge.ts';
import { cellsBetween } from '../src/game/rules.ts';
import { generatePuzzle } from '../src/game/generator.ts';
import { supportsChallenge } from '../src/game/vocabulary.ts';

function verifyPuzzle(puzzle, settings) {
  const { gridSize, wordCount } = settings;
  const { grid, placedWords } = puzzle;
  assert.equal(grid.length, gridSize);
  for (const row of grid) {
    assert.equal(row.length, gridSize);
    assert.ok(row.every(letter => /^[A-Z]$/.test(letter)));
  }
  assert.equal(placedWords.length, wordCount);
  assert.equal(new Set(placedWords.map(entry => entry.word)).size, wordCount);
  for (const { word, cells, acceptedTranscriptions } of placedWords) {
    assert.ok(acceptedTranscriptions.includes(word));
    assert.deepEqual(cells, cellsBetween(cells[0], cells.at(-1)));
    assert.equal(cells.map(({ row, col }) => grid[row][col]).join(''), word);
  }
}

test('every challenge can place the full word list across 2,000 seeded boards', async () => {
  for (const level of levels) {
    for (const gridSize of sizes) {
      for (const wordCount of counts) {
        const settings = { ...level, gridSize, wordCount };
        assert.ok(supportsChallenge(settings));
        for (let i = 0; i < 16; i++) {
          verifyPuzzle(await generatePuzzle(settings, { seed: 'board-' + i }), settings);
        }
      }
    }
  }
});

test('shared seeds reproduce the full board without fetching words', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected request'); });
  const settings = { ...levels.at(-1), gridSize: 8, wordCount: 14 };
  const first = await generatePuzzle(settings, { seed: 'garden' });
  assert.deepEqual(await generatePuzzle(settings, { seed: 'garden' }), first);
  assert.notDeepEqual(await generatePuzzle(settings, { seed: 'forest' }), first);
  assert.equal(fetch.mock.callCount(), 0);
});

test('normal games accept legacy words and merge cleaned transcripts from the service', async t => {
  const settings = levels[0];
  const words = [
    { word: 'cat!', acceptedTranscriptions: ['CATS', 10, null] },
    { word: 'Cat', acceptedTranscriptions: ['kit-ty'] },
    'DOG', 'TEA', 'LOG', 'ART', 'RED', 'OK', 'TOO-LONG-FOR-THE-GRID',
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ words }));
  const puzzle = await generatePuzzle(settings);
  verifyPuzzle(puzzle, settings);
  const cat = puzzle.placedWords.find(entry => entry.word === 'CAT');
  assert.deepEqual(cat.acceptedTranscriptions, ['CAT', 'CATS', 'KITTY']);
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/words?age=5-6&gridSize=8&count=6');
});

test('network failures and incomplete or impossible word lists fall back to complete puzzles', async t => {
  const settings = { ...levels.at(-1), gridSize: 8, wordCount: 14 };
  const impossible = Array.from('ABCDEFGHIJKLMN', letter => letter.repeat(8));
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  verifyPuzzle(await generatePuzzle(settings), settings);
  fetch.mock.mockImplementation(async () => Response.json(['ONE', 'ONE', 'TWO']));
  verifyPuzzle(await generatePuzzle(settings), settings);
  fetch.mock.mockImplementation(async () => Response.json(impossible));
  verifyPuzzle(await generatePuzzle(settings), settings);
});

test('invalid settings and cancellation never return a partial game', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  await assert.rejects(generatePuzzle({ ...levels[0], wordCount: 0 }), RangeError);
  await assert.rejects(generatePuzzle({ ...levels[0], gridSize: 1 }), RangeError);
  const controller = new AbortController();
  const pending = generatePuzzle(levels[0], { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(generatePuzzle(levels[0], { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});
