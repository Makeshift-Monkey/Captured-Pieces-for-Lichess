/*
 * Regenerates the curated hero screenshots used by scripts/make-assets.mjs:
 *   docs/screenshots/hero-game.png        full dark-theme Lichess page
 *   docs/screenshots/hero-game-focus.png  board + tools column crop
 *   docs/screenshots/hero-panel.png       zoomed captured-pieces panel
 *   scripts/hero-shot-meta.json           panel/focus geometry for zoom callouts
 *
 * Uses the public game below at the ply where White (bottom) leads by 3 with
 * a compact 5-vs-4 capture setup, and the latest captured knight is gold + red dot.
 * Requires the unpacked extension and a visible Edge/Chromium window.
 *
 * Usage: node scripts/capture-hero-shot.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_URL = 'https://lichess.org/game/omvufUAx/white';
const PLY = 63;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const candidates = [
  process.env.LCP_E2E_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const browserPath = candidates.find((candidate) => fs.existsSync(candidate));
if (!browserPath) {
  console.error('No Edge/Chromium browser found. Set LCP_E2E_BROWSER.');
  process.exit(1);
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcp-hero-'));
const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: browserPath,
  headless: false,
  viewport: { width: 1455, height: 900 },
  deviceScaleFactor: 2,
  args: [
    `--disable-extensions-except=${ROOT}`,
    `--load-extension=${ROOT}`,
    '--disable-blink-features=AutomationControlled',
    '--disable-sync',
    '--lang=en-US'
  ]
});

try {
  const page = await context.newPage();
  await page.goto(GAME_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.lcp-panel', { timeout: 30000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.analyse__tools .tview2 move').length > PLY,
    null,
    { timeout: 30000 }
  );
  await sleep(1000);

  await page.locator('.analyse__tools .tview2 move').nth(PLY - 1).click({ force: true });
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.lcp-panel');
      return (
        panel &&
        /\+3/.test(panel.innerText) &&
        !!document.querySelector('.analyse__tools move.active, .analyse__tools move.current')
      );
    },
    null,
    { timeout: 15000 }
  );

  await page.evaluate(() => {
    const html = document.documentElement;
    html.classList.remove('light', 'dark');
    html.classList.add('dark');
    if (document.body) document.body.dataset.theme = 'dark';
  });
  await page.waitForFunction(
    () => document.documentElement.classList.contains('lcp-scheme-dark'),
    null,
    { timeout: 6000 }
  );
  await sleep(800);
  await page.evaluate(() => document.fonts.ready);

  const meta = await page.evaluate((ply) => {
    const rectOf = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
    const board = document.querySelector('.main-board');
    const tools = document.querySelector('.analyse__tools');
    const rects = [board, tools].filter(Boolean).map((el) => el.getBoundingClientRect());
    const left = Math.max(0, Math.min(...rects.map((r) => r.left)) - 10);
    const top = Math.max(0, Math.min(...rects.map((r) => r.top)) - 10);
    const right = Math.min(window.innerWidth, Math.max(...rects.map((r) => r.right)) + 10);
    const bottom = Math.min(window.innerHeight, Math.max(...rects.map((r) => r.bottom)) + 10);
    const panel = document.querySelector('.lcp-panel');
    return {
      gameUrl: location.href,
      ply,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      panelText: panel.innerText,
      panelClass: panel.className,
      panelRect: rectOf(panel),
      focusClip: { x: left, y: top, width: right - left, height: bottom - top },
      boardRect: rectOf(board),
      toolsRect: rectOf(tools)
    };
  }, PLY);

  await page.screenshot({ path: path.join(ROOT, 'docs/screenshots/hero-game.png') });
  await page.screenshot({
    path: path.join(ROOT, 'docs/screenshots/hero-game-focus.png'),
    clip: meta.focusClip
  });

  await page.evaluate(() => {
    const panel = document.querySelector('.lcp-panel');
    if (panel) panel.style.zoom = '2';
  });
  await sleep(200);
  await page.locator('.lcp-panel').screenshot({ path: path.join(ROOT, 'docs/screenshots/hero-panel.png') });
  await page.evaluate(() => {
    const panel = document.querySelector('.lcp-panel');
    if (panel) panel.style.zoom = '';
  });

  fs.writeFileSync(
    path.join(ROOT, 'scripts/hero-shot-meta.json'),
    JSON.stringify(meta, null, 2) + '\n'
  );
  console.log('wrote docs/screenshots/hero-game.png, hero-game-focus.png, hero-panel.png and scripts/hero-shot-meta.json');
} finally {
  await context.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    /* the browser may still be releasing files on Windows */
  }
}
