import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkedChallenge, defaultSettings, isChallenge } from '../src/game/challenge.ts';
import { cellsBetween, matchSelection } from '../src/game/rules.ts';
import { startRound, transition } from '../src/game/engine.ts';
import {
  readSettings, readMuted, readLearningMode, readBoardSide,
  saveSettings, saveMuted, saveLearningMode, saveBoardSide,
} from '../src/services/storage.ts';

const puzzle = {
  grid: [['C','A','T'], ['D','O','G'], ['X','Y','Z']],
  placedWords: ['CAT', 'DOG'].map((word, row) => ({
    word, acceptedTranscriptions: [word], cells: [0,1,2].map(col => ({ row, col })),
  })),
};
const find = (i, now) => ({ type: 'found', item: { ...puzzle.placedWords[i], color: 'pink' }, now });
const ready = () => transition(startRound(60), { type: 'loaded', puzzle, now: 0 });

test('pauses preserve fractions, ignore paused input and settle delayed callbacks', () => {
  let round = ready();
  for (let i = 0; i < 4; i++) {
    round = transition(round, { type: 'open', panel: { kind: 'settings' }, now: i * 10000 + 900 });
    assert.equal(round.phase, 'paused');
    assert.equal(transition(round, find(0, i * 10000 + 950)), round);
    round = transition(round, { type: 'close', now: (i + 1) * 10000 });
  }
  assert.equal(round.elapsedMs, 3600);
  round = transition(round, { type: 'tick', now: 49100 });
  assert.equal(round.elapsedMs, 12700);
  round = transition(round, find(0, 96400));
  assert.equal(round.phase, 'expired');
  assert.equal(round.elapsedMs, 60000);
  assert.equal(round.found.length, 0);
});

test('a practice reward applies once and interrupted shares keep the clock paused', () => {
  let round = transition(ready(), { type: 'open', panel: { kind: 'practice', word: puzzle.placedWords[0] }, now: 250 });
  const finish = { type: 'practiceFinished', now: 4000, bonus: 20 };
  round = transition(transition(round, finish), finish);
  assert.equal(round.durationMs, 80000);
  round = transition(round, { type: 'open', panel: { kind: 'sharing' }, now: 4500 });
  round = transition(round, { type: 'shareFinished', fallback: true, now: 6000 });
  assert.equal(round.panel.kind, 'share-link');
  assert.equal(round.phase, 'paused');
  assert.equal(round.elapsedMs, 750);
});

test('only new target words count, the final match wins, and review cannot restart the clock', () => {
  let round = transition(ready(), find(0, 1000));
  round = transition(round, find(0, 1100));
  round = transition(round, { type: 'found', item: { word: 'XYZ' }, now: 1200 });
  assert.equal(round.found.length, 1);
  round = transition(round, find(1, 1300));
  assert.equal(round.phase, 'won');
  round = transition(round, { type: 'review', now: 10000 });
  round = transition(round, { type: 'open', panel: { kind: 'install' }, now: 12000 });
  round = transition(round, { type: 'close', now: 14000 });
  assert.equal(round.phase, 'reviewing');
  assert.equal(round.elapsedMs, 1300);
});

test('a puzzle can load behind settings without spending time', () => {
  const loading = transition(startRound(60), { type: 'open', panel: { kind: 'settings' }, now: 5 });
  const paused = transition(loading, { type: 'loaded', puzzle, now: 3000 });
  assert.equal(paused.phase, 'paused');
  assert.equal(transition(paused, { type: 'close', now: 5000 }).elapsedMs, 0);
  assert.equal(transition(startRound(60), { type: 'failed', now: 5000 }).phase, 'error');
});

test('challenge links have stable defaults and accept validated query or fragment settings', () => {
  const url = 'https://example.com/GlowWords/';
  assert.equal(linkedChallenge(new URL(url + '#from=games-dashboard')), null);
  const link = linkedChallenge(new URL(url + '?puzzle=owl'));
  assert.equal(link.seed, 'owl');
  assert.equal(link.settings.gridSize, defaultSettings.gridSize);
  assert.deepEqual(linkedChallenge(new URL(url + '?age=13%2B#puzzle=owl&gridSize=8&count=12&duration=60&from=games-dashboard')), {
    seed: 'owl', settings: { ageGroup: '13+', gridSize: 8, wordCount: 12, duration: 60 },
  });
  assert.equal(isChallenge({ ...defaultSettings, gridSize: -10 }), false);
  assert.equal(isChallenge({ ...defaultSettings, ageGroup: 'invalid' }), false);
});

test('existing saved preferences recover from invalid data and denied storage', t => {
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  const challenge = { ageGroup: '13+', duration: 360, wordCount: 14, gridSize: 8 };
  data.set('glowwords.challenge.v1', JSON.stringify(challenge));
  assert.deepEqual(readSettings(), challenge);
  assert.equal(readLearningMode(), true);
  saveMuted(true);
  saveLearningMode(false);
  saveBoardSide('left');
  assert.equal(readMuted(), true);
  assert.equal(readLearningMode(), false);
  assert.equal(readBoardSide(), 'left');
  data.set('glowwords.challenge.v1', '{malformed');
  data.set('glowwords.learningMode', 'invalid');
  assert.equal(readLearningMode(), true);
  assert.deepEqual(readSettings(), defaultSettings);
  Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('blocked'); } });
  assert.doesNotThrow(() => saveSettings(challenge));
  assert.doesNotThrow(() => saveLearningMode(false));
  assert.equal(readLearningMode(), true);
  assert.deepEqual(readSettings(), defaultSettings);
});

test('only unclaimed words count in either direction along a straight line', () => {
  const cat = puzzle.placedWords[0];
  assert.equal(matchSelection(puzzle, [], cat.cells), cat);
  assert.equal(matchSelection(puzzle, [], [...cat.cells].reverse()), cat);
  assert.equal(matchSelection(puzzle, [cat], cat.cells), undefined);
  const bent = cellsBetween({ row: 0, col: 0 }, { row: 1, col: 2 });
  assert.equal(matchSelection(puzzle, [], bent), undefined);
  assert.equal(matchSelection(puzzle, [], cat.cells.slice(0, 2)), undefined);
});

test('preview ignores elapsed time and moves until an explicit start, even across dialogs', () => {
  let round = transition(startRound(60), { type: 'open', panel: { kind: 'settings' }, now: 1 });
  round = transition(round, { type: 'loaded', puzzle, waitForStart: true, now: 2 });
  round = transition(round, { type: 'begin', now: 10 });
  round = transition(round, { type: 'close', now: 500 });
  round = transition(round, find(0, 70000));
  assert.equal(round.phase, 'ready');
  assert.equal(round.elapsedMs, 0);
  assert.equal(round.found.length, 0);
  round = transition(round, { type: 'begin', now: 80000 });
  round = transition(round, find(1, 80900));
  assert.equal(round.elapsedMs, 900);
  assert.equal(round.found.length, 1);
});
