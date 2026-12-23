import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, devices } from 'playwright-core';

const origin = 'http://127.0.0.1:4173';
const base = origin + '/GlowWords/';
let browser;
let server;
before(async () => {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--base', '/GlowWords/', '--host', '127.0.0.1', '--strictPort'], { stdio: 'inherit' });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    await delay(100);
  }
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-fake-device-for-media-stream'] });
});
after(async () => { await browser?.close(); server?.kill(); });

async function openPuzzle(t, { url = base, start = true, beforeVisit, initArg, mockClock = false, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  t.after(() => context.close());
  if (beforeVisit) await context.addInitScript(beforeVisit, initArg);
  const page = await context.newPage();
  if (mockClock) await page.clock.install();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(url);
  if (start) await page.getByRole('button', { name: 'Start round' }).click();
  await page.locator('[data-cell]').first().waitFor();
  return { page, context };
}

async function wordMoves(page) {
  await page.getByRole('grid').scrollIntoViewIfNeeded();
  return page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-cell]')];
    const size = Math.sqrt(cells.length);
    const center = cell => {
      const box = cell.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    return [...document.querySelectorAll('.word-chips button')].map(button => {
      const word = button.textContent.trim();
      for (const cell of cells) {
        for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
          if (!dr && !dc) continue;
          let end;
          if ([...word].every((letter, i) => {
            const row = Number(cell.dataset.row) + dr * i;
            const col = Number(cell.dataset.col) + dc * i;
            if (row < 0 || col < 0 || row >= size || col >= size) return false;
            end = cells[row * size + col];
            return end.textContent === letter;
          })) return [center(cell), center(end)];
        }
      }
      throw Error('Word missing from board: ' + word);
    });
  });
}

async function solve(page, wordCount) {
  const moves = await wordMoves(page);
  for (const [start, end] of moves.slice(0, wordCount)) {
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end, { steps: 6 });
    await page.mouse.up();
  }
}

test('settings and practice pause the current puzzle, and new settings survive reload', async t => {
  const { page } = await openPuzzle(t, { mockClock: true });
  const board = page.getByRole('grid');
  const original = await board.textContent();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('dialog', { name: 'Puzzle settings' }).waitFor();
  const time = await page.locator('.timer').textContent();
  await page.getByLabel('Reading level').selectOption('5-6');
  await page.clock.runFor(3200);
  assert.equal(await page.locator('.timer').textContent(), time);
  await page.keyboard.press('Escape');
  assert.equal(await board.textContent(), original);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Settings');
  await page.getByRole('button', { name: /^Pause and practice/ }).first().click();
  await page.locator('.practice-card').waitFor();
  const practiceTime = await page.locator('.timer').textContent();
  await page.clock.runFor(2200);
  assert.equal(await page.locator('.timer').textContent(), practiceTime);
  await page.getByRole('button', { name: 'Return to game', exact: true }).last().click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Reading level').selectOption('5-6');
  await page.getByLabel('Time', { exact: true }).selectOption('60');
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length === 64);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.reload();
  assert.equal(await page.locator('dialog.install-dialog[open]').count(), 0);
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await page.getByRole('gridcell').count(), 64);
  assert.equal(await page.getByRole('button', { name: 'Turn sound on' }).count(), 1);
  await page.clock.runFor(61000);
  await page.getByRole('heading', { name: 'Time’s up!' }).waitFor();
  assert.equal(await page.locator('.win-confetti').count(), 0);
});

test('sharing the public game link pauses the puzzle until the native sheet closes', async t => {
  const { page } = await openPuzzle(t, { beforeVisit: () => {
    Object.defineProperty(navigator, 'share', { value: data => new Promise((resolve, reject) => {
      window.shareRequest = { data, active: navigator.userActivation.isActive, resolve, reject };
    }) });
  } });
  const share = page.getByRole('button', { name: 'Share Glow Words' });
  await share.click();
  assert.deepEqual(await page.evaluate(() => window.shareRequest.data),
    { title: 'Glow Words', url: 'https://words.chrisawad.com/' });
  assert.ok(await page.evaluate(() => window.shareRequest.active));
  const time = await page.locator('.timer').textContent();
  await delay(1250);
  assert.equal(await page.locator('.timer').textContent(), time);
  await page.evaluate(() => window.shareRequest.reject(new DOMException('Canceled', 'AbortError')));
  await page.waitForFunction(previous => document.querySelector('.timer').textContent !== previous, time);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await share.click();
  await page.evaluate(() => window.shareRequest.resolve());
  assert.equal(await page.getByRole('dialog').count(), 0);
  await share.click();
  await page.evaluate(() => window.shareRequest.reject(new DOMException('Blocked', 'NotAllowedError')));
  await page.getByRole('dialog', { name: 'Share Glow Words' }).waitFor();
});

test('sharing without a system sheet supports clipboard and manual copying', async t => {
  const { page, context } = await openPuzzle(t, { beforeVisit: () => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const share = page.locator('header').getByRole('button', { name: 'Share Glow Words' });
  const icon = share.locator('svg');
  const label = share.getByText('Share', { exact: true });
  for (const [width, height] of [[320, 640], [351, 640], [375, 812], [390, 844], [412, 915], [421, 915], [568, 320], [686, 320], [740, 360], [844, 390], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await icon.isVisible() && await label.isVisible(), `share icon and label at ${width} × ${height}`);
    const [buttonBox, iconBox, labelBox] = await Promise.all([share.boundingBox(), icon.boundingBox(), label.boundingBox()]);
    assert.ok(buttonBox.x <= iconBox.x && iconBox.x + iconBox.width <= labelBox.x
      && labelBox.x + labelBox.width <= buttonBox.x + buttonBox.width, 'share icon beside label inside button');
    assert.ok(await page.locator('.hud').evaluate(hud => {
      const header = hud.parentElement.getBoundingClientRect();
      return [...hud.children].every(control => {
        const box = control.getBoundingClientRect();
        return box.left >= header.left - 1 && box.right <= header.right + 1
          && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
      });
    }), `header at ${width} × ${height}`);
    await share.click({ trial: true });
  }
  await share.click();
  const dialog = page.getByRole('dialog', { name: 'Share Glow Words' });
  const field = dialog.getByLabel('Game link');
  const url = 'https://words.chrisawad.com/';
  assert.equal(await field.inputValue(), url);
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await dialog.getByText('Link copied.').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await dialog.getByText(/selected link/).waitFor();
  assert.ok(await field.evaluate(input => input === document.activeElement
    && input.selectionStart === 0 && input.selectionEnd === input.value.length));
  await page.keyboard.press('Escape');
  assert.ok(await share.evaluate(button => button === document.activeElement));
});

test('the celebration waits for the final word, spelling and repetition, then plays once', async t => {
  const { page } = await openPuzzle(t, { mockClock: true });
  await page.evaluate(() => {
    window.voices = 0;
    window.trumpets = 0;
    window.spoken = [];
    Object.defineProperty(speechSynthesis, 'speaking', { value: true });
    speechSynthesis.speak = utterance => window.spoken.push(utterance);
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.voices++; return start.apply(this, args); };
    const tone = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.trumpets++; return tone.apply(this, args); };
  });
  const words = await page.locator('.word-chips button').allTextContents();
  await solve(page);
  const expectedSpeech = words.flatMap(word => [word.toLowerCase(), ...word, word.toLowerCase()]);
  await page.waitForFunction(length => window.spoken.length === length, expectedSpeech.length);
  assert.deepEqual(await page.evaluate(() => window.spoken.map(part => part.text)), expectedSpeech);
  assert.equal(await page.locator('.found-word').count(), 8);
  const time = await page.locator('.timer').innerText();
  await page.evaluate(() => {
    for (const part of window.spoken.slice(0, -1)) part.dispatchEvent(new Event('end'));
    window.spoken.at(-1).dispatchEvent(new Event('start'));
  });
  await page.clock.runFor(11000);
  assert.equal(await page.locator('.timer').innerText(), time);
  assert.equal(await page.locator('.result-dialog, .win-confetti').count(), 0);
  assert.deepEqual(await page.evaluate(() => [window.voices, window.trumpets]), [0, 0]);
  await page.evaluate(() => {
    window.spoken.at(-1).dispatchEvent(new Event('end'));
    window.spoken.at(-1).dispatchEvent(new Event('error'));
  });
  await page.getByRole('dialog', { name: 'You found every spark!' }).waitFor();
  await page.waitForFunction(() => window.voices === 1 && window.trumpets > 0);
  assert.equal(await page.locator('.win-confetti').count(), 1);
  await page.getByRole('button', { name: 'Play another puzzle' }).click();
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await page.locator('.found-word').count(), 0);
  assert.equal(await page.locator('dialog').count(), 0);
});

test('muting during the last word reveals the win immediately and ignores late speech events', async t => {
  const { page } = await openPuzzle(t, { mockClock: true });
  await page.evaluate(() => {
    speechSynthesis.speak = part => { window.lastPart = part; };
    window.winSounds = 0;
    AudioBufferSourceNode.prototype.start = OscillatorNode.prototype.start = () => { window.winSounds++; };
  });
  await solve(page);
  await page.waitForFunction(() => typeof window.lastPart?.onend === 'function');
  assert.equal(await page.locator('.result-dialog').count(), 0);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.locator('.result-dialog:modal').waitFor({ timeout: 3000 });
  await page.evaluate(() => window.lastPart.dispatchEvent(new Event('end')));
  await page.clock.runFor(11000);
  assert.equal(await page.evaluate(() => window.winSounds), 0);
  assert.equal(await page.locator('.win-confetti').count(), 1);
});

test('unavailable or failed speech never blocks the win', async t => {
  for (const mode of ['missing', 'error', 'silent']) {
    const { page } = await openPuzzle(t, { mockClock: true });
    await page.evaluate(mode => {
      if (mode === 'missing') Object.defineProperty(window, 'speechSynthesis', { value: undefined });
      else speechSynthesis.speak = part => {
        if (mode === 'error') part.dispatchEvent(new Event('error'));
      };
    }, mode);
    await solve(page);
    if (mode === 'silent') await page.clock.runFor(11000);
    await page.locator('.result-dialog:modal').waitFor({ timeout: 3000 });
    await page.close();
  }
});

test('small-screen win respects mute and reduced motion', async t => {
  const { page } = await openPuzzle(t, { viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.evaluate(() => {
    window.contexts = 0;
    window.speechCount = 0;
    speechSynthesis.speak = () => { window.speechCount++; };
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio { constructor(...args) { super(...args); window.contexts++; } };
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await solve(page);
  await page.getByRole('dialog', { name: 'You found every spark!' }).waitFor({ timeout: 3000 });
  assert.equal(await page.evaluate(() => window.speechCount), 0);
  assert.equal(await page.evaluate(() => window.contexts), 0);
  assert.equal(await page.locator('.win-confetti').evaluate(canvas => canvas.width), 300);
  await page.keyboard.press('Escape');
  const replay = page.getByRole('button', { name: 'Play another puzzle' });
  await replay.waitFor();
  await page.setViewportSize({ width: 740, height: 360 });
  const replayBox = await replay.boundingBox();
  assert.ok(replayBox.y >= 0 && replayBox.y + replayBox.height <= 360);
  await replay.click();
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await page.locator('.found-word').count(), 0);
});

test('landscape keeps the board, controls and practice actions in reach after rotation', async t => {
  const { page } = await openPuzzle(t, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Reading level').selectOption('13+');
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length === 256);
  const letters = await page.getByRole('grid').textContent();
  for (const [width, height] of [[740, 360], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const board = await page.getByRole('grid').boundingBox();
    assert.ok(board.width >= height * .89, JSON.stringify(board));
    assert.ok(board.y >= 0 && board.y + board.height <= height);
    assert.equal(await page.getByRole('grid').textContent(), letters);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
    const word = page.locator('.word-chips button').last();
    await word.click();
    for (const action of ['.practice-listen', '.practice-record', '.practice-return']) {
      const box = await page.locator(action).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= height, action);
    }
    await page.locator('.practice-return').click();
  }
});

test('landscape board side changes mid-puzzle and survives rotation and reload', async t => {
  const phone = { width: 740, height: 360 };
  const tablet = { width: 1024, height: 768 };
  const { page } = await openPuzzle(t, { viewport: phone });
  const board = page.getByRole('region', { name: 'Letter garden' });
  const trail = page.getByRole('region', { name: 'Word trail' });
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const side = page.getByLabel('Landscape board side');
  async function checkSide(expected, viewport) {
    await page.setViewportSize(viewport);
    const [boardBox, trailBox] = await Promise.all([board.boundingBox(), trail.boundingBox()]);
    const [left, right] = expected === 'left' ? [boardBox, trailBox] : [trailBox, boardBox];
    assert.ok(left.x + left.width <= right.x);
    if (viewport.height <= 580) {
      const controls = await page.locator('.game-header').boundingBox();
      assert.ok(Math.abs(controls.x - trailBox.x) < 1);
    }
  }
  await checkSide('right', tablet);
  await checkSide('right', phone);
  await solve(page, 1);
  const letters = await page.getByRole('grid').textContent();
  await settings.click();
  assert.equal(await side.inputValue(), 'right');
  await side.selectOption('left');
  await page.getByRole('button', { name: 'Back to current puzzle' }).click();
  await checkSide('left', phone);
  assert.equal(await page.getByRole('grid').textContent(), letters);
  assert.equal(await page.locator('.found-word').count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  const [top, bottom] = await Promise.all([board.boundingBox(), trail.boundingBox()]);
  assert.ok(top.y + top.height <= bottom.y);
  await checkSide('left', tablet);
  await page.reload();
  assert.equal(await page.locator('dialog.install-dialog[open]').count(), 0);
  await page.getByRole('gridcell').first().waitFor();
  await checkSide('left', phone);
  await settings.click();
  assert.equal(await side.inputValue(), 'left');
  await side.selectOption('right');
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.getByRole('gridcell').first().waitFor();
  await checkSide('right', phone);
});

test('plain HTTP explains microphone access and keeps read-aloud available', async t => {
  const { page } = await openPuzzle(t);
  await page.route('http://lan-preview.test/**', async route => {
    const url = new URL(route.request().url());
    const response = await page.request.get(origin + url.pathname + url.search);
    await route.fulfill({ response });
  });
  await page.goto('http://lan-preview.test/GlowWords/');
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const offer = page.getByRole('dialog', { name: 'Install Glow Words' });
  await offer.getByText('To install from this preview, open Glow Words over HTTPS.', { exact: true }).waitFor();
  assert.equal(await offer.getByRole('link', { name: 'Glow Words over HTTPS' }).getAttribute('href'), 'https://words.chrisawad.com/');
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Start round' }).click();
  await page.getByRole('button', { name: /^Pause and practice/ }).first().click();
  assert.equal(await page.evaluate(() => isSecureContext), false);
  assert.equal(await page.getByRole('button', { name: /Say the word/ }).isDisabled(), true);
  assert.match(await page.locator('#practice-message').innerText(), /HTTPS/);
  await page.evaluate(() => { speechSynthesis.speak = utterance => { window.heard = utterance.text; }; });
  await page.locator('.practice-listen').click();
  assert.ok(await page.evaluate(() => window.heard?.length > 0));
  assert.match(await page.locator('.practice-return').innerText(), /\+10 seconds/);
});

test('saying a word works with recognition alone and awards the speaking bonus', async t => {
  const { page, context } = await openPuzzle(t);
  await context.grantPermissions(['microphone'], { origin });
  await page.evaluate(() => {
    Object.defineProperty(window, 'MediaRecorder', { configurable: true, value: undefined });
    window.SpeechRecognition = class {
      start() { window.recognizer = this; }
      abort() {}
    };
  });
  const first = page.locator('.word-chips button').first();
  const word = await first.textContent();
  await first.click();
  await page.getByRole('button', { name: /Say the word/ }).click();
  await page.waitForFunction(() => !!window.recognizer);
  await page.evaluate(() => window.recognizer.onstart());
  await page.getByText('Go! I’m listening', { exact: true }).waitFor();
  await page.evaluate(text => window.recognizer.onresult({ results: [[{ transcript: 'other' }, { transcript: text }]] }), word.toLowerCase());
  await page.getByRole('heading', { name: 'You said it!' }).waitFor();
  await page.waitForFunction(() => !document.querySelector('.practice-card'));
  assert.ok(+((await page.locator('.timer strong').innerText()).split(':')[1]) >= 15);
});

test('a browser without recognition can record the word and play it back', async t => {
  const { page, context } = await openPuzzle(t);
  await context.grantPermissions(['microphone'], { origin });
  await page.evaluate(() => { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; });
  await page.locator('.word-chips button').first().click();
  await page.getByRole('button', { name: /Say the word/ }).click();
  await page.getByRole('button', { name: /Stop recording/ }).waitFor();
  // Give the virtual microphone time to produce an audio frame.
  await delay(300);
  await page.getByRole('button', { name: /Stop recording/ }).click();
  await page.locator('.practice-review audio').waitFor();
  assert.match(await page.locator('.practice-review audio').getAttribute('src'), /^blob:/);
  await page.getByRole('button', { name: 'That sounded great!' }).click();
  await page.getByRole('heading', { name: 'You said it!' }).waitFor();
});

// Reproduce an installed host app with stale flags and no usable native install action.
function inAppBrowser(lookup) {
  if (lookup === 'androidApp') Object.defineProperty(document, 'referrer', { value: 'android-app://com.example.reader' });
  localStorage.setItem('glowwords.installConfirmed', '1');
  sessionStorage.setItem('glowwords.installOfferSeen', '1');
  Object.defineProperty(navigator, 'standalone', { value: lookup !== 'iosBrowser' });
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = query => {
    const result = matchMedia(query);
    if (query.includes('display-mode: standalone')) Object.defineProperty(result, 'matches', { value: true });
    return result;
  };
  Object.defineProperty(navigator, 'install', { value: undefined });
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  });
  const installedApp = { platform: 'webapp', url: new URL('./manifest.webmanifest', location.href).href };
  const checks = {
    denied: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
    pending: () => new Promise(resolve => { window.confirmInstall = () => resolve([installedApp]); }),
    installed: async () => [installedApp],
    dashboardOnly: async () => [{ platform: 'webapp', id: new URL('/Games-Dashboard/', location.href).href }],
  };
  Object.defineProperty(navigator, 'getInstalledRelatedApps', { value: checks[lookup] });
  // A host can deny even reading serviceWorker, or leave registration pending forever.
  Object.defineProperty(navigator, 'serviceWorker', { get() {
    if (lookup === 'denied') throw new DOMException('Denied', 'SecurityError');
    return { register: () => new Promise(() => {}) };
  } });
}

test('Android dashboard entry and the toolbar open the same dialog across visits', async t => {
  const url = base + '?puzzle=garden#from=games-dashboard';
  const { page, context } = await openPuzzle(t, {
    ...devices['Pixel 7'], url, start: false, beforeVisit: inAppBrowser,
  });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const offer = page.getByRole('dialog', { name: 'Install Glow Words' });
  await offer.getByText('Open in Chrome', { exact: true }).waitFor();
  const words = await offer.innerText();
  assert.deepEqual(words.split(/\n+/), [
    'Install Glow Words', 'Keep Glow Words on your home screen and play offline after your first visit.',
    'Choose Open in Chrome in this window’s menu, or copy the game link below and open it in Chrome.',
    'Tap Chrome’s ⋮ menu, choose Install app or Add to Home screen, and follow the prompt.',
    'Copy the game link', 'Copy link', 'Not now',
  ]);
  assert.equal(page.url(), url);
  await offer.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.getByRole('gridcell').first().waitFor();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Puzzle settings' });
  assert.doesNotMatch(await settings.innerText(), /install/i);
  await settings.getByRole('button', { name: 'Back to current puzzle' }).click();
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const install = page.getByRole('dialog', { name: 'Install Glow Words' });
  await install.getByText('Open in Chrome', { exact: true }).waitFor();
  assert.equal(await install.getByRole('button', { name: 'Install app', exact: true }).count(), 0);
  assert.equal(await install.innerText(), words);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await install.getByRole('button', { name: 'Copy link' }).click();
  await install.getByText('Link copied.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'https://words.chrisawad.com/');
  await install.getByRole('button', { name: 'Not now' }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.getByRole('gridcell').first().waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await offer.getByText('Open in Chrome', { exact: true }).waitFor();
  const nextTab = await context.newPage();
  await nextTab.goto(url);
  await nextTab.getByRole('button', { name: 'Install Glow Words' }).click();
  await nextTab.getByRole('dialog', { name: 'Install Glow Words' }).getByText('Open in Chrome', { exact: true }).waitFor();
});

test('iOS dashboard instructions open while lookups are pending, then close on game-specific confirmation', async t => {
  const { page } = await openPuzzle(t, {
    ...devices['iPhone 13'], url: base + '#from=games-dashboard', start: false,
    beforeVisit: inAppBrowser, initArg: 'pending',
  });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const offer = page.getByRole('dialog', { name: 'Install Glow Words' });
  for (const step of ['Open in Safari', 'Share', 'Add to Home Screen', 'Add']) {
    await offer.getByText(step, { exact: true }).waitFor();
  }
  assert.equal(await offer.getByLabel('Game link').inputValue(), 'https://words.chrisawad.com/');
  assert.deepEqual(await offer.locator('li').allTextContents(), [
    'Use Open in Safari in this window’s menu, or copy the game link below and open it in Safari. Tap Share.',
    'Choose Add to Home Screen. Turn on Open as Web App if offered, then tap Add.',
  ]);
  await page.evaluate(() => window.confirmInstall());
  await offer.waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('button', { name: 'Install Glow Words' }).count(), 0);
});

test('the normal mobile and desktop dialogs use the reference wording and let players copy the clean link', async t => {
  for (const [device, steps] of [
    ['Pixel 7', ['Open Glow Words in Chrome.', 'Tap Chrome’s ⋮ menu, choose Install app or Add to Home screen, and follow the prompt.']],
    ['iPhone 13', ['Open Glow Words in Safari and tap Share.', 'Choose Add to Home Screen. Turn on Open as Web App if offered, then tap Add.']],
    ['Desktop Safari', ['In Safari, choose File → Add to Dock, then select Add.']],
    ['Desktop Chrome', ['Open Glow Words in Chrome or Edge and choose the install option in the address bar or browser menu.']],
  ]) {
    const { page } = await openPuzzle(t, {
      ...devices[device], start: false,
      beforeVisit: () => {
        Object.defineProperty(navigator, 'install', { value: undefined });
        Object.defineProperty(navigator, 'getInstalledRelatedApps', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: undefined });
        window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); event.stopImmediatePropagation(); });
        for (const name of ['localStorage', 'sessionStorage']) {
          Object.defineProperty(window, name, { get() { throw new DOMException('Blocked', 'SecurityError'); } });
        }
      },
    });
    await page.getByRole('button', { name: 'Install Glow Words' }).click();
    const dialog = page.getByRole('dialog', { name: 'Install Glow Words' });
    await dialog.waitFor();
    assert.deepEqual((await dialog.innerText()).split(/\n+/), [
      'Install Glow Words', 'Keep Glow Words on your home screen and play offline after your first visit.',
      ...steps, 'Copy the game link', 'Not now',
    ]);
    await dialog.getByText('Copy the game link', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Copy link' }).click();
    await dialog.getByText('Use your device’s Copy command to copy the selected link.', { exact: true }).waitFor();
    assert.equal(await dialog.getByLabel('Game link').inputValue(), 'https://words.chrisawad.com/');
  }
});

async function assertCompactInstall(dialog, action = 'Install app') {
  await dialog.getByRole('button', { name: action, exact: true }).waitFor();
  assert.deepEqual((await dialog.innerText()).split(/\n+/), [
    'Install Glow Words', 'Keep Glow Words on your home screen and play offline after your first visit.',
    action, 'Not now',
  ]);
  assert.equal(await dialog.locator('.app-icon').count(), 1);
  assert.equal(await dialog.locator('.install-steps, details, input, .copy-game-link').count(), 0);
}

test('dashboard native installation stays compact until the host rejects it, then offers manual installation', async t => {
  const { page } = await openPuzzle(t, {
    ...devices['Pixel 7'], url: base + '#from=games-dashboard', start: false,
    beforeVisit: () => {
      Object.defineProperty(navigator, 'install', { value: () => new Promise((_, reject) => {
        window.rejectInstall = (name, detail = name) => reject(new DOMException(detail, name));
      }) });
      window.addEventListener('beforeinstallprompt', event => {
        if (event.isTrusted) { event.preventDefault(); event.stopImmediatePropagation(); }
      });
    },
  });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Glow Words' });
  await assertCompactInstall(dialog);
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await assertCompactInstall(dialog);
  await dialog.getByRole('button', { name: 'Install app' }).click();
  await assertCompactInstall(dialog, 'Installing…');
  await page.evaluate(() => window.rejectInstall('AbortError'));
  await dialog.getByText('Installation canceled. You can keep playing here.', { exact: true }).waitFor();
  assert.equal(await dialog.locator('.install-steps, details, input').count(), 0);
  await dialog.getByRole('button', { name: 'Install app' }).click();
  await page.evaluate(() => window.rejectInstall('SecurityError'));
  await dialog.getByText('The installer could not open. Try again or use your browser’s install menu.', { exact: true }).waitFor();
  await dialog.getByText('Open in Chrome', { exact: true }).waitFor();
  assert.equal(await dialog.getByLabel('Game link').inputValue(), 'https://words.chrisawad.com/');
  await dialog.getByRole('button', { name: 'Copy link' }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Install app', exact: true }).count(), 0);
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await dialog.getByRole('button', { name: 'Copy link' }).waitFor();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => {};
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });
  await assertCompactInstall(dialog);
  await dialog.getByRole('button', { name: 'Install app' }).click();
  await dialog.waitFor({ state: 'detached' });

  await page.reload();
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await dialog.getByRole('button', { name: 'Install app' }).click();
  await page.evaluate(() => window.rejectInstall('AbortError', 'Installation is not supported in this browser.'));
  await dialog.getByRole('button', { name: 'Copy link' }).waitFor();
  await dialog.getByText('The installer could not open. Try again or use your browser’s install menu.', { exact: true }).waitFor();
});

test('a late browser prompt replaces the open fallback and stays compact through a pending request', async t => {
  for (const marker of ['', '#from=games-dashboard']) {
    const { page } = await openPuzzle(t, {
      ...devices['Pixel 7'], url: base + marker, start: false,
      beforeVisit: () => {
        Object.defineProperty(navigator, 'install', { value: undefined });
        window.addEventListener('beforeinstallprompt', event => {
          if (event.isTrusted) { event.preventDefault(); event.stopImmediatePropagation(); }
        });
      },
    });
    await page.getByRole('button', { name: 'Install Glow Words' }).click();
    const dialog = page.getByRole('dialog', { name: 'Install Glow Words' });
    await dialog.getByText('Copy the game link', { exact: true }).waitFor();
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { window.promptCount = (window.promptCount ?? 0) + 1; };
      event.userChoice = new Promise(resolve => { window.dismissNative = () => resolve({ outcome: 'dismissed' }); });
      window.dispatchEvent(event);
    });
    await assertCompactInstall(dialog);
    await dialog.getByRole('button', { name: 'Not now' }).click();
    await page.getByRole('button', { name: 'Install Glow Words' }).click();
    await assertCompactInstall(dialog);
    await dialog.getByRole('button', { name: 'Install app' }).click();
    await assertCompactInstall(dialog, 'Installing…');
    await dialog.getByRole('button', { name: 'Not now' }).click();
    await page.getByRole('button', { name: 'Install Glow Words' }).click();
    await assertCompactInstall(dialog, 'Installing…');
    assert.equal(await dialog.getByRole('button', { name: 'Installing…' }).getAttribute('aria-disabled'), 'true');
    await page.evaluate(() => window.dismissNative());
    await dialog.getByText('Installation canceled. You can keep playing here.', { exact: true }).waitFor();
    await dialog.getByText('Copy the game link', { exact: true }).waitFor();
    assert.equal(await dialog.getByLabel('Game link').inputValue(), 'https://words.chrisawad.com/');
    assert.equal(await page.evaluate(() => window.promptCount), 1);
  }
});

test('unmarked embedded Android and iOS browsers show steps despite denied checks or a different installed app', async t => {
  for (const [device, suffix, lookup, step] of [
    ['Pixel 7', '; wv)', 'dashboardOnly', 'Open in Chrome'],
    ['Pixel 7', '', 'androidApp', 'Open in Chrome'],
    ['iPhone 13', ' Instagram', 'denied', 'Open in Safari'],
    ['iPhone 13', '', 'iosBrowser', 'Open in Safari'],
  ]) {
    const { page } = await openPuzzle(t, {
      ...devices[device], userAgent: devices[device].userAgent + suffix,
      start: false, beforeVisit: inAppBrowser, initArg: lookup,
    });
    await page.getByRole('button', { name: 'Install Glow Words' }).click();
    await page.getByRole('dialog').getByText(step, { exact: true }).waitFor();
  }
});

test('an unmarked frame on a desktop-mode iPad shows Safari instructions', async t => {
  const context = await browser.newContext({
    ...devices['iPad (gen 7)'], userAgent: devices['Desktop Safari'].userAgent,
  });
  t.after(() => context.close());
  await context.addInitScript(inAppBrowser, 'denied');
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
  });
  const page = await context.newPage();
  await page.route(origin + '/host', route => route.fulfill({
    contentType: 'text/html', body: '<iframe title="Game" src="/GlowWords/"></iframe>',
  }));
  await page.goto(origin + '/host');
  const game = page.frameLocator('iframe');
  await game.getByRole('button', { name: 'Install Glow Words' }).click();
  const offer = game.getByRole('dialog', { name: 'Install Glow Words' });
  await offer.getByText('Open in Safari', { exact: true }).waitFor();
  await offer.getByRole('button', { name: 'Not now' }).click();
  await game.getByRole('gridcell').first().waitFor();
});

test('a confirmed dashboard install opens the puzzle directly', async t => {
  const { page } = await openPuzzle(t, {
    ...devices['Pixel 7'], url: base + '#from=games-dashboard', start: false,
    beforeVisit: inAppBrowser, initArg: 'installed',
  });
  await page.waitForFunction(() => !document.querySelector('.install-button'));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  assert.doesNotMatch(await page.getByRole('dialog', { name: 'Puzzle settings' }).innerText(), /install/i);
});

test('a shared puzzle loads before the manual guide and keeps its board, progress and link', async t => {
  const url = base + '?room=ABC&invite=family#puzzle=garden&join=ABC&from=games-dashboard';
  const { page } = await openPuzzle(t, {
    url, start: false, beforeVisit: () => {
      const show = HTMLDialogElement.prototype.showModal;
      HTMLDialogElement.prototype.showModal = function () {
        if (this.classList.contains('install-dialog')) {
          window.boardAtOffer = document.querySelector('[role="grid"]')?.textContent;
        }
        show.call(this);
      };
      Object.defineProperty(navigator, 'share', { value: async data => { window.shared = data.url; } });
    },
  });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Glow Words' });
  await dialog.waitFor();
  const board = await page.evaluate(() => window.boardAtOffer);
  assert.ok(board?.trim());
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Start round' }).click();
  assert.equal(await page.getByRole('grid').textContent(), board);
  await solve(page, 1);
  await page.waitForFunction(() => document.querySelectorAll('.found-word').length === 1);
  await page.getByRole('button', { name: 'Share Glow Words' }).click();
  assert.equal(await page.evaluate(() => window.shared), 'https://words.chrisawad.com/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  // Restoring the page must never open an unsolicited dialog.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.getByRole('button', { name: 'Back to current puzzle' }).click();
  assert.equal(await page.locator('dialog.install-dialog[open]').count(), 0);
  assert.equal(await page.locator('.found-word').count(), 1);
  assert.equal(await page.getByRole('grid').textContent(), board);
  assert.equal(page.url(), url);
});

test('install dialog offers help, consumes native prompts once and hides after install', async t => {
  const { page } = await openPuzzle(t, { mockClock: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  await page.evaluate(() => Object.defineProperty(navigator, 'install', { configurable: true, value: undefined }));
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await page.getByRole('dialog', { name: 'Install Glow Words' }).waitFor();
  // Chromium may issue a real install event. Use an explicit one to exercise cancellation.
  const sendPrompt = outcome => page.evaluate(value => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.prompts = (window.prompts ?? 0) + 1; };
    event.userChoice = Promise.resolve({ outcome: value });
    window.dispatchEvent(event);
  }, outcome);
  await sendPrompt('dismissed');
  await page.getByRole('button', { name: 'Install app', exact: true }).click();
  await page.getByText('Installation canceled. You can keep playing here.', { exact: true }).waitFor();
  await page.getByText('Add to Home Screen', { exact: true }).waitFor();
  const time = await page.locator('.timer').textContent();
  await page.clock.runFor(3000);
  assert.equal(await page.locator('.timer').textContent(), time);
  await sendPrompt('accepted');
  await page.getByRole('button', { name: 'Install app', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.prompts), 2);
  assert.equal(await page.getByRole('button', { name: 'Install Glow Words' }).count(), 0);
});

test('the first puzzle waits for Start round and later visits keep Install on demand', async t => {
  const { page } = await openPuzzle(t, { start: false, mockClock: true });
  const offer = page.getByRole('dialog', { name: 'Install Glow Words' });
  const begin = page.getByRole('button', { name: 'Start round' });
  await begin.waitFor();
  const grid = page.getByRole('grid');
  const letters = await grid.textContent();
  const timer = page.locator('.timer strong');
  const time = await timer.innerText();
  await page.clock.runFor(3200);
  assert.equal(await offer.count(), 0);
  assert.equal(await grid.getAttribute('aria-disabled'), 'true');
  assert.equal(await page.locator('.word-chips button:disabled').count(), 8);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [360, 640], [375, 812], [390, 844], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const visible = await page.locator('.word-chips button').evaluateAll(buttons => buttons.every(button => {
      const box = button.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight
        && button.contains(document.elementFromPoint(box.x + 8, box.bottom - 4));
    }));
    assert.ok(visible, 'All preview words at ' + width + ' × ' + height);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await offer.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Back to current puzzle' }).click();
  await page.clock.runFor(2000);
  assert.equal(await timer.innerText(), time);
  await begin.click();
  assert.equal(await grid.textContent(), letters);
  await page.clock.runFor(2200);
  assert.notEqual(await timer.innerText(), time);
  for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const words = await page.locator('.word-chips button').evaluateAll(buttons => buttons.map(button => {
      const box = button.getBoundingClientRect();
      return box.top >= 0 && box.height >= 44 && box.bottom <= innerHeight
        && button.contains(document.elementFromPoint(box.x + 8, box.bottom - 4));
    }));
    assert.deepEqual(words, Array(8).fill(true), 'All practice controls at ' + width + ' × ' + height);
  }
  await page.reload();
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await begin.count(), 0);
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await offer.getByRole('button', { name: 'Not now' }).click();
  await page.goto('data:text/html,<title>Another page</title>');
  await page.goBack();
  await page.getByRole('gridcell').first().waitFor();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.clock.runFor(1500);
  assert.equal(await offer.count(), 0);
});

test('a confirmed installed app hides the manual install button', async t => {
  const { page } = await openPuzzle(t, {
    ...devices['Pixel 7'],
    start: false,
    beforeVisit: () => {
      Object.defineProperty(navigator, 'getInstalledRelatedApps', { value: async () => [
        { platform: 'webapp', id: new URL('./', location.href).href },
      ] });
    },
  });
  await page.waitForFunction(() => !document.querySelector('.install-button'));
  assert.equal(await page.getByRole('dialog').count(), 0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  assert.equal(await page.getByText('How to install', { exact: true }).count(), 0);
});

test('manual guide uses the browser install API only in the button gesture', async t => {
  const { page } = await openPuzzle(t, {
    start: false,
    beforeVisit: () => {
      Object.defineProperty(navigator, 'install', { configurable: true, value: async () => {
        window.wasActivated = navigator.userActivation.isActive;
      } });
    },
  });
  await page.getByRole('button', { name: 'Install Glow Words' }).click();
  await page.getByRole('dialog', { name: 'Install Glow Words' }).waitFor();
  assert.equal(await page.evaluate(() => window.wasActivated), undefined);
  await page.getByRole('button', { name: 'Install app', exact: true }).click();
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await page.getByRole('button', { name: 'Install Glow Words' }).count(), 0);
  assert.equal(await page.evaluate(() => window.wasActivated), true);
});

test('Pages-scoped manifest, artwork, fonts, sound and puzzle load offline', async t => {
  const { page, context } = await openPuzzle(t);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const cache = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const name = (await caches.keys()).find(name => name.startsWith('glowwords:' + registration.scope + ':'));
    return (await (await caches.open(name)).keys()).map(request => request.url);
  });
  assert.ok(cache.every(url => url.startsWith(base)));
  for (const ext of ['.js', '.css', '.woff2', '.wav', '.webp', '.png', '.webmanifest']) assert.ok(cache.some(url => url.endsWith(ext)), ext);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  const launcherIcon = manifest.icons.find(icon => icon.purpose === 'maskable');
  assert.ok(launcherIcon, 'The home-screen launcher needs a maskable icon');
  const launcherUrl = new URL(launcherIcon.src, base);
  assert.ok(cache.includes(launcherUrl.href));
  const iconResponse = await context.request.get(launcherUrl.href);
  assert.equal(iconResponse.status(), 200);
  const iconHash = createHash('sha256').update(await iconResponse.body()).digest('hex').slice(0, 8);
  assert.ok(launcherUrl.pathname.endsWith(`.${iconHash}.png`), 'New icon artwork needs a new URL for installed apps');
  const protocol = await context.newCDPSession(page);
  const { appId } = await protocol.send('Page.getAppId');
  assert.equal(appId, base);
  assert.equal(new URL(manifest.start_url, base).href, base);
  assert.equal(new URL(manifest.scope, base).href, base);
  await context.setOffline(true);
  await page.goto(base + '?offline=1');
  assert.equal(await page.locator('dialog.install-dialog[open]').count(), 0);
  await page.getByRole('gridcell').first().waitFor();
  assert.equal(await page.getByRole('gridcell').count(), 100);
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.fonts.check('bold 16px Fredoka')));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.getByRole('gridcell').first().waitFor();
});

test('Chromium installs the Pages app in a fresh regular profile', async t => {
  const context = await chromium.launchPersistentContext('', { executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const protocol = await context.newCDPSession(page);
  assert.deepEqual((await protocol.send('Page.getInstallabilityErrors')).installabilityErrors, []);
  await protocol.send('PWA.install', { manifestId: base, installUrlOrBundleUrl: base });
  await protocol.send('PWA.changeAppUserSettings', { manifestId: base, displayMode: 'standalone' });
  const opening = context.waitForEvent('page');
  await protocol.send('PWA.launch', { manifestId: base });
  const installedGame = await opening;
  await installedGame.getByRole('gridcell').first().waitFor();
  assert.equal(await installedGame.evaluate(() => matchMedia('(display-mode: standalone)').matches), true);
  assert.equal(await installedGame.getByRole('button', { name: 'Install Glow Words' }).count(), 0);
  await installedGame.getByRole('button', { name: 'Settings', exact: true }).click();
  assert.doesNotMatch(await installedGame.getByRole('dialog', { name: 'Puzzle settings' }).innerText(), /install/i);
  const returningTab = await context.newPage();
  await returningTab.goto(base);
  const listed = await returningTab.evaluate(async () => {
    const apps = await navigator.getInstalledRelatedApps?.();
    const manifest = document.querySelector('link[rel=manifest]').href;
    return apps?.some(app => app.platform === 'webapp' && (app.url === manifest || app.id === new URL('./', manifest).href));
  });
  if (!listed) await returningTab.getByRole('button', { name: 'Install Glow Words' }).waitFor();
  await returningTab.getByRole('gridcell').first().waitFor();
  await returningTab.getByRole('button', { name: 'Settings', exact: true }).click();
  await returningTab.getByRole('dialog', { name: 'Puzzle settings' }).waitFor();
});

test('short pauses preserve accumulated play time and practice restores keyboard focus', async t => {
  const { page } = await openPuzzle(t, { mockClock: true });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 5000)));
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const close = page.getByRole('button', { name: 'Close settings' });
  const time = async () => {
    const [minutes, seconds] = (await page.locator('.timer strong').innerText()).split(':').map(Number);
    return minutes * 60 + seconds;
  };
  const before = await time();
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(900);
    await settings.click();
    await page.clock.runFor(2000);
    await close.click();
  }
  const used = before - await time();
  assert.ok(used === 3 || used === 4, '3.6 seconds of play must survive four pauses');
  const word = page.locator('.word-chips button').first();
  await word.focus();
  await page.keyboard.press('Enter');
  await page.locator('.practice-card:modal').waitFor();
  assert.ok(await page.evaluate(() => document.activeElement.closest('.practice-card') !== null));
  await page.keyboard.press('Escape');
  await page.locator('.practice-card').waitFor({ state: 'detached' });
  assert.ok(await word.evaluate(element => document.activeElement === element));
});

test('an 8 by 8 master puzzle has 14 playable words after saving and reloading', async t => {
  const { page } = await openPuzzle(t);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#reading-level').selectOption('13+');
  await page.locator('#grid-size').selectOption('8');
  await page.getByRole('button', { name: 'Start new puzzle' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length === 64);
  assert.equal(await page.locator('.word-chips button').count(), 14);
  await page.reload();
  assert.equal(await page.locator('dialog.install-dialog[open]').count(), 0);
  assert.equal(await page.getByRole('gridcell').count(), 64);
  assert.equal((await wordMoves(page)).length, 14);
});

test('puzzle links open the same board across profiles and leave saved settings and the URL intact', async t => {
  const url = base + '?room=ABC#puzzle=garden&from=games-dashboard';
  const { page } = await openPuzzle(t, { url });
  const { page: other } = await openPuzzle(t, {
    url, beforeVisit: () => localStorage.setItem('glowwords.challenge.v1', JSON.stringify({
      ageGroup: '13+', duration: 60, gridSize: 16, wordCount: 14,
    })),
  });
  assert.equal(await page.locator('.letter-board').textContent(), await other.locator('.letter-board').textContent());
  assert.deepEqual(await page.locator('.word-chips button').allTextContents(), await other.locator('.word-chips button').allTextContents());
  assert.equal(other.url(), url);
  assert.equal(await other.evaluate(() => JSON.parse(localStorage.getItem('glowwords.challenge.v1')).gridSize), 16);
});

test('a single grid tab stop supports arrow movement, Escape and word selection', async t => {
  const { page } = await openPuzzle(t, { url: base + '#puzzle=keyboard' });
  const grid = page.getByRole('grid');
  const tabbable = grid.locator('[role=gridcell][tabindex="0"]');
  assert.equal(await tabbable.count(), 1);
  assert.equal(await grid.getByRole('row').count(), 10);
  await tabbable.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  assert.equal(await grid.locator('[aria-selected="true"]').count(), 0);
  const [[start, end]] = await wordMoves(page);
  const address = point => page.evaluate(([x, y]) => {
    const { row, col } = document.elementFromPoint(x, y).closest('[data-cell]').dataset;
    return [Number(row), Number(col)];
  }, point);
  async function moveTo(point) {
    const [row, col] = await address(point);
    const [r, c] = await tabbable.evaluate(cell => [Number(cell.dataset.row), Number(cell.dataset.col)]);
    for (let i = 0; i < Math.abs(row - r); i++) await page.keyboard.press(row > r ? 'ArrowDown' : 'ArrowUp');
    for (let i = 0; i < Math.abs(col - c); i++) await page.keyboard.press(col > c ? 'ArrowRight' : 'ArrowLeft');
  }
  await moveTo(start);
  await page.keyboard.press('Space');
  await moveTo(end);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.found-word').count(), 1);
  assert.equal(await tabbable.count(), 1);
});

test('the board accepts two taps and the final pointer release without a matching move event', async t => {
  const { page } = await openPuzzle(t, { hasTouch: true, url: base + '#puzzle=release' });
  const [[first, last], [start, end]] = await wordMoves(page);
  await page.touchscreen.tap(...first);
  await page.touchscreen.tap(...last);
  assert.equal(await page.locator('.found-word').count(), 1);

  const client = await page.context().newCDPSession(page);
  await page.mouse.move(...start);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: start[0], y: start[1], button: 'left', buttons: 1, clickCount: 1 });
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: end[0], y: end[1], button: 'left', buttons: 0, clickCount: 1 });
  assert.equal(await page.locator('.found-word').count(), 2);
});
