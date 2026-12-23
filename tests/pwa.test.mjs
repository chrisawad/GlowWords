import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

test('the service worker only fetches on a cache miss or cache read failure', async () => {
  const source = await readFile(new URL('../scripts/worker.js', import.meta.url), 'utf8');
  const scope = 'https://example.test/GlowWords/';
  const request = { method: 'GET', mode: 'navigate', url: scope + '?puzzle=garden' };
  const denied = async () => { throw new DOMException('Blocked', 'SecurityError'); };
  const listeners = {};
  const requests = [];
  const caches = {};
  runInNewContext(source, {
    self: {
      registration: { scope },
      addEventListener(name, listener) { listeners[name] = listener; },
    },
    __FILES__: ['./'],
    URL,
    caches,
    fetch: async request => { requests.push(request); return 'network'; },
  });

  for (const [open, expected] of [
    [denied, 'network'],
    [async () => ({ match: denied }), 'network'],
    [async () => ({ match: async () => undefined }), 'network'],
    [async () => ({ match: async () => 'cached' }), 'cached'],
  ]) {
    caches.open = open;
    requests.length = 0;
    let response;
    listeners.fetch({ request, respondWith(promise) { response = promise; } });
    assert.equal(await response, expected);
    assert.deepEqual(requests, expected === 'cached' ? [] : [request]);
  }
});

test('an upgrade waits for the current puzzle, then boots the next release offline', async t => {
  // Build two revisions in temporary output so the regular test build stays intact.
  const root = await mkdtemp(join(tmpdir(), 'glowwords-upgrade-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const output = join(root, 'dist/client');
  await cp('dist/client', output, { recursive: true });
  const base = '/GlowWords/';
  const buildWorker = fileURLToPath(new URL('../scripts/build-worker.mjs', import.meta.url));
  const index = join(output, 'index.html');
  const html = await readFile(index, 'utf8');
  async function publish(release) {
    await writeFile(index, html.replace('<head>', `<head><meta name="release" content="${release}">`));
    execFileSync(process.execPath, [buildWorker], { cwd: root, env: { ...process.env, VITE_BASE_PATH: base } });
  }

  await publish('A');
  const server = await preview({
    root, base, configFile: false, preview: { host: '127.0.0.1', port: 0 }, build: { outDir: output },
  });
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const play = async release => {
    const page = await context.newPage();
    await page.goto(origin + base);
    if (release === 'A') await page.getByRole('button', { name: 'Start round' }).click();
    await page.getByRole('gridcell').first().waitFor();
    assert.equal(await page.locator('meta[name=release]').getAttribute('content'), release);
    return page;
  };

  const first = await play('A');
  await first.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const board = await first.getByRole('grid').textContent();
  const initialCache = await first.evaluate(async () => (await caches.keys()).find(key => key.startsWith('glowwords:')));
  assert.ok(initialCache);

  await publish('B');
  await first.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await first.waitForFunction(async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed');
  assert.equal(await first.getByRole('grid').textContent(), board);
  assert.equal(await first.locator('meta[name=release]').getAttribute('content'), 'A');
  await first.getByRole('button', { name: 'Settings', exact: true }).click();
  await first.getByRole('button', { name: 'Back to current puzzle' }).click();

  // Observe activation from the same origin, outside the scope of either worker.
  const observer = await context.newPage();
  await observer.route(origin + '/observer', route => route.fulfill({ contentType: 'text/html', body: '<title>Observer</title>' }));
  await observer.goto(origin + '/observer');
  await first.close();
  await observer.waitForFunction(async ({ base, initialCache }) => {
    const registration = await navigator.serviceWorker.getRegistration(base);
    return registration?.active?.state === 'activated' && !registration.waiting && !(await caches.has(initialCache));
  }, { base, initialCache });

  await context.setOffline(true);
  await play('B');
});
