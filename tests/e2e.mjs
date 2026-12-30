/*
 * End-to-end tests for Captured Pieces for Lichess.
 *
 * Runs the real unpacked extension in Microsoft Edge in a visible window
 * (Lichess's bot protection blocks headless automation).
 *
 * Coverage:
 *   1. Popup: compact/full previews, all defaults, 600px popup height limit.
 *   2. Deterministic Lichess-shaped fixture served at https://lichess.org/...:
 *      compact two-row layout, exact chronological rows, piece-shaped
 *      gold/red-orange outlines and tints, red-dot-only latest marker,
 *      player/enemy perspective via board flip, expand/collapse buttons,
 *      en passant, promotion-then-capture, 15-piece single-line fit.
 *   3. Popup <-> tab settings sync and every toggle.
 *   4. Real lichess.org smoke tests: live TV, 116-ply game replay navigation,
 *      puzzle and empty analysis board, including real SVG piece tint mode.
 *
 * Usage: npm run test:e2e
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import Logic from '../src/logic.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACTS = path.join(ROOT, 'tests', 'artifacts');
fs.mkdirSync(ARTIFACTS, { recursive: true });

const EXTENSION_NAME = 'Captured Pieces for Lichess';
const FIXTURE_URL = 'https://lichess.org/__lcp-fixture__';
const GAME_ID = 'NquLeFCN';
const NATIVE_ROUND_AREAS =
  '"board voice" "board ." "board mat-top" "board clock-top" "board expi-top" "board user-top" "board moves" "board controls" "board user-bot" "board expi-bot" "board clock-bot" "board mat-bot" "board ." "kb-move ."';

const ACCENTS = { player: '#ffc247', enemy: '#ff6b3d', even: '#b7cde4' };
const DEFAULT_CONTROLS = {
  enabled: true,
  hideNative: true,
  newestOnRight: true,
  alignLeft: true,
  autoWidth: true,
  colorScheme: 'lichess',
  hoverColor: 'purple',
  highlightSurplus: true,
  dimMatched: false,
  dimStrength: '60',
  showScores: true,
  nickScoreStyle: 'minimal',
  showLegend: true,
  useLichessPieces: true,
  schematicPieces: false,
  topMatchesBoard: true,
  compactDot: false,
  capturePosition: 'right',
  pieceOrder: 'chronological',
  eloMode: 'none'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function forcePageTheme(page, theme) {
  await page.evaluate((nextTheme) => {
    const html = document.documentElement;
    html.classList.remove('light', 'dark');
    html.classList.add(nextTheme);
    if (document.body) document.body.dataset.theme = nextTheme;
  }, theme);
  await page.waitForFunction(
    (nextTheme) => document.documentElement.classList.contains('lcp-scheme-' + nextTheme),
    theme,
    { timeout: 5000 }
  );
  await sleep(260);
}

async function captureGameFocus(site, target) {
  const clip = await site.evaluate(() => {
    const elements = [document.querySelector('.main-board'), document.querySelector('.analyse__tools')].filter(
      Boolean
    );
    if (!elements.length) return null;
    const rects = elements.map((el) => el.getBoundingClientRect());
    const left = Math.max(0, Math.min(...rects.map((r) => r.left)) - 10);
    const top = Math.max(0, Math.min(...rects.map((r) => r.top)) - 10);
    const right = Math.min(window.innerWidth, Math.max(...rects.map((r) => r.right)) + 10);
    const bottom = Math.min(window.innerHeight, Math.max(...rects.map((r) => r.bottom)) + 10);
    return { x: left, y: top, width: right - left, height: bottom - top };
  });
  if (!clip || clip.width < 10 || clip.height < 10) {
    await site.screenshot({ path: target });
    return;
  }
  await site.screenshot({ path: target, clip });
}

async function capturePanel(page, target, zoom = 2) {
  await page.evaluate((z) => {
    const panel = document.querySelector('.lcp-panel');
    if (panel) panel.style.zoom = String(z);
  }, zoom);
  await sleep(140);
  await page.locator('.lcp-panel').screenshot({ path: target });
  await page.evaluate(() => {
    const panel = document.querySelector('.lcp-panel');
    if (panel) panel.style.zoom = '';
  });
  await sleep(60);
}

function findBrowser() {
  const candidates = [
    process.env.LCP_E2E_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Edge/Chromium browser found. Set LCP_E2E_BROWSER.');
}

/* ---------------------------------------------------------------------- */
/* Expected state helpers (pure logic from src/logic.js)                   */
/* ---------------------------------------------------------------------- */

const SCENARIO_MOVES = {
  main: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxa2', 'Nxa2'],
  // Promotion capture on ply 9, then the promoted queen is captured on ply 10.
  special: ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Nc6', 'a7', 'Rb8', 'axb8=Q', 'Nxb8'],
  // En passant on ply 5, recaptured on ply 6.
  ep: ['e4', 'a6', 'e5', 'd5', 'exd6', 'Qxd6']
};

function countsFromBoard(board) {
  const counts = { white: Logic.emptyRoleCounts(), black: Logic.emptyRoleCounts() };
  for (const piece of Object.values(board)) {
    if (piece.role !== 'king') counts[piece.color][piece.role] += 1;
  }
  return counts;
}

function buildFixtureScenarios() {
  const scenarios = {};
  for (const [name, moves] of Object.entries(SCENARIO_MOVES)) {
    const steps = [];
    for (let ply = 0; ply <= moves.length; ply += 1) {
      const prefix = moves.slice(0, ply);
      const replay = Logic.replayCaptures(prefix);
      assert.equal(replay.ok, true, `fixture ${name} ply ${ply}: ${replay.reason}`);
      steps.push({ sans: prefix, counts: countsFromBoard(replay.board), board: replay.board });
    }
    scenarios[name] = { moves, steps };
  }
  return scenarios;
}

function expectedState(moves, options = {}) {
  const compact = options.compact !== false;
  const playerColor = options.playerColor === 'black' ? 'black' : 'white';
  const newestOnRight = options.newestOnRight !== false;
  const highlightSurplus = options.highlightSurplus !== false;
  const showLegend = options.showLegend !== false;

  const position = Logic.defaultPosition();
  const replay = Logic.replayCaptures(moves, position);
  assert.equal(replay.ok, true, `replay failed: ${replay.reason}`);
  const current = countsFromBoard(replay.board);
  const promoted = Logic.promotionsFromSan(moves, 'white');
  const result = Logic.computeCaptures({ initial: position.counts, current, promoted });
  const display = Logic.buildCaptureRows(result, replay.captures, { newestOnRight });
  const advantage = Logic.advantageFor(result, playerColor);

  const mapRow = (row) =>
    row.map((piece) => ({
      role: piece.role,
      color: piece.color,
      surplus: !!(piece.surplus && highlightSurplus),
      latest: piece.latest,
      lastMove: piece.lastMove,
      order: piece.inferred ? '' : String(piece.order),
      ply: piece.ply === null ? null : String(piece.ply)
    }));

  const legend = [];
  if (!compact && showLegend && result.hasCaptures) {
    if (highlightSurplus && result.hasSurplus) {
      legend.push(
        advantage.relation === 'player'
          ? 'Gold = your material lead'
          : advantage.relation === 'enemy'
            ? 'Red = opponent lead'
            : 'Outline = unmatched'
      );
    }
    if (display.hasLatest) legend.push('Red dot = last capture');
  }

  return {
    mode: compact ? 'compact' : 'full',
    advantage: advantage.relation,
    playerColor: advantage.playerColor,
    badge: advantage.badge,
    score: compact ? advantage.badge : Logic.formatLead(result),
    legend,
    rows: { white: mapRow(display.rows.white), black: mapRow(display.rows.black) },
    meta: {
      result,
      display,
      advantage,
      compact,
      newestOnRight,
      highlightSurplus,
      showLegend
    }
  };
}

function expectedComparable(expected) {
  return {
    mode: expected.mode,
    advantage: expected.advantage,
    playerColor: expected.playerColor,
    badge: expected.badge,
    score: expected.score,
    legend: expected.legend,
    rows: { white: expected.rows.white, black: expected.rows.black }
  };
}

function stripRow(row) {
  return row.map(({ role, color, surplus, latest, lastMove, order, ply }) => ({
    role,
    color,
    surplus,
    latest,
    lastMove,
    order,
    ply
  }));
}

async function readPanelState(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('.lcp-panel');
    if (!panel) return null;
    const panelRectRaw = panel.getBoundingClientRect();
    const mode = panel.classList.contains('lcp-panel--compact') ? 'compact' : 'full';

    const readRow = (side) => {
      const rowEl = panel.querySelector(`.lcp-row--${side}`);
      if (!rowEl) return [];
      const rowRect = rowEl.getBoundingClientRect();
      return [...panel.querySelectorAll(`.lcp-row--${side} .lcp-piece`)].map((el) => {
        const rect = el.getBoundingClientRect();
        // offsetLeft/offsetTop are unaffected by the short pop animation's
        // transform, so layout assertions remain stable while pieces animate.
        const layoutX = rowRect.x + el.offsetLeft;
        const layoutTop = rowRect.y + el.offsetTop;
        return {
          role: el.dataset.role || '',
          color: el.dataset.color || '',
          surplus: el.dataset.surplus === 'true',
          latest: el.dataset.latest === 'true',
          lastMove: el.dataset.lastMove === 'true',
          order: el.dataset.order || '',
          ply: el.dataset.ply || null,
          x: rect.x,
          top: rect.top,
          right: rect.right,
          width: rect.width,
          height: rect.height,
          layoutX: layoutX,
          layoutTop: layoutTop,
          layoutRight: layoutX + el.offsetWidth
        };
      });
    };

    const legendEl = panel.querySelector('.lcp-legend');
    const legend =
      legendEl && !legendEl.hidden
        ? [...legendEl.querySelectorAll('.lcp-legend-item')]
            .filter((el) => !el.hidden)
            .map((el) => el.textContent.trim())
        : [];

    const compactScore = panel.querySelector('.lcp-compact-score');
    const statusEl = panel.querySelector('.lcp-status');
    const score =
      mode === 'compact'
        ? (compactScore && compactScore.textContent.trim()) || ''
        : (statusEl && statusEl.textContent.trim()) || '';

    const panelStyle = getComputedStyle(panel);
    const firstSurplus = panel.querySelector('.lcp-piece--surplus');
    const surplusStyles = firstSurplus
      ? (() => {
          const glyph = firstSurplus.querySelector('.lcp-piece__glyph');
          const after = getComputedStyle(firstSurplus, '::after');
          const outer = getComputedStyle(firstSurplus);
          const filterId = 'lcp-outline-' + (panel.dataset.advantage || 'player');
          const filterEl = document.getElementById(filterId);
          return {
            outerBg: outer.backgroundColor,
            outerShadow: outer.boxShadow,
            glyphFilter: getComputedStyle(glyph).filter,
            outlineFilterId: filterId,
            outlineFlood: filterEl
              ? filterEl.querySelector('feFlood')?.getAttribute('flood-color') || ''
              : '',
            outlineOffsets: filterEl ? filterEl.querySelectorAll('feOffset').length : 0,
            outlineBlur: filterEl
              ? filterEl.querySelector('feGaussianBlur')?.getAttribute('stdDeviation') || ''
              : '',
            afterContent: after.content,
            afterBg: after.backgroundImage,
            afterMaskImage: after.maskImage || after.webkitMaskImage || '',
            afterOpacity: after.opacity
          };
        })()
      : null;

    const compactInfo =
      mode === 'compact'
        ? (() => {
            const main = panel.querySelector('.lcp-compact-main');
            const rows = [...panel.querySelectorAll('.lcp-row')];
            const side = panel.querySelector('.lcp-compact-side');
            const card = panel.querySelector('.lcp-compact-card');
            const expand = panel.querySelector('.lcp-expand-btn');
            const rect = (el) => {
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { x: r.x, y: r.y, top: r.top, right: r.right, bottom: r.bottom, left: r.left, width: r.width, height: r.height };
            };
            const mainStyle = getComputedStyle(main);
            const cardStyle = card ? getComputedStyle(card) : panelStyle;
            const gap = parseFloat(mainStyle.rowGap) || 0;
            const paddingY = parseFloat(cardStyle.paddingTop) + parseFloat(cardStyle.paddingBottom);
            const borderY =
              parseFloat(cardStyle.borderTopWidth) + parseFloat(cardStyle.borderBottomWidth);
            const rowHeights = rows.map((row) => row.getBoundingClientRect().height);
            const expectedHeight =
              rowHeights.reduce((sum, value) => sum + value, 0) + gap + paddingY + borderY;
            const scoreRow = compactScore ? compactScore.closest('.lcp-row') : null;
            const scoreRowSide = scoreRow
              ? scoreRow.classList.contains('lcp-row--white')
                ? 'white'
                : 'black'
              : null;
            const scoreRowRect = rect(scoreRow);
            const scoreRect = rect(compactScore);
            return {
              rows: rows.length,
              rowHeights,
              gap,
              paddingY,
              borderY,
              expectedHeight,
              actualHeight: card ? card.getBoundingClientRect().height : panelRectRaw.height,
              panelHeight: panelRectRaw.height,
              hasHeader: !!panel.querySelector('.lcp-head'),
              labelCount: panel.querySelectorAll('.lcp-row-label').length,
              hasLegend: !!panel.querySelector('.lcp-legend'),
              scoreRect,
              expandRect: rect(expand),
              sideRect: rect(side),
              cardRect: rect(card),
              scoreRowRect,
              scoreRowSide,
              scoreText: compactScore ? compactScore.textContent.trim() : null,
              scoreTitle: compactScore ? compactScore.title : null,
              scoreSide: compactScore ? compactScore.dataset.side || null : null,
              expandExists: !!expand
            };
          })()
        : null;

    const fullInfo =
      mode === 'full'
        ? {
            hasHeader: !!panel.querySelector('.lcp-head'),
            labelCount: panel.querySelectorAll('.lcp-row-label').length,
            hasCollapse: !!panel.querySelector('.lcp-collapse-btn'),
            hasSettingsBtn: !!panel.querySelector('.lcp-settings-btn'),
            hasInlineSettings: !!panel.querySelector('.lcp-settings'),
            settingsHidden: !panel.querySelector('.lcp-settings') || panel.querySelector('.lcp-settings').hidden,
            inlineSettingKeys: [...panel.querySelectorAll('.lcp-settings [data-lcp-setting]')].map(
              (el) => el.dataset.lcpSetting
            ),
            hasCompactSide: !!panel.querySelector('.lcp-compact-side'),
            rowScores: [...panel.querySelectorAll('.lcp-row-score')].map((el) => ({
              text: el.textContent.trim(),
              hidden: el.hidden
            })),
            legendHidden: !legendEl || legendEl.hidden
          }
        : null;

    const movesEl = document.querySelector(
      '.analyse__moves, .puzzle__moves, .round__app r7lv'
    );
    const movesRect = movesEl ? movesEl.getBoundingClientRect() : null;
    const board = document.querySelector('.round__app__board, .analyse__board, .puzzle__board');
    const boardRect = board ? board.getBoundingClientRect() : null;
    const columnEl = document.querySelector('.rclock-top');
    const columnRect = columnEl ? columnEl.getBoundingClientRect() : null;

    return {
      mode,
      diff: panel.dataset.diff || '',
      leader: panel.dataset.leader || '',
      advantage: panel.dataset.advantage || '',
      playerColor: panel.dataset.playerColor || '',
      badge: panel.dataset.badge || '',
      score,
      legend,
      rows: { white: readRow('white'), black: readRow('black') },
      panelClass: panel.className,
      htmlClass: document.documentElement.className,
      hostTag: panel.parentElement.tagName + '.' + String(panel.parentElement.className),
      panelRect: {
        x: panelRectRaw.x,
        y: panelRectRaw.y,
        width: panelRectRaw.width,
        height: panelRectRaw.height,
        right: panelRectRaw.right,
        bottom: panelRectRaw.bottom
      },
      panelOverflow: {
        scrollWidth: panel.scrollWidth,
        clientWidth: panel.clientWidth,
        scrollHeight: panel.scrollHeight,
        clientHeight: panel.clientHeight
      },
      compact: compactInfo,
      full: fullInfo,
      styles: {
        accent: panelStyle.getPropertyValue('--lcp-accent').trim(),
        badgeBg: panelStyle.getPropertyValue('--lcp-badge-bg').trim(),
        tint: panelStyle.getPropertyValue('--lcp-tint').trim(),
        panelBg: panelStyle.backgroundColor,
        panelBgImage: panelStyle.backgroundImage,
        panelBorder: panelStyle.borderTopColor,
        panelShadow: panelStyle.boxShadow,
        cardBg: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).backgroundColor : null;
        })(),
        cardBgImage: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).backgroundImage : null;
        })(),
        cardBorder: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).borderTopColor : null;
        })(),
        cardShadow: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).boxShadow : null;
        })(),
        cardBorderTopWidth: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).borderTopWidth : null;
        })(),
        cardBorderRightWidth: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).borderRightWidth : null;
        })(),
        cardBorderRightColor: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).borderRightColor : null;
        })(),
        cardPaddingRight: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          return card ? getComputedStyle(card).paddingRight : null;
        })(),
        cardDivider: (() => {
          const card = panel.querySelector('.lcp-compact-card');
          if (!card) return null;
          const after = getComputedStyle(card, '::after');
          return {
            content: after.content,
            width: after.width,
            top: after.top,
            bottom: after.bottom,
            right: after.right,
            background: after.backgroundColor
          };
        })(),
        rowWhiteBg: (() => {
          const row = panel.querySelector('.lcp-row--white');
          return row ? getComputedStyle(row).backgroundColor : null;
        })(),
        rowBlackBg: (() => {
          const row = panel.querySelector('.lcp-row--black');
          return row ? getComputedStyle(row).backgroundColor : null;
        })(),
        leadingBorder: (() => {
          const row = document.querySelector('.lcp-row--leading') || panel.querySelector('.lcp-row');
          return row ? getComputedStyle(row).borderTopColor : null;
        })(),
        titleColor: (() => {
          const title = panel.querySelector('.lcp-title');
          return title ? getComputedStyle(title).color : null;
        })(),
        compactScoreBg: compactScore ? getComputedStyle(compactScore).backgroundImage : null,
        compactScoreColor: compactScore ? getComputedStyle(compactScore).color : null,
        firstSurplus: surplusStyles,
        pieceBackgrounds: [...panel.querySelectorAll('.lcp-piece')].map((el) => ({
          backgroundImage: getComputedStyle(el).backgroundImage,
          boxShadow: getComputedStyle(el).boxShadow,
          backgroundColor: getComputedStyle(el).backgroundColor
        })),
        dots: [...panel.querySelectorAll('.lcp-piece')].map((el) => {
          const dot = el.querySelector('.lcp-piece__dot');
          return {
            lastMove: el.classList.contains('lcp-piece--last-move'),
            hasDot: !!dot,
            dotDisplay: dot ? getComputedStyle(dot).display : null,
            dotShadow: dot ? getComputedStyle(dot).boxShadow : null,
            dotBorderWidth: dot ? getComputedStyle(dot).borderTopWidth : null,
            dotBorderColor: dot ? getComputedStyle(dot).borderTopColor : null,
            glyphBg: el.querySelector('.lcp-piece__glyph')
              ? getComputedStyle(el.querySelector('.lcp-piece__glyph')).backgroundImage
              : ''
          };
        })
      },
      movesRect: movesRect
        ? { x: movesRect.x, y: movesRect.y, width: movesRect.width, height: movesRect.height, bottom: movesRect.bottom }
        : null,
      boardRect: boardRect
        ? { x: boardRect.x, y: boardRect.y, width: boardRect.width, height: boardRect.height, right: boardRect.right, bottom: boardRect.bottom }
        : null,
      columnRect: columnRect
        ? { x: columnRect.x, y: columnRect.y, width: columnRect.width, right: columnRect.right }
        : null,
      roundApp: (() => {
        const app = document.querySelector('.round__app');
        if (!app) return null;
        const rect = app.getBoundingClientRect();
        const style = getComputedStyle(app);
        return {
          className: app.className,
          height: rect.height,
          gridAreas: style.gridTemplateAreas,
          nativeMaterial: [...document.querySelectorAll('.material')].map((el) => getComputedStyle(el).display)
        };
      })()
    };
  });
}

function actualComparable(state) {
  return {
    mode: state.mode,
    advantage: state.advantage,
    playerColor: state.playerColor,
    badge: state.badge,
    score: state.score,
    legend: state.legend,
    rows: { white: stripRow(state.rows.white), black: stripRow(state.rows.black) }
  };
}

async function waitForPanel(page, expected, options = {}) {
  const timeout = options.timeout || 5000;
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    last = await readPanelState(page);
    if (last) {
      try {
        assert.deepEqual(actualComparable(last), expectedComparable(expected));
        return last;
      } catch (_error) {
        /* keep waiting */
      }
    }
    await sleep(60);
  }
  throw new Error(
    'Panel state did not match.\nExpected:\n' +
      JSON.stringify(expectedComparable(expected), null, 2) +
      '\nActual:\n' +
      JSON.stringify(last ? actualComparable(last) : null, null, 2)
  );
}

async function waitForClass(page, selector, className, present, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ok = await page.evaluate(
      ({ sel, cls, want }) => {
        const el = document.querySelector(sel);
        return !!el && el.classList.contains(cls) === want;
      },
      { sel: selector, cls: className, want: present }
    );
    if (ok) return;
    await sleep(60);
  }
  throw new Error(`${selector} did not ${present ? 'gain' : 'lose'} class ${className}`);
}

async function waitForPanelGone(page, timeout = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const gone = await page.evaluate(
      () => !document.querySelector('.lcp-panel') && !document.documentElement.classList.contains('lcp-active')
    );
    if (gone) return;
    await sleep(60);
  }
  throw new Error('Panel was still present after disabling the extension.');
}

async function getOrientation(page) {
  return page.evaluate(() => {
    const wrap = document.querySelector('.cg-wrap');
    return wrap && wrap.classList.contains('orientation-black') ? 'black' : 'white';
  });
}

/* ---------------------------------------------------------------------- */
/* Deterministic fixture served at https://lichess.org/__lcp-fixture__     */
/* ---------------------------------------------------------------------- */

function buildFixtureHtml(scenarios) {
  const data = JSON.stringify(scenarios).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Captured Pieces fixture</title>
<style>
  :root { --board: 698px; --side: 341px; }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #f4f4f4; color: #222; font-family: "Segoe UI", Arial, sans-serif; }
  .round { padding: 64px 0 20px 380px; }
  .round__app {
    display: grid;
    width: calc(var(--board) + 15px + var(--side));
    grid-template-columns: var(--board) var(--side);
    column-gap: 15px;
    grid-template-rows: minmax(0, 1fr) 0 repeat(10, auto) minmax(0, 1fr);
    grid-template-areas:
      "board voice" "board ." "board mat-top" "board clock-top" "board expi-top"
      "board user-top" "board moves" "board controls" "board user-bot" "board expi-bot"
      "board clock-bot" "board mat-bot" "board ." "kb-move .";
  }
  .round__app__board { grid-area: board; width: var(--board); height: var(--board); background: repeating-conic-gradient(#b58863 0 25%, #f0d9b5 0 50%) 0 0 / 25% 25%; border-radius: 6px; overflow: hidden; }
  .round__app__board .cg-wrap { width: 100%; height: 100%; }
  cg-board { display: block; width: 100%; height: 100%; position: relative; }
  cg-board piece { display: block; position: absolute; width: 12.5%; height: 12.5%; opacity: 0; }
  .material { display: flex; align-items: center; gap: 4px; padding: 0 10px; color: #3b4250; font-size: 20px; background: #dfe3e8; border-radius: 8px; overflow: hidden; }
  .material-top { grid-area: mat-top; height: 40px; }
  .material-bottom { grid-area: mat-bot; height: 40px; }
  .rclock { display: flex; align-items: center; justify-content: center; height: 60px; font-size: 34px; font-weight: 300; background: #e7eaee; color: #222; border-radius: 8px; }
  .rclock-top { grid-area: clock-top; }
  .rclock-bottom { grid-area: clock-bot; background: #d9dee5; }
  .ruser { display: flex; align-items: center; height: 39px; padding: 0 10px; font-weight: 600; color: #26303d; background: #eef0f3; }
  .ruser-top { grid-area: user-top; }
  .ruser-bottom { grid-area: user-bot; }
  r7lv { grid-area: moves; display: block; height: 139px; overflow: hidden; padding: 6px 8px; background: #fff; border-radius: 8px; font-size: 12px; line-height: 20px; color: #222; }
  r7lv dv2x { display: block; }
  r7lv ukxz { display: inline-block; width: 22px; color: #8a94a3; }
  r7lv aux8 { display: inline-block; width: 44px; }
  .ruser a.user-link { color: inherit; text-decoration: none; }
  .ruser rating { margin-left: 4px; font-weight: 500; opacity: 0.75; }
  #top { position: fixed; top: 0; left: 0; right: 0; height: 44px; display: flex; align-items: center; justify-content: flex-end; padding: 0 24px; background: #262421; color: #d6d6d6; border-bottom: 1px solid #3c3934; z-index: 1000; }
  #top .site-buttons, #top .dasher { display: flex; align-items: center; }
  #user_tag { appearance: none; border: 0; padding: 0; background: none; color: inherit; font: 18px "Segoe UI", Arial, sans-serif; cursor: pointer; }
  #user_tag::after { content: ""; display: inline-block; width: 18px; height: 18px; margin-left: 8px; border: 2px solid #d0d0d0; border-radius: 50%; vertical-align: -3px; opacity: 0.9; }
  .fail-note { position: fixed; left: 10px; bottom: 10px; font: 12px monospace; color: #666; }
</style>
</head>
<body>
<header id="top"><div class="site-buttons"><div class="dasher"><button id="user_tag" class="toggle link" type="button">RagingMonkeyGS</button><div id="dasher_app" class="dropdown"></div></div></div></header>
<main class="round">
  <div class="round__app variant-standard">
    <div class="round__app__board main-board">
      <div class="cg-wrap orientation-white"><cg-board id="board"></cg-board></div>
    </div>
    <div class="material material-top" id="matTop"></div>
    <div class="rclock rclock-top">00:30</div>
    <div class="ruser ruser-top"><a class="user-link ulpt" href="/@/FixtureWhite">White player</a><rating>1700</rating></div>
    <r7lv><dv2x id="moves"></dv2x></r7lv>
    <div class="ruser ruser-bottom"><a class="user-link ulpt" href="/@/FixtureBlack">Black player</a><rating>1800</rating></div>
    <div class="rclock rclock-bottom">00:30</div>
    <div class="material material-bottom" id="matBottom"></div>
  </div>
</main>
<div class="fail-note">Local deterministic fixture (intercepted lichess.org URL)</div>
<script>
  window.__LCP_FIXTURE__ = ${data};
  (function () {
    const DATA = window.__LCP_FIXTURE__;
    const boardEl = document.getElementById('board');
    const movesEl = document.getElementById('moves');
    const matTop = document.getElementById('matTop');
    const matBottom = document.getElementById('matBottom');
    const ROLE_ORDER = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
    let scenario = 'main';
    let ply = 0;

    function addPiece(className, left, top) {
      const el = document.createElement('piece');
      el.className = className;
      el.style.left = left + '%';
      el.style.top = top + '%';
      boardEl.appendChild(el);
    }

    function render() {
      const data = DATA[scenario];
      const step = data.steps[ply];
      boardEl.textContent = '';
      const flipped = document.querySelector('.cg-wrap').classList.contains('orientation-black');
      const files = 'abcdefgh';
      for (const [square, piece] of Object.entries(step.board || {})) {
        const file = files.indexOf(square[0]);
        const rank = Number(square[1]) - 1;
        const col = flipped ? 7 - file : file;
        const row = flipped ? rank : 7 - rank;
        addPiece(piece.color + ' ' + piece.role, col * 12.5, row * 12.5);
      }
      movesEl.textContent = '';
      step.sans.forEach(function (san, index) {
        if (index % 2 === 0) {
          const number = document.createElement('ukxz');
          number.textContent = String(index / 2 + 1);
          movesEl.appendChild(number);
        }
        const move = document.createElement('aux8');
        move.textContent = san;
        movesEl.appendChild(move);
      });
      matTop.textContent = ply >= 3 ? '♟♟' : '';
      matBottom.textContent = ply >= 4 ? '♙♙' : '';
      document.title = 'Fixture ' + scenario + ' ply ' + ply;
    }

    window.__fixture = {
      load: function (name) {
        if (!DATA[name]) throw new Error('unknown scenario ' + name);
        scenario = name;
        ply = 0;
        render();
      },
      go: function (nextPly) {
        ply = Math.max(0, Math.min(DATA[scenario].steps.length - 1, nextPly));
        render();
      },
      next: function () {
        ply = Math.min(DATA[scenario].steps.length - 1, ply + 1);
        render();
      },
      all: function () {
        ply = DATA[scenario].steps.length - 1;
        render();
      },
      flip: function (color) {
        const wrap = document.querySelector('.cg-wrap');
        wrap.classList.toggle('orientation-black', color === 'black');
        wrap.classList.toggle('orientation-white', color !== 'black');
        render();
      },
      theme: function (mode) {
        document.documentElement.classList.toggle('light', mode === 'light');
        document.documentElement.classList.toggle('dark', mode === 'dark');
        document.body.dataset.theme = mode;
      },
      state: function () {
        return { scenario: scenario, ply: ply, maxPly: DATA[scenario].steps.length - 1 };
      }
    };
    render();
  })();
</script>
</body>
</html>`;
}

/* ---------------------------------------------------------------------- */
/* Layout / marker assertions                                              */
/* ---------------------------------------------------------------------- */

async function gotoLichess(page, url, readySelector, timeout = 45000) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      await page.waitForSelector(readySelector, { timeout: 2500 });
      const title = await page.title();
      if (!/just a moment/i.test(title)) return;
    } catch (_error) {
      /* retry while Cloudflare or Lichess finishes rendering */
    }
    await sleep(400);
  }
  throw new Error(`Timed out waiting for ${readySelector} on ${url} (title: ${await page.title()})`);
}

function assertCompactLayout(state, contextLabel) {
  assert.equal(state.mode, 'compact', `${contextLabel}: compact mode`);
  assert.ok(state.panelClass.includes('lcp-panel--compact'), `${contextLabel}: compact class present`);
  const info = state.compact;
  assert.ok(info, `${contextLabel}: compact layout metrics available`);
  assert.equal(info.rows, 2, `${contextLabel}: compact mode has exactly two rows`);
  assert.equal(info.hasHeader, false, `${contextLabel}: compact mode has no header`);
  assert.equal(info.labelCount, 0, `${contextLabel}: compact mode has no row labels`);
  assert.equal(info.hasLegend, false, `${contextLabel}: compact mode has no legend`);
  assert.equal(info.expandExists, true, `${contextLabel}: expand button exists`);
  assert.ok(info.cardRect, `${contextLabel}: compact card frame exists`);
  assert.ok(
    Math.abs(info.actualHeight - info.expectedHeight) <= 1,
    `${contextLabel}: compact card height equals two rows + gap + frame (${info.actualHeight} vs ${info.expectedHeight})`
  );
  assert.ok(
    Math.abs(info.panelHeight - info.actualHeight) <= 1,
    `${contextLabel}: compact panel height matches its card (${info.panelHeight} vs ${info.actualHeight})`
  );
  assert.ok(info.actualHeight <= 90, `${contextLabel}: compact panel stays around two lines (${info.actualHeight}px)`);
  for (const [name, rect] of [
    ['score badge', info.scoreRect],
    ['expand button', info.expandRect],
    ['side rail', info.sideRect]
  ]) {
    assert.ok(rect, `${contextLabel}: ${name} exists`);
    assert.ok(
      rect.top >= state.panelRect.y - 0.5 &&
        rect.bottom <= state.panelRect.bottom + 0.5 &&
        rect.left >= state.panelRect.x - 0.5 &&
        rect.right <= state.panelRect.right + 0.5,
      `${contextLabel}: ${name} stays inside the compact panel without adding height`
    );
  }
  assert.ok(
    info.expandRect.left >= info.cardRect.right - 0.5,
    `${contextLabel}: unfold button sits outside the card border to the right (${info.expandRect.left} vs ${info.cardRect.right})`
  );
  const expectedScoreSide = state.leader === 'black' ? 'black' : 'white';
  assert.equal(info.scoreRowSide, expectedScoreSide, `${contextLabel}: score sits on the leading row`);
  assert.equal(info.scoreSide, expectedScoreSide, `${contextLabel}: score row data-side matches`);
  assert.ok(
    info.scoreRect.right <= info.scoreRowRect.right + 0.5 &&
      info.scoreRect.right >= info.scoreRowRect.right - 7,
    `${contextLabel}: score badge is aligned to the right edge of its row (${info.scoreRect.right} vs ${info.scoreRowRect.right})`
  );
  assert.ok(
    info.scoreRect.right <= info.cardRect.right + 0.5 && info.scoreRect.left >= info.cardRect.left - 0.5,
    `${contextLabel}: score badge stays inside the card border`
  );
  assert.ok(info.expandRect.height >= 18, `${contextLabel}: expand button has a usable hit target height`);
}

function assertFullLayout(state, contextLabel) {
  assert.equal(state.mode, 'full', `${contextLabel}: full mode`);
  assert.ok(!state.panelClass.includes('lcp-panel--compact'), `${contextLabel}: compact class removed`);
  const info = state.full;
  assert.ok(info, `${contextLabel}: full layout metrics available`);
  assert.equal(info.hasHeader, true, `${contextLabel}: full mode has header`);
  assert.equal(info.labelCount, 2, `${contextLabel}: full mode has two row labels`);
  assert.equal(info.hasCollapse, true, `${contextLabel}: collapse button exists`);
  assert.equal(info.hasSettingsBtn, true, `${contextLabel}: settings button exists in unfolded mode`);
  assert.equal(info.hasInlineSettings, true, `${contextLabel}: inline settings exist in unfolded mode`);
  assert.equal(info.hasCompactSide, false, `${contextLabel}: compact side rail removed`);
}

function assertRowInvariants(state, side, contextLabel) {
  const row = state.rows[side];
  if (!row.length) return;

  row.forEach((piece, index) => {
    assert.equal(piece.order, String(index + 1), `${contextLabel} ${side} order at index ${index}`);
    assert.ok(piece.ply !== null, `${contextLabel} ${side} piece ${index} has a known ply`);
  });

  const plies = row.map((piece) => Number(piece.ply));
  assert.deepEqual(
    plies,
    [...plies].sort((a, b) => a - b),
    `${contextLabel} ${side} pieces are in ascending capture order`
  );
  assert.equal(new Set(plies).size, plies.length, `${contextLabel} ${side} plies are unique`);

  assert.equal(row[row.length - 1].latest, true, `${contextLabel} ${side} newest piece is marked latest`);
  assert.ok(
    row.slice(0, -1).every((piece) => !piece.latest),
    `${contextLabel} ${side} only the newest piece is marked latest`
  );

  const tops = row.map((piece) => piece.layoutTop);
  assert.ok(
    Math.max(...tops) - Math.min(...tops) < 1.5,
    `${contextLabel} ${side} row stays on one line`
  );
  for (let i = 1; i < row.length; i += 1) {
    assert.ok(
      row[i].layoutX > row[i - 1].layoutX,
      `${contextLabel} ${side} x increases from oldest to newest (${row[i - 1].layoutX} -> ${row[i].layoutX})`
    );
  }
  assert.ok(
    row[row.length - 1].layoutRight <= state.panelRect.right + 2,
    `${contextLabel} ${side} newest piece stays inside the panel`
  );
  assert.ok(
    row[0].layoutX >= state.panelRect.x - 2,
    `${contextLabel} ${side} oldest piece stays inside the panel`
  );
}

function assertLatestMarkers(state, contextLabel, { fullMode = false } = {}) {
  const all = [
    ...state.rows.white.map((piece) => ({ ...piece, side: 'white' })),
    ...state.rows.black.map((piece) => ({ ...piece, side: 'black' }))
  ].filter((piece) => piece.ply !== null);
  const lastMoves = all.filter((piece) => piece.lastMove);
  if (all.length) {
    const maxPly = Math.max(...all.map((piece) => Number(piece.ply)));
    assert.equal(lastMoves.length, 1, `${contextLabel} exactly one overall latest piece`);
    assert.equal(Number(lastMoves[0].ply), maxPly, `${contextLabel} overall latest is the highest capture ply`);
  } else {
    assert.equal(lastMoves.length, 0, `${contextLabel} no latest marker without captures`);
  }

  // No diagonal-hatch backgrounds remain.
  for (const piece of state.styles.pieceBackgrounds) {
    assert.equal(piece.backgroundImage, 'none', `${contextLabel}: no diagonal hatch/background image on pieces`);
  }

  // Only the overall latest piece carries the red dot; every dot is visible.
  let visibleDots = 0;
  for (const dot of state.styles.dots) {
    if (dot.lastMove) {
      assert.equal(dot.hasDot, true, `${contextLabel}: last-move piece has a red dot element`);
      assert.equal(dot.dotDisplay, 'block', `${contextLabel}: last-move dot is visible`);
      assert.equal(dot.dotShadow, 'none', `${contextLabel}: last-move dot has no reddish glow`);
      assert.equal(dot.dotBorderColor, 'rgb(255, 255, 255)', `${contextLabel}: last-move dot has a clean white outline`);
      assert.ok(
        parseFloat(dot.dotBorderWidth) > 0 && parseFloat(dot.dotBorderWidth) <= 1.1,
        `${contextLabel}: last-move dot white outline is thin (${dot.dotBorderWidth})`
      );
      visibleDots += 1;
    } else {
      assert.ok(
        !dot.hasDot || dot.dotDisplay === 'none',
        `${contextLabel}: non-latest pieces never show the red dot`
      );
    }
  }
  assert.equal(visibleDots, lastMoves.length, `${contextLabel}: red dot count matches the latest capture`);

  if (fullMode) {
    assert.ok(state.full, `${contextLabel}: full metrics available`);
  }
}

function assertNoHorizontalOverflow(state, contextLabel) {
  assert.ok(
    state.panelOverflow.scrollWidth <= state.panelOverflow.clientWidth + 1,
    `${contextLabel} panel has no horizontal overflow`
  );
}

function assertViewportNoHorizontalOverflow(state, contextLabel) {
  // For real pages make sure the tray itself never forces horizontal page scroll.
  assert.ok(
    state.panelRect.right <= 1460,
    `${contextLabel}: panel stays inside the desktop viewport (${state.panelRect.right})`
  );
}

function assertSurplusOutline(state, contextLabel, relation, { imageMode = false } = {}) {
  assert.equal(state.advantage, relation, `${contextLabel}: advantage relation`);
  assert.equal(state.styles.accent, ACCENTS[relation], `${contextLabel}: accent CSS variable`);
  if (!state.styles.firstSurplus) return;
  const s = state.styles.firstSurplus;
  assert.equal(s.outerShadow, 'none', `${contextLabel}: no rounded-square outer box-shadow`);
  assert.ok(
    s.outerBg === 'rgba(0, 0, 0, 0)' || s.outerBg === 'transparent',
    `${contextLabel}: no rounded-square background tile (${s.outerBg})`
  );
  assert.match(s.glyphFilter, /drop-shadow|url\(/, `${contextLabel}: outline is drawn via CSS filter on the piece glyph`);
  assert.match(
    s.glyphFilter,
    new RegExp(`url\\(["']?#?lcp-outline-${relation}["']?\\)`),
    `${contextLabel}: piece glyph uses the SVG outline filter for ${relation} (${s.glyphFilter})`
  );
  assert.equal(
    s.outlineFlood.toLowerCase(),
    ACCENTS[relation],
    `${contextLabel}: SVG outline flood colour matches accent ${ACCENTS[relation]}`
  );
  assert.ok(
    s.outlineOffsets >= 12,
    `${contextLabel}: SVG outline filter uses multi-direction offset dilation (${s.outlineOffsets} offsets)`
  );
  assert.equal(s.outlineBlur, '', `${contextLabel}: SVG outline filter has no blurred threshold`);
  if (imageMode) {
    assert.notEqual(s.afterContent, 'none', `${contextLabel}: tint overlay exists in image mode`);
    assert.match(s.afterBg, /linear-gradient/, `${contextLabel}: tint overlay is a colour gradient`);
    assert.match(s.afterMaskImage, /url\(/, `${contextLabel}: tint overlay is masked by the piece SVG`);
    assert.ok(Number(s.afterOpacity) >= 0.25 && Number(s.afterOpacity) <= 0.6, `${contextLabel}: tint is a light shade`);
  }
}

/* ---------------------------------------------------------------------- */
/* Test runner                                                             */
/* ---------------------------------------------------------------------- */

async function main() {
  const browserPath = findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcp-e2e-'));
  console.log(`Browser: ${browserPath}`);
  console.log(`Profile: ${userDataDir}`);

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

  const fixtureScenarios = buildFixtureScenarios();
  const fixtureHtml = buildFixtureHtml(fixtureScenarios);
  await context.route('https://lichess.org/__lcp-fixture__*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixtureHtml })
  );
  const fixtureProfiles = {
    RagingMonkeyGS: {
      username: 'RagingMonkeyGS',
      perfs: {
        bullet: { games: 12, rating: 812 },
        blitz: { games: 40, rating: 695 },
        rapid: { games: 0, rating: 1500 },
        chess960: { games: 2, rating: 1600 }
      }
    }
  };
  const fixtureRecent = {
    RagingMonkeyGS: [{ perf: 'blitz' }, { perf: 'bullet' }, { perf: 'blitz' }]
  };
  await context.route(
    /^https:\/\/lichess\.org\/api\/(?:user|games\/user)\/RagingMonkeyGS/,
    (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/games/user/')) {
        const body = fixtureRecent.RagingMonkeyGS.map((game) => JSON.stringify(game)).join('\n') + '\n';
        return route.fulfill({ status: 200, contentType: 'application/x-ndjson', body });
      }
      if (url.pathname === '/api/user/RagingMonkeyGS') {
        // Reproduce Lichess rate-limiting the combined profile endpoint;
        // the extension must fall back to per-perf endpoints.
        return route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Use an oauth token to get more requests per minute.' })
        });
      }
      const perfMatch = url.pathname.match(/^\/api\/user\/RagingMonkeyGS\/perf\/([^/]+)$/);
      if (perfMatch) {
        const perf = fixtureProfiles.RagingMonkeyGS.perfs[perfMatch[1]];
        const payload = perf
          ? {
              user: { name: 'RagingMonkeyGS' },
              perf: {
                glicko: { rating: perf.rating, provisional: perf.prov },
                nb: perf.games
              }
            }
          : {
              user: { name: 'RagingMonkeyGS' },
              perf: { glicko: { rating: 1500, provisional: true }, nb: 0 }
            };
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(payload)
        });
      }
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"Not found"}' });
    }
  );

  const pageErrors = [];

  try {
    /* -------------------------------------------------------------- */
    /* 1. Extension popup                                             */
    /* -------------------------------------------------------------- */
    console.log('1. Extension popup');
    let extInfo = null;
    for (const url of ['edge://extensions-internals/', 'chrome://extensions-internals/']) {
      const internals = await context.newPage();
      try {
        await internals.goto(url, { waitUntil: 'domcontentloaded', timeout: 12000 });
        await internals.waitForFunction(
          () => {
            try {
              return Array.isArray(JSON.parse(document.body.innerText));
            } catch (_error) {
              return false;
            }
          },
          { timeout: 10000 }
        );
        const list = JSON.parse(await internals.locator('body').innerText());
        extInfo = list.find((item) => item.name === EXTENSION_NAME) || null;
      } catch (_error) {
        extInfo = null;
      } finally {
        await internals.close();
      }
      if (extInfo) break;
    }
    assert.ok(extInfo, 'Extension is listed in the browser extension internals');
    assert.ok(extInfo.id, 'Extension id is available');
    const extId = extInfo.id;

    const popup = await context.newPage();
    await popup.setViewportSize({ width: 390, height: 660 });
    popup.on('pageerror', (error) => pageErrors.push('popup pageerror: ' + error.message));
    await popup.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
    await popup.waitForSelector('.lcp-preview');

    const setToggle = async (key, value) => {
      await popup.locator(`[data-setting="${key}"]`).evaluate((el, next) => {
        if (el.type === 'checkbox') {
          if (el.checked !== next) el.click();
        } else {
          el.value = next;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, value);
    };
    const popupChecked = async (key) => popup.locator(`[data-setting="${key}"]`).isChecked();
    const popupValue = async (key) => popup.locator(`[data-setting="${key}"]`).inputValue();

    const popupInfo = await popup.evaluate(() => {
      const panels = [...document.querySelectorAll('[data-preview-panel]')];
      const active = panels.find((panel) => !panel.hidden);
      const visible = (root, selector) =>
        [...root.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0).length;
      return {
        width: document.body.getBoundingClientRect().width,
        scrollHeight: document.body.scrollHeight,
        controls: Object.fromEntries(
          [...document.querySelectorAll('[data-setting]')].map((input) => [
            input.dataset.setting,
            input.type === 'checkbox' ? input.checked : input.value
          ])
        ),
        hint: document.getElementById('previewHint').textContent,
        visiblePanels: panels.filter((panel) => !panel.hidden).map((panel) => panel.dataset.previewPanel),
        active: active
          ? {
              mode: active.dataset.previewPanel,
              advantage: active.dataset.advantage,
              rows: visible(active, '.lcp-row'),
              headers: visible(active, '.lcp-head'),
              labels: visible(active, '.lcp-row-label'),
              legends: visible(active, '.lcp-legend'),
              compactScore: active.querySelector('.lcp-compact-score')?.textContent.trim() || null
            }
          : null,
        fullLegend: [...document.querySelectorAll('[data-preview-panel="full"] .lcp-legend-item')].map(
          (el) => el.textContent.trim()
        ),
        fullPieces: document.querySelectorAll('[data-preview-panel="full"] .lcp-piece').length,
        compactPieces: document.querySelectorAll('[data-preview-panel="compact"] .lcp-piece').length,
        lastDots: [...document.querySelectorAll('[data-preview-panel="full"] .lcp-piece--last-move')].map(
          (el) => getComputedStyle(el.querySelector('.lcp-piece__dot')).display
        )
      };
    });
    assert.ok(popupInfo.width <= 400, 'Popup width fits Chrome extension popups');
    assert.ok(popupInfo.scrollHeight <= 600, `Compact popup fits 600px (got ${popupInfo.scrollHeight})`);
    assert.deepEqual(popupInfo.controls, DEFAULT_CONTROLS);
    assert.deepEqual(popupInfo.visiblePanels, ['compact']);
    assert.match(popupInfo.hint, /^compact/);
    assert.deepEqual(popupInfo.active, {
      mode: 'compact',
      advantage: 'player',
      rows: 2,
      headers: 0,
      labels: 0,
      legends: 0,
      compactScore: '+6'
    });
    assert.deepEqual(popupInfo.fullLegend, ['Gold = your material lead', 'Red dot = last capture']);
    assert.equal(popupInfo.fullPieces, 6);
    assert.equal(popupInfo.compactPieces, 6);
    assert.deepEqual(popupInfo.lastDots, ['block']);
    await popup.locator('.popup').screenshot({ path: path.join(ARTIFACTS, 'popup.png') });

    /* -------------------------------------------------------------- */
    /* 2. Fixture: compact mode, order, outlines, perspective         */
    /* -------------------------------------------------------------- */
    console.log('2. Fixture: compact mode, latest markers, outlines, perspective');
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push('fixture pageerror: ' + error.message));
    await page.goto(FIXTURE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lcp-panel');
    await page.waitForFunction(() => document.documentElement.classList.contains('lcp-active'));

    // Initial empty board state in compact mode.
    let state = await waitForPanel(page, expectedState([]));
    assertCompactLayout(state, 'empty');
    assert.equal(state.advantage, 'even');
    assert.equal(state.score, '=');
    assert.equal(state.badge, '=');
    assert.equal(state.legend.length, 0);
    assert.equal(state.styles.accent, ACCENTS.even);
    assert.ok(state.htmlClass.includes('lcp-classic-pieces'));
    assertLatestMarkers(state, 'empty');

    // Walk through scenario "main" ply by ply (includes non-capture plies).
    for (let ply = 1; ply <= SCENARIO_MOVES.main.length; ply += 1) {
      await page.evaluate((nextPly) => window.__fixture.go(nextPly), ply);
      state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main.slice(0, ply)));
      assertCompactLayout(state, `main ply ${ply}`);
      assertLatestMarkers(state, `main ply ${ply}`);
      assertRowInvariants(state, 'white', `main ply ${ply}`);
      assertRowInvariants(state, 'black', `main ply ${ply}`);
      assertNoHorizontalOverflow(state, `main ply ${ply}`);
    }

    // Final main state, player White leads by 8: gold compact badge, gold piece
    // outlines/tints on the unmatched queen and the unmatched black pawn.
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main));
    assert.equal(state.advantage, 'player');
    assert.equal(state.score, '+8');
    assert.equal(state.badge, '+8');
    assert.equal(state.legend.length, 0);
    assert.deepEqual(
      state.rows.white.map((p) => [p.role, p.surplus, p.latest, p.lastMove, p.ply]),
      [
        ['pawn', false, false, false, '3'],
        ['queen', true, true, true, '7']
      ]
    );
    assert.deepEqual(
      state.rows.black.map((p) => [p.role, p.surplus, p.latest, p.lastMove, p.ply]),
      [
        ['pawn', false, false, false, '4'],
        ['pawn', true, true, false, '6']
      ]
    );
    assert.equal(state.compact.scoreTitle, 'You are ahead by 8');
    assert.ok(state.htmlClass.includes('lcp-auto-width'), 'Auto-width is on by default');
    assert.ok(
      state.panelRect.width < state.columnRect.width - 40,
      `Auto-width shrinks the compact panel to its captured lines (${state.panelRect.width} vs ${state.columnRect.width})`
    );
    assert.ok(
      Math.abs(state.panelRect.x - state.columnRect.x) <= 2,
      `Auto-width panel is aligned to the left of the column (${state.panelRect.x} vs ${state.columnRect.x})`
    );
    assertSurplusOutline(state, 'main (player leads, classic)', 'player', { imageMode: false });
    assertLatestMarkers(state, 'main final');

    // Player Elo: choosing a mode is all it takes; only the signed-in profile
    // name in the site header gets the rating, player rows stay untouched.
    await setToggle('eloMode', 'recent');
    await page.waitForFunction(
      () => {
        const tag = document.getElementById('user_tag');
        const elo = tag && tag.querySelector('.lcp-elo');
        return elo && elo.textContent === ' (695)';
      },
      null,
      { timeout: 6000 }
    );
    const eloState = await page.evaluate(() => {
      const tag = document.getElementById('user_tag');
      return {
        tagText: tag.textContent,
        eloText: tag.querySelector('.lcp-elo')?.textContent,
        ruserElo: document.querySelectorAll('.ruser .lcp-elo').length,
        topRuserText: document.querySelector('.ruser-top a.user-link').textContent,
        bottomRuserText: document.querySelector('.ruser-bottom a.user-link').textContent,
        topRatingDisplay: getComputedStyle(document.querySelector('.ruser-top rating')).display,
        bottomRatingDisplay: getComputedStyle(document.querySelector('.ruser-bottom rating')).display
      };
    });
    assert.equal(eloState.tagText, 'RagingMonkeyGS (695)', 'recent Elo is appended to the header profile name');
    assert.equal(eloState.eloText, ' (695)', 'header profile Elo uses the recent mode rating');
    assert.equal(eloState.ruserElo, 0, 'player rows do not get Elo suffixes');
    assert.equal(eloState.topRuserText, 'White player', 'player row names stay untouched');
    assert.equal(eloState.bottomRuserText, 'Black player', 'player row names stay untouched');
    assert.notEqual(eloState.topRatingDisplay, 'none', 'native player row rating stays visible');
    assert.notEqual(eloState.bottomRatingDisplay, 'none', 'native player row rating stays visible');
    await popup.waitForFunction(
      () => {
        const select = document.getElementById('eloModeSelect');
        return (
          select &&
          [...select.options].some((option) => option.textContent === 'Recent 3+2 (695)')
        );
      },
      null,
      { timeout: 5000 }
    );
    const eloOptions = await popup.evaluate(() =>
      [...document.querySelectorAll('#eloModeSelect option')].map((option) => [
        option.value,
        option.textContent
      ])
    );
    assert.deepEqual(eloOptions[0], ['none', 'None'], 'first Elo option is None');
    assert.deepEqual(eloOptions[1], ['recent', 'Recent 3+2 (695)'], 'second Elo option is recent');
    assert.ok(
      eloOptions.some(([value, label]) => value === 'blitz' && label === '3+2 (695)'),
      'Blitz option shows the current rating'
    );
    assert.ok(
      eloOptions.some(([value, label]) => value === 'rapid' && label === '10+0 (?)'),
      'unrated mode option shows (?)'
    );
    assert.ok(
      eloOptions.some(([value, label]) => value === 'chess960' && label === '960 (1600)'),
      'variant option shows its rating'
    );

    await setToggle('eloMode', 'rapid');
    await page.waitForFunction(
      () => {
        const tag = document.getElementById('user_tag');
        const elo = tag && tag.querySelector('.lcp-elo');
        return elo && elo.textContent === ' (?)';
      },
      null,
      { timeout: 5000 }
    );
    const rapidElo = await page.evaluate(() => ({
      tagText: document.getElementById('user_tag').textContent,
      eloText: document.querySelector('#user_tag .lcp-elo')?.textContent
    }));
    assert.equal(rapidElo.eloText, ' (?)', 'unrated profile in chosen mode shows (?)');
    assert.equal(rapidElo.tagText, 'RagingMonkeyGS (?)', 'header profile name shows unrated marker');

    await setToggle('eloMode', 'none');
    await page.waitForFunction(() => !document.querySelector('.lcp-elo'), null, {
      timeout: 5000
    });
    const noneElo = await page.evaluate(() => ({
      tagText: document.getElementById('user_tag').textContent,
      spans: document.querySelectorAll('.lcp-elo').length,
      topRatingDisplay: getComputedStyle(document.querySelector('.ruser-top rating')).display
    }));
    assert.equal(noneElo.spans, 0, 'None option adds no Elo');
    assert.equal(noneElo.tagText, 'RagingMonkeyGS', 'None option restores the profile name');
    assert.notEqual(noneElo.topRatingDisplay, 'none', 'native player row rating remains visible');

    await setToggle('eloMode', 'recent');
    await page.waitForFunction(
      () => document.querySelector('#user_tag .lcp-elo')?.textContent === ' (695)',
      null,
      { timeout: 5000 }
    );
    await page.screenshot({ path: path.join(ARTIFACTS, 'elo-header-fixed.png') });
    await setToggle('eloMode', 'none');
    await page.waitForFunction(() => !document.querySelector('.lcp-elo'), null, {
      timeout: 5000
    });
    assert.equal(
      await popupValue('eloMode'),
      'none',
      'Elo mode returns to None default'
    );

    const noNativeTitle = await page.evaluate(() =>
      [...document.querySelectorAll('.lcp-piece')].every((el) => !el.hasAttribute('title'))
    );
    assert.equal(noNativeTitle, true, 'captured pieces do not use native verbose title tooltips');

    // Hovering a captured piece highlights its capture square, the capturing
    // piece (in the tray if it was captured later, or on the board if alive),
    // the capturing move in the list, and a solid purple silhouette outline.
    await page.locator('.lcp-row--white .lcp-piece[data-ply="3"]').hover();
    await sleep(80);
    const hoverTrayCapturer = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const square = document.querySelector('.lcp-hover-square');
      const move = document.querySelector('.lcp-hover-move');
      const tip = document.querySelector('.lcp-capture-tip');
      const tipIcon = tip ? tip.querySelector('.lcp-capture-tip__piece') : null;
      const hoveredGlyph = panel.querySelector('.lcp-piece--hovered .lcp-piece__glyph');
      const hoveredPiece = panel.querySelector('.lcp-piece--hovered');
      return {
        hovered: !!panel.querySelector('.lcp-piece--hovered[data-ply="3"]'),
        surplus: !!(hoveredPiece && hoveredPiece.classList.contains('lcp-piece--surplus')),
        outlineFilter: hoveredGlyph ? getComputedStyle(hoveredGlyph).filter : '',
        outlineColor: getComputedStyle(document.documentElement).getPropertyValue('--lcp-hover').trim(),
        hoverOutlineFlood:
          document.querySelector('#lcp-outline-hover feFlood')?.getAttribute('flood-color') || '',
        squareHidden: !square || square.hidden,
        squareLeft: square ? square.style.left : null,
        squareTop: square ? square.style.top : null,
        capturerInTray: !!panel.querySelector('.lcp-piece[data-ply="4"].lcp-hover-capturer-tray'),
        capturerOnBoard: !!document.querySelector('cg-board piece.lcp-hover-capturer-board'),
        moveText: move ? move.textContent.trim() : null,
        tipHidden: !tip || tip.hidden,
        tipText: tip ? tip.textContent.trim() : null,
        tipIconClass: tipIcon ? tipIcon.className : null
      };
    });
    assert.equal(hoverTrayCapturer.hovered, true, 'hovered captured piece is marked');
    assert.equal(hoverTrayCapturer.surplus, false, 'hovered pawn is a matched piece without surplus outline');
    assert.match(
      hoverTrayCapturer.outlineFilter || '',
      /lcp-outline-hover/,
      'hovered piece gets the solid silhouette outline without waiting for a click'
    );
    assert.doesNotMatch(
      hoverTrayCapturer.outlineFilter || '',
      /lcp-outline-(?:player|enemy|even)/,
      'matched piece is outlined around the figure itself, not a surplus outline'
    );
    assert.equal(hoverTrayCapturer.outlineColor.toUpperCase(), '#B56CFF', 'hover highlight uses the default purple colour');
    assert.equal(hoverTrayCapturer.hoverOutlineFlood.toLowerCase(), '#b56cff', 'hover outline SVG filter is purple');
    assert.equal(hoverTrayCapturer.squareHidden, false, 'captured square overlay is visible');
    assert.equal(hoverTrayCapturer.squareLeft, '37.5%', 'd5 square overlay left position');
    assert.equal(hoverTrayCapturer.squareTop, '37.5%', 'd5 square overlay top position');
    assert.equal(hoverTrayCapturer.capturerInTray, true, 'later-captured capturer is highlighted in the tray');
    assert.equal(hoverTrayCapturer.capturerOnBoard, false, 'no board piece highlighted when capturer was captured');
    assert.equal(hoverTrayCapturer.moveText, 'exd5', 'capturing move is highlighted in the move list');
    assert.equal(hoverTrayCapturer.tipHidden, true, 'annotation does not appear on hover alone');
    assert.equal(hoverTrayCapturer.tipText, null, 'no annotation text is created before a click');

    // Make the moves area small/scrollable, then hover another capture: the
    // moves list must scroll so the highlighted capturing move is visible.
    await page.evaluate(() => {
      const moves = document.querySelector('r7lv');
      moves.style.height = '48px';
      moves.style.overflowY = 'auto';
      moves.scrollTop = 0;
    });
    await page.locator('.lcp-row--white .lcp-piece[data-ply="7"]').hover();
    await sleep(80);
    const hoverBoardCapturer = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const square = document.querySelector('.lcp-hover-square');
      const move = document.querySelector('.lcp-hover-move');
      const tip = document.querySelector('.lcp-capture-tip');
      const tipIcon = tip ? tip.querySelector('.lcp-capture-tip__piece') : null;
      const hoveredPiece = panel.querySelector('.lcp-piece--hovered');
      const hoveredGlyph = hoveredPiece ? hoveredPiece.querySelector('.lcp-piece__glyph') : null;
      const moves = document.querySelector('r7lv');
      const movesRect = moves.getBoundingClientRect();
      const moveRect = move ? move.getBoundingClientRect() : null;
      return {
        squareLeft: square ? square.style.left : null,
        squareTop: square ? square.style.top : null,
        surplus: !!(hoveredPiece && hoveredPiece.classList.contains('lcp-piece--surplus')),
        outlineFilter: hoveredGlyph ? getComputedStyle(hoveredGlyph).filter : '',
        capturerInTray: !!panel.querySelector('.lcp-hover-capturer-tray'),
        capturerOnBoard: document.querySelector('cg-board piece.lcp-hover-capturer-board')?.className || null,
        moveText: move ? move.textContent.trim() : null,
        scrollTop: moves.scrollTop,
        moveVisible: !!moveRect && moveRect.top >= movesRect.top - 1 && moveRect.bottom <= movesRect.bottom + 1,
        tipText: tip ? tip.textContent.trim() : null,
        tipIconClass: tipIcon ? tipIcon.className : null,
        boardInfo: {
          boardRect: document.querySelector('cg-board').getBoundingClientRect().toJSON(),
          whitePieces: [...document.querySelectorAll('cg-board piece.white')].map((el) => ({
            cls: el.className,
            style: el.getAttribute('style'),
            rect: el.getBoundingClientRect().toJSON()
          }))
        }
      };
    });
    assert.equal(hoverBoardCapturer.squareLeft, '0%', 'a2 square overlay left position');
    assert.equal(hoverBoardCapturer.squareTop, '75%', 'a2 square overlay top position');
    assert.equal(hoverBoardCapturer.surplus, true, 'hovered surplus queen carries its gold outline');
    assert.match(
      hoverBoardCapturer.outlineFilter || '',
      /lcp-outline-player[^,]*lcp-outline-hover/,
      'red hover outline wraps the existing gold surplus outline instead of replacing it'
    );
    assert.equal(hoverBoardCapturer.capturerInTray, false, 'no tray capturer when capturer is still on the board');
    assert.match(
      hoverBoardCapturer.capturerOnBoard || '',
      /white knight/,
      'surviving white knight on a2 is highlighted: ' + JSON.stringify(hoverBoardCapturer)
    );
    assert.equal(hoverBoardCapturer.moveText, 'Nxa2', 'Nxa2 move is highlighted');
    assert.ok(hoverBoardCapturer.scrollTop > 0, 'moving to a hidden capture scrolls the move list');
    assert.equal(hoverBoardCapturer.moveVisible, true, 'highlighted move is scrolled into view');
    const hoverBoardTipHidden = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      return !tip || tip.hidden;
    });
    assert.equal(hoverBoardTipHidden, true, 'annotation still does not appear on hover alone');

    await page.mouse.move(0, 0);
    await sleep(80);
    const hoverCleared = await page.evaluate(() => ({
      squareHidden: !document.querySelector('.lcp-hover-square') || document.querySelector('.lcp-hover-square').hidden,
      hovered: !!document.querySelector('.lcp-piece--hovered'),
      capturerTray: !!document.querySelector('.lcp-hover-capturer-tray'),
      capturerBoard: !!document.querySelector('.lcp-hover-capturer-board'),
      move: !!document.querySelector('.lcp-hover-move'),
      tipHidden: !document.querySelector('.lcp-capture-tip') || document.querySelector('.lcp-capture-tip').hidden
    }));
    assert.deepEqual(
      hoverCleared,
      { squareHidden: true, hovered: false, capturerTray: false, capturerBoard: false, move: false, tipHidden: true },
      'hover highlights clear when leaving the tray'
    );

    // Click toggles the annotation while hover details stay independent:
    // 1st click shows it, 2nd hides only the tooltip (the hovered figure keeps
    // its outline, captured square, capturer and move), 3rd shows it again.
    const pinnedPiece = page.locator('.lcp-row--black .lcp-piece[data-ply="4"]');
    await pinnedPiece.click();
    await sleep(80);
    const clickShow = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      const icon = tip ? tip.querySelector('.lcp-capture-tip__piece') : null;
      const move = document.querySelector('.lcp-hover-move');
      const hovered = document.querySelector('.lcp-piece--hovered');
      const hoveredGlyph = hovered ? hovered.querySelector('.lcp-piece__glyph') : null;
      const card = document.querySelector('.lcp-compact-card') || document.querySelector('.lcp-panel');
      const tipRect = tip ? tip.getBoundingClientRect() : null;
      const cardRect = card ? card.getBoundingClientRect() : null;
      return {
        tipHidden: !tip || tip.hidden,
        tipText: tip ? tip.textContent.trim() : null,
        iconClass: icon ? icon.className : null,
        moveText: move ? move.textContent.trim() : null,
        hoveredPly: hovered ? hovered.dataset.ply : null,
        outlineFilter: hoveredGlyph ? getComputedStyle(hoveredGlyph).filter : '',
        tipPlacement: tip ? tip.dataset.placement : null,
        tipAboveTray: !!(tipRect && cardRect && tipRect.bottom <= cardRect.top + 0.5)
      };
    });
    assert.equal(clickShow.tipHidden, false, 'first click shows the annotation');
    assert.match(
      clickShow.tipText || '',
      /^Captured by .+ at turn #2 on d5$/,
      'click annotation shows capturing queen, turn #2 and capture square d5'
    );
    assert.match(clickShow.iconClass || '', /lcp-piece--black/, 'click annotation icon is the black capturing piece');
    assert.match(clickShow.iconClass || '', /lcp-piece--queen/, 'click annotation icon is the black queen');
    assert.equal(clickShow.moveText, 'Qxd5', 'first click highlights the capturing move');
    assert.equal(clickShow.hoveredPly, '4', 'clicked figure is outlined while the pointer is on it');
    assert.match(clickShow.outlineFilter || '', /lcp-outline-hover/, 'clicked figure keeps the solid purple silhouette outline');
    assert.equal(clickShow.tipPlacement, 'top', 'annotation prefers the space above the tray');
    assert.equal(clickShow.tipAboveTray, true, 'annotation sits above both tray rows without covering them');

    await pinnedPiece.click();
    await sleep(80);
    const clickHide = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      const hovered = document.querySelector('.lcp-piece--hovered');
      const hoveredGlyph = hovered ? hovered.querySelector('.lcp-piece__glyph') : null;
      const move = document.querySelector('.lcp-hover-move');
      return {
        tipHidden: !tip || tip.hidden,
        hoveredPly: hovered ? hovered.dataset.ply : null,
        outlineFilter: hoveredGlyph ? getComputedStyle(hoveredGlyph).filter : '',
        moveText: move ? move.textContent.trim() : null,
        squareHidden: !document.querySelector('.lcp-hover-square') || document.querySelector('.lcp-hover-square').hidden,
        capturerTray: !!document.querySelector('.lcp-piece[data-ply="7"].lcp-hover-capturer-tray')
      };
    });
    assert.equal(clickHide.tipHidden, true, 'second click hides only the annotation');
    assert.equal(clickHide.hoveredPly, '4', 'pointer figure stays marked after hiding the annotation');
    assert.match(clickHide.outlineFilter || '', /lcp-outline-hover/, 'solid red outline remains after hiding the annotation');
    assert.equal(clickHide.moveText, 'Qxd5', 'capturing move highlight remains after hiding the annotation');
    assert.equal(clickHide.squareHidden, false, 'captured square highlight remains after hiding the annotation');
    assert.equal(clickHide.capturerTray, true, 'capturing figure highlight remains after hiding the annotation');

    await pinnedPiece.click();
    await sleep(80);
    const clickShowAgain = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      const move = document.querySelector('.lcp-hover-move');
      return {
        tipHidden: !tip || tip.hidden,
        moveText: move ? move.textContent.trim() : null
      };
    });
    assert.equal(clickShowAgain.tipHidden, false, 'third click shows the annotation again');
    assert.equal(clickShowAgain.moveText, 'Qxd5', 'third click highlights the move again');

    // Leaving the figure fades the tooltip out and clears hover details.
    await page.mouse.move(0, 0);
    const fadeStart = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      return {
        tipHidden: !tip || tip.hidden,
        leaving: !!(tip && tip.classList.contains('lcp-capture-tip--leaving')),
        hovered: !!document.querySelector('.lcp-piece--hovered'),
        capturerTray: !!document.querySelector('.lcp-hover-capturer-tray'),
        move: !!document.querySelector('.lcp-hover-move'),
        squareHidden: !document.querySelector('.lcp-hover-square') || document.querySelector('.lcp-hover-square').hidden
      };
    });
    assert.equal(fadeStart.tipHidden, false, 'tooltip stays mounted during its short fade-out');
    assert.equal(fadeStart.leaving, true, 'leaving the figure starts the tooltip fade-out');
    assert.equal(fadeStart.hovered, false, 'hover outline clears when leaving the figure');
    assert.equal(fadeStart.capturerTray, false, 'capturer highlight clears when leaving the figure');
    assert.equal(fadeStart.move, false, 'move highlight clears when leaving the figure');
    assert.equal(fadeStart.squareHidden, true, 'captured square clears when leaving the figure');
    await sleep(240);
    const fadeDone = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      return {
        tipHidden: !tip || tip.hidden,
        leaving: !!(tip && tip.classList.contains('lcp-capture-tip--leaving'))
      };
    });
    assert.deepEqual(fadeDone, { tipHidden: true, leaving: false }, 'tooltip is fully hidden after the fade-out');

    // Moving to another figure starts a fade-out; clicking the new figure
    // during that fade replaces the old tooltip immediately.
    const bottomRowPiece = page.locator('.lcp-row--white .lcp-piece[data-ply="7"]');
    await pinnedPiece.click();
    await sleep(60);
    await bottomRowPiece.hover();
    const fadeDuringMove = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      const hovered = document.querySelector('.lcp-piece--hovered');
      return {
        tipHidden: !tip || tip.hidden,
        leaving: !!(tip && tip.classList.contains('lcp-capture-tip--leaving')),
        hoveredPly: hovered ? hovered.dataset.ply : null
      };
    });
    assert.equal(fadeDuringMove.tipHidden, false, 'old tooltip is still fading while pointer is on another figure');
    assert.equal(fadeDuringMove.leaving, true, 'moving to another figure fades the old tooltip');
    assert.equal(fadeDuringMove.hoveredPly, '7', 'new figure is outlined as soon as the pointer reaches it');
    await bottomRowPiece.click();
    await sleep(30);
    const swapped = await page.evaluate(() => {
      const tip = document.querySelector('.lcp-capture-tip');
      const panel = document.querySelector('.lcp-panel');
      const card = document.querySelector('.lcp-compact-card') || panel;
      const tipRect = tip ? tip.getBoundingClientRect() : null;
      const cardRect = card ? card.getBoundingClientRect() : null;
      const rows = [...panel.querySelectorAll('.lcp-row')].map((row) => row.getBoundingClientRect());
      const hovered = document.querySelector('.lcp-piece--hovered');
      return {
        hidden: !tip || tip.hidden,
        leaving: !!(tip && tip.classList.contains('lcp-capture-tip--leaving')),
        opacity: tip ? Number(getComputedStyle(tip).opacity) : 0,
        text: tip ? tip.textContent.trim() : null,
        hoveredPly: hovered ? hovered.dataset.ply : null,
        placement: tip ? tip.dataset.placement : null,
        tipAboveTray: !!(tipRect && cardRect && tipRect.bottom <= cardRect.top + 0.5),
        overlapsRows: !!(
          tipRect &&
          rows.some(
            (rect) =>
              tipRect.left < rect.right &&
              tipRect.right > rect.left &&
              tipRect.top < rect.bottom &&
              tipRect.bottom > rect.top
          )
        ),
        anchorX: tip ? tip.style.getPropertyValue('--lcp-tip-anchor-x') : ''
      };
    });
    assert.equal(swapped.hidden, false, 'clicking another figure during the fade shows the new annotation');
    assert.equal(swapped.leaving, false, 'new tooltip replaces the fading one immediately');
    assert.equal(swapped.opacity, 1, 'replacement tooltip is immediately fully visible');
    assert.match(swapped.text || '', /at turn #4 on a2$/, 'replacement tooltip shows the new capture details');
    assert.equal(swapped.hoveredPly, '7', 'replacement figure stays outlined');
    assert.equal(swapped.placement, 'top', 'bottom-row annotation still prefers the space above the tray');
    assert.equal(swapped.tipAboveTray, true, 'bottom-row annotation sits above both rows');
    assert.equal(swapped.overlapsRows, false, 'bottom-row annotation never overlaps either tray row');
    assert.match(swapped.anchorX || '', /^\d+px$/, 'annotation caret is aligned to the clicked figure');
    await bottomRowPiece.click();
    await page.mouse.move(0, 0);
    await sleep(40);
    await page.evaluate(() => {
      const moves = document.querySelector('r7lv');
      moves.style.height = '';
      moves.style.overflowY = '';
      moves.scrollTop = 0;
    });
    await sleep(80);

    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-compact.png'));

    // Flip the board so Black is at the bottom ("us"). White still leads by 8,
    // so the advantage is now the opponent's: red-orange badge and outlines.
    await page.evaluate(() => window.__fixture.flip('black'));
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { playerColor: 'black' }));
    assert.equal(state.advantage, 'enemy');
    assert.equal(state.playerColor, 'black');
    assert.equal(state.score, '+8');
    assert.equal(state.compact.scoreTitle, 'Opponent is ahead by 8');
    assert.equal(state.styles.accent, ACCENTS.enemy);
    assert.ok(
      state.htmlClass.includes('lcp-color-lichess')
        ? state.styles.compactScoreColor === 'rgb(43, 11, 2)'
        : Number(state.styles.compactScoreBg.includes('linear-gradient'))
    );
    assertSurplusOutline(state, 'main (enemy leads, classic)', 'enemy', { imageMode: false });
    assertLatestMarkers(state, 'main enemy-leads');
    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-enemy.png'));

    // Flip back: gold again.
    await page.evaluate(() => window.__fixture.flip('white'));
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { playerColor: 'white' }));
    assert.equal(state.advantage, 'player');
    assert.equal(state.styles.accent, ACCENTS.player);

    // Compact inline settings: the gear opens them without unfolding, the dim
    // control sits in half a grid row, and the slider is inverted (0 = almost
    // invisible, 100 = fully visible) without rebuilding pieces while dragged.
    await page.locator('.lcp-settings-btn').click();
    const compactSettings = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const grid = panel.querySelector('.lcp-settings-grid');
      const dim = panel.querySelector('[data-role="dim-control"]');
      const btn = panel.querySelector('.lcp-settings-btn');
      const box = panel.querySelector('.lcp-settings');
      const gr = grid.getBoundingClientRect();
      const dr = dim.getBoundingClientRect();
      return {
        panelCompact: panel.classList.contains('lcp-panel--compact'),
        hidden: box.hidden,
        expanded: btn.getAttribute('aria-expanded'),
        gridWidth: gr.width,
        dimWidth: dr.width,
        hasRange: !!dim.querySelector('input[type="range"]')
      };
    });
    assert.equal(compactSettings.panelCompact, true, 'gear opens settings without unfolding');
    assert.equal(compactSettings.hidden, false, 'compact gear shows inline settings');
    assert.equal(compactSettings.expanded, 'true');
    assert.equal(compactSettings.hasRange, true);
    assert.ok(
      compactSettings.dimWidth <= compactSettings.gridWidth * 0.6,
      `dim control occupies half a grid row (${compactSettings.dimWidth} vs ${compactSettings.gridWidth})`
    );

    // Schematic line-art glyphs.
    await setToggle('schematicPieces', true);
    await page.waitForFunction(
      () =>
        document.documentElement.classList.contains('lcp-schematic-pieces') &&
        [...document.querySelectorAll('.lcp-panel .lcp-piece__glyph')].every(
          (glyph) => !!glyph.querySelector('svg.lcp-piece__schematic')
        ),
      { timeout: 4000 }
    );
    const schematicInfo = await page.evaluate(() =>
      [...document.querySelectorAll('.lcp-panel .lcp-piece__glyph svg.lcp-piece__schematic')].map(
        (svg) => ({
          viewBox: svg.getAttribute('viewBox'),
          paths: svg.querySelectorAll('path').length,
          bodies: svg.querySelectorAll('.lcp-piece__schematic-body').length,
          lines: svg.querySelectorAll('.lcp-piece__schematic-line').length,
          d: svg.querySelectorAll('path')[0]?.getAttribute('d')?.length || 0,
          lineD: svg.querySelectorAll('path')[1]?.getAttribute('d')?.length || 0
        })
      )
    );
    assert.ok(schematicInfo.length > 0, 'captured pieces use schematic SVG glyphs');
    assert.ok(
      schematicInfo.every(
        (item) =>
          item.viewBox === '0 0 1533 1760' &&
          item.paths === 2 &&
          item.bodies === 1 &&
          item.lines === 1 &&
          item.d > 100 &&
          item.lineD > 100
      ),
      'schematic glyphs use a body silhouette plus the Lichess line-art paths'
    );
    const schematicSurplus = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const read = (selector) => {
        const glyph = panel.querySelector(selector);
        if (!glyph) return null;
        const svg = glyph.querySelector('svg.lcp-piece__schematic');
        if (!svg) return null;
        const body = svg.querySelector('.lcp-piece__schematic-body');
        const line = svg.querySelector('.lcp-piece__schematic-line');
        const glyphStyle = getComputedStyle(glyph);
        const svgStyle = getComputedStyle(svg);
        const bodyStyle = getComputedStyle(body);
        const lineStyle = getComputedStyle(line);
        return {
          glyphFilter: glyphStyle.filter,
          svgFilter: svgStyle.filter,
          bodyFill: bodyStyle.fill,
          lineFill: lineStyle.fill,
          lineStroke: lineStyle.stroke
        };
      };
      return {
        accent: getComputedStyle(panel).getPropertyValue('--lcp-accent').trim(),
        white: read('.lcp-piece--white.lcp-piece--surplus .lcp-piece__glyph'),
        black: read('.lcp-piece--black.lcp-piece--surplus .lcp-piece__glyph')
      };
    });
    assert.ok(schematicSurplus.white && schematicSurplus.black, 'both surplus colours are present');
    assert.equal(
      schematicSurplus.white.glyphFilter,
      'none',
      'schematic surplus pieces do not get an added outline filter'
    );
    assert.equal(
      schematicSurplus.black.glyphFilter,
      'none',
      'schematic surplus pieces do not get an added outline filter'
    );
    assert.equal(schematicSurplus.white.svgFilter, 'none', 'schematic pieces have no drop-shadow outline');
    assert.equal(schematicSurplus.black.svgFilter, 'none', 'schematic pieces have no drop-shadow outline');
    assert.equal(
      schematicSurplus.white.bodyFill,
      'rgb(255, 194, 71)',
      'schematic surplus replaces the grey body of white pieces with the accent'
    );
    assert.equal(
      schematicSurplus.white.lineStroke,
      'rgb(51, 51, 51)',
      'schematic white pieces keep their black lines when highlighted'
    );
    assert.equal(
      schematicSurplus.black.bodyFill,
      'rgb(51, 51, 51)',
      'schematic black pieces keep their black body when highlighted'
    );
    assert.equal(
      schematicSurplus.black.lineFill,
      'rgb(255, 194, 71)',
      'schematic surplus replaces the grey lines of black pieces with the accent'
    );

    // Dim matched captures: inverted slider, min is nearly invisible, and no
    // DOM churn while dragging.
    await setToggle('dimMatched', true);
    await waitForClass(page, '.lcp-panel', 'lcp-dim-matched', true, 4000);
    const dimDrag = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const range = panel.querySelector('.lcp-inline-dim-range');
      const matched = panel.querySelector(
        '.lcp-piece--matched:not(.lcp-piece--last-move)'
      );
      const surplus = panel.querySelector('.lcp-piece--surplus');
      const read = () => ({
        opacity: Number(getComputedStyle(matched).opacity),
        surplusOpacity: Number(getComputedStyle(surplus).opacity),
        sameNode: matched === panel.querySelector('.lcp-piece--matched:not(.lcp-piece--last-move)'),
        connected: matched.isConnected
      });
      const set = (value) => {
        range.value = String(value);
        range.dispatchEvent(new Event('input', { bubbles: true }));
        return read();
      };
      const low = set(0);
      const mid = set(60);
      const high = set(100);
      range.value = '60';
      range.dispatchEvent(new Event('input', { bubbles: true }));
      return { low, mid, high };
    });
    assert.ok(dimDrag.low.opacity <= 0.06, `minimum slider is almost invisible (${dimDrag.low.opacity})`);
    assert.ok(dimDrag.mid.opacity > 0.55 && dimDrag.mid.opacity < 0.68, 'default slider value is medium');
    assert.equal(dimDrag.high.opacity, 1, 'maximum slider is fully visible');
    assert.ok(
      dimDrag.low.sameNode && dimDrag.low.connected && dimDrag.mid.sameNode && dimDrag.high.sameNode,
      'dragging the dim slider updates in place without rebuilding piece nodes'
    );
    assert.equal(dimDrag.low.surplusOpacity, 1, 'surplus pieces stay fully visible');
    await setToggle('dimMatched', false);
    await setToggle('schematicPieces', false);
    await page.locator('.lcp-settings-btn').click();
    assert.equal(
      await page.evaluate(() => document.querySelector('.lcp-settings').hidden),
      true,
      'compact gear closes inline settings'
    );

    // Name-only positions leave just the settings gear (no unfold button),
    // and the nickname score badge has its own style setting.
    await setToggle('capturePosition', 'names');
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return (
          panel &&
          panel.classList.contains('lcp-panel--trigger-only') &&
          panel.querySelector('.lcp-settings-btn') &&
          !panel.querySelector('.lcp-expand-btn')?.getClientRects().length
        );
      },
      { timeout: 4000 }
    );
    const triggerOnly = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const gear = panel.querySelector('.lcp-settings-btn');
      const expand = panel.querySelector('.lcp-expand-btn');
      const card = panel.querySelector('.lcp-compact-card');
      const tray = document.querySelector('.ruser-bottom .lcp-nick-tray');
      const score = tray ? tray.querySelector('.lcp-nick-score') : null;
      return {
        triggerOnly: panel.classList.contains('lcp-panel--trigger-only'),
        gearVisible: gear.getClientRects().length > 0,
        expandHidden: !expand || expand.getClientRects().length === 0,
        cardHidden: !card || card.getClientRects().length === 0,
        trayExists: !!tray,
        scoreText: score ? score.textContent.trim() : null,
        scoreColored: score ? score.classList.contains('lcp-nick-score--colored') : false,
        settingsHidden: panel.querySelector('.lcp-settings').hidden
      };
    });
    assert.equal(triggerOnly.triggerOnly, true);
    assert.equal(triggerOnly.gearVisible, true, 'trigger-only keeps the settings gear');
    assert.equal(triggerOnly.expandHidden, true, 'trigger-only hides the unfold button');
    assert.equal(triggerOnly.cardHidden, true, 'trigger-only hides the two-row card');
    assert.equal(triggerOnly.trayExists, true, 'captured pieces render under the player names');
    assert.equal(triggerOnly.scoreText, '+8');
    assert.equal(triggerOnly.scoreColored, false, 'minimal nickname score is uncolored by default');
    assert.equal(triggerOnly.settingsHidden, true);

    await setToggle('nickScoreStyle', 'colored');
    await page.waitForFunction(
      () => !!document.querySelector('.ruser-bottom .lcp-nick-score--colored'),
      { timeout: 4000 }
    );
    const coloredScore = await page.evaluate(() => {
      const score = document.querySelector('.ruser-bottom .lcp-nick-score--colored');
      const style = getComputedStyle(score);
      return {
        text: score.textContent.trim(),
        color: style.color,
        backgroundImage: style.backgroundImage,
        backgroundColor: style.backgroundColor
      };
    });
    assert.equal(coloredScore.text, '+8');
    assert.ok(
      /linear-gradient/.test(coloredScore.backgroundImage) ||
        coloredScore.backgroundColor === 'rgb(255, 194, 71)',
      `colored nickname score uses the gold accent (${coloredScore.backgroundColor} / ${coloredScore.backgroundImage})`
    );
    await setToggle('nickScoreStyle', 'none');
    await page.waitForFunction(
      () => !document.querySelector('.lcp-nick-score'),
      { timeout: 4000 }
    );
    await setToggle('nickScoreStyle', 'minimal');

    // The gear still toggles settings in trigger-only mode.
    await page.locator('.lcp-settings-btn').click();
    const triggerSettings = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      return {
        hidden: panel.querySelector('.lcp-settings').hidden,
        triggerOnly: panel.classList.contains('lcp-panel--trigger-only')
      };
    });
    assert.equal(triggerSettings.hidden, false, 'gear opens settings when the tray is off');
    assert.equal(triggerSettings.triggerOnly, true);
    await page.locator('.lcp-settings-btn').click();

    await setToggle('capturePosition', 'right');
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return (
          panel &&
          !panel.classList.contains('lcp-panel--trigger-only') &&
          panel.querySelector('.lcp-expand-btn')?.getClientRects().length > 0
        );
      },
      { timeout: 4000 }
    );
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { playerColor: 'white' }));

    // Expand from the compact tray -> full panel; mode syncs to the popup.
    await page.locator('.lcp-expand-btn').click();
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { compact: false }), { timeout: 6000 });
    assertFullLayout(state, 'expanded main');
    assert.deepEqual(state.legend, ['Gold = your material lead', 'Red dot = last capture']);
    assertSurplusOutline(state, 'expanded main', 'player', { imageMode: false });
    assertLatestMarkers(state, 'expanded main', { fullMode: true });
    assertNoHorizontalOverflow(state, 'expanded main');

    // The full header has a settings button that unfolds the inline settings.
    const settingsBefore = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const btn = panel.querySelector('.lcp-settings-btn');
      const box = panel.querySelector('.lcp-settings');
      return {
        hidden: box.hidden,
        expanded: btn.getAttribute('aria-expanded'),
        keys: [...box.querySelectorAll('[data-lcp-setting]')].map((el) => el.dataset.lcpSetting)
      };
    });
    assert.equal(settingsBefore.hidden, true, 'Inline settings start collapsed');
    assert.equal(settingsBefore.expanded, 'false');
    assert.ok(settingsBefore.keys.includes('autoWidth'));
    assert.ok(settingsBefore.keys.includes('colorScheme'));
    await page.locator('.lcp-settings-btn').click();
    const settingsOpen = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const btn = panel.querySelector('.lcp-settings-btn');
      const box = panel.querySelector('.lcp-settings');
      return { hidden: box.hidden, expanded: btn.getAttribute('aria-expanded') };
    });
    assert.equal(settingsOpen.hidden, false, 'Settings button unfolds inline settings');
    assert.equal(settingsOpen.expanded, 'true');
    // Inline setting changes apply live and sync back to the popup.
    await page.locator('.lcp-settings [data-lcp-setting="autoWidth"]').click();
    const startInlineSync = Date.now();
    while (Date.now() - startInlineSync < 4000) {
      if ((await popupChecked('autoWidth')) === false) break;
      await sleep(60);
    }
    assert.equal(await popupChecked('autoWidth'), false, 'Inline auto-width off syncs to popup');
    await page.locator('.lcp-settings [data-lcp-setting="autoWidth"]').click();
    const startInlineSyncBack = Date.now();
    while (Date.now() - startInlineSyncBack < 4000) {
      if ((await popupChecked('autoWidth')) === true) break;
      await sleep(60);
    }
    assert.equal(await popupChecked('autoWidth'), true, 'Inline auto-width on syncs to popup');
    await page.locator('.lcp-settings-btn').click();
    const settingsClosed = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const btn = panel.querySelector('.lcp-settings-btn');
      return { hidden: panel.querySelector('.lcp-settings').hidden, expanded: btn.getAttribute('aria-expanded') };
    });
    assert.equal(settingsClosed.hidden, true, 'Settings button folds inline settings again');
    assert.equal(settingsClosed.expanded, 'false');
    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-full.png'), 1);

    // Popup reflects the expand click and shows the full preview without scrolling.
    const popupAfterExpand = await (async () => {
      const start = Date.now();
      while (Date.now() - start < 4000) {
        const info = await popup.evaluate(() => ({
          visiblePanels: [...document.querySelectorAll('[data-preview-panel]')]
            .filter((panel) => !panel.hidden)
            .map((panel) => panel.dataset.previewPanel),
          hint: document.getElementById('previewHint').textContent,
          scrollHeight: document.body.scrollHeight
        }));
        if (info.visiblePanels.join() === 'full') return info;
        await sleep(60);
      }
      throw new Error('Popup did not reflect the expand click');
    })();
    assert.match(popupAfterExpand.hint, /^full/);
    assert.ok(popupAfterExpand.scrollHeight <= 600, `Full popup fits 600px (got ${popupAfterExpand.scrollHeight})`);
    await popup.locator('.popup').screenshot({ path: path.join(ARTIFACTS, 'popup-full.png') });

    // Collapse from the full header -> compact again.
    await page.locator('.lcp-collapse-btn').click();
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main), { timeout: 6000 });
    assertCompactLayout(state, 'collapsed main');
    const startCollapsePopup = Date.now();
    let popupCollapsedMode = null;
    while (Date.now() - startCollapsePopup < 4000) {
      popupCollapsedMode = await popup.evaluate(() => {
        const panel = [...document.querySelectorAll('[data-preview-panel]')].find((el) => !el.hidden);
        return panel ? panel.dataset.previewPanel : null;
      });
      if (popupCollapsedMode === 'compact') break;
      await sleep(60);
    }
    assert.equal(popupCollapsedMode, 'compact', 'Popup reflects collapse');

    // En passant scenario.
    await page.evaluate(() => window.__fixture.load('ep'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    for (let ply = 1; ply <= SCENARIO_MOVES.ep.length; ply += 1) {
      await page.evaluate((nextPly) => window.__fixture.go(nextPly), ply);
      state = await waitForPanel(page, expectedState(SCENARIO_MOVES.ep.slice(0, ply)));
      assertCompactLayout(state, `ep ply ${ply}`);
    }
    assert.equal(state.advantage, 'even');
    assert.equal(state.score, '=');
    assert.deepEqual(
      state.rows.white.map((p) => [p.role, p.ply, p.latest, p.lastMove, p.surplus]),
      [['pawn', '5', true, false, false]]
    );
    assert.deepEqual(
      state.rows.black.map((p) => [p.role, p.ply, p.latest, p.lastMove, p.surplus]),
      [['pawn', '6', true, true, false]]
    );
    assertLatestMarkers(state, 'ep final');

    // Promotion capture + promoted queen being captured.
    await page.evaluate(() => window.__fixture.load('special'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    for (let ply = 1; ply <= SCENARIO_MOVES.special.length; ply += 1) {
      await page.evaluate((nextPly) => window.__fixture.go(nextPly), ply);
      state = await waitForPanel(page, expectedState(SCENARIO_MOVES.special.slice(0, ply)));
      assertCompactLayout(state, `special ply ${ply}`);
      assertLatestMarkers(state, `special ply ${ply}`);
      assertRowInvariants(state, 'white', `special ply ${ply}`);
      assertRowInvariants(state, 'black', `special ply ${ply}`);
    }
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.special));
    // White captured 2 pawns + rook (7), Black captured the promoted queen (9):
    // Black leads by 2, so for White the advantage is the opponent's (red).
    assert.equal(state.advantage, 'enemy');
    assert.equal(state.score, '+2');
    assert.equal(state.playerColor, 'white');
    assert.deepEqual(
      state.rows.white.map((p) => [p.role, p.order, p.ply, p.surplus, p.latest, p.lastMove]),
      [
        ['pawn', '1', '3', true, false, false],
        ['pawn', '2', '5', true, false, false],
        ['rook', '3', '9', true, true, false]
      ]
    );
    assert.deepEqual(
      state.rows.black.map((p) => [p.role, p.order, p.ply, p.surplus, p.latest, p.lastMove]),
      [['queen', '1', '10', true, true, true]]
    );
    assertSurplusOutline(state, 'special (enemy leads, classic)', 'enemy', { imageMode: false });
    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-promotion.png'));

    // 15-piece single-line layout stress test at the 341px column width, in
    // compact mode (narrower tray because of the side rail).
    await page.evaluate(() => window.__fixture.load('main'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    const fifteen = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const row = panel.querySelector('.lcp-row--white');
      const tray = row.querySelector('.lcp-tray');
      const score = panel.querySelector('.lcp-compact-score');
      score.textContent = '+15';
      tray.textContent = '';
      const roles = ['pawn', 'pawn', 'pawn', 'pawn', 'pawn', 'pawn', 'pawn', 'pawn', 'knight', 'knight', 'bishop', 'bishop', 'rook', 'rook', 'queen'];
      roles.forEach((role, index) => {
        const el = document.createElement('span');
        el.className = 'lcp-piece lcp-piece--black lcp-piece--' + role;
        el.innerHTML = '<span class="lcp-piece__glyph">♟</span>';
        if (index === 14) {
          el.classList.add('lcp-piece--surplus', 'lcp-piece--latest', 'lcp-piece--last-move');
          el.insertAdjacentHTML('beforeend', '<span class="lcp-piece__dot"></span>');
        }
        tray.appendChild(el);
      });
      panel.classList.add('lcp-has-surplus', 'lcp-has-latest');
      const trayRect = tray.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const cardRect = panel.querySelector('.lcp-compact-card').getBoundingClientRect();
      const scoreRect = score.getBoundingClientRect();
      const pieces = [...tray.querySelectorAll('.lcp-piece')].map((el) => {
        const rect = el.getBoundingClientRect();
        return { x: rect.x, top: rect.top, right: rect.right, width: rect.width };
      });
      return {
        tray: { left: trayRect.left, right: trayRect.right, width: trayRect.width, scrollWidth: tray.scrollWidth, clientWidth: tray.clientWidth },
        pieces,
        score: { left: scoreRect.left, right: scoreRect.right, top: scoreRect.top, bottom: scoreRect.bottom },
        row: { left: rowRect.left, right: rowRect.right, top: rowRect.top, bottom: rowRect.bottom },
        card: { right: cardRect.right },
        panelWidth: panel.getBoundingClientRect().width,
        panelHeight: panel.getBoundingClientRect().height
      };
    });
    assert.equal(fifteen.pieces.length, 15);
    assert.ok(fifteen.pieces.every((p) => Math.abs(p.top - fifteen.pieces[0].top) < 1), 'all 15 compact pieces share one line');
    assert.ok(fifteen.pieces[14].right <= fifteen.tray.right + 0.5, '15th (latest) piece stays inside compact tray');
    assert.ok(fifteen.pieces[0].x >= fifteen.tray.left - 0.5, 'first piece stays inside compact tray');
    assert.ok(
      fifteen.pieces[14].right <= fifteen.score.left + 0.5,
      `15th piece stays left of the score badge (${fifteen.pieces[14].right} vs ${fifteen.score.left})`
    );
    assert.ok(
      fifteen.score.right <= fifteen.row.right + 0.5 && fifteen.score.right >= fifteen.row.right - 7,
      `score badge is right-aligned in the winning row (${fifteen.score.right} vs ${fifteen.row.right})`
    );
    assert.ok(fifteen.score.right <= fifteen.card.right + 0.5, 'score badge stays inside the card border');
    assert.ok(fifteen.tray.scrollWidth <= fifteen.tray.clientWidth + 1, '15-piece compact tray does not overflow');
    assert.ok(fifteen.panelWidth >= 300 && fifteen.panelWidth <= 342, '15-piece panel fits the desktop column width');
    assert.ok(fifteen.panelHeight <= 90, 'compact panel still only two lines with 15 pieces');

    // Move to the first capture so the signature changes and the content
    // script rebuilds its tray after the manual DOM injection, then reset.
    await page.evaluate(() => window.__fixture.go(3));
    await waitForPanel(page, expectedState(SCENARIO_MOVES.main.slice(0, 3)), { timeout: 2500 });
    await page.evaluate(() => window.__fixture.go(0));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });

    /* -------------------------------------------------------------- */
    /* 3. Popup -> tab settings sync                                  */
    /* -------------------------------------------------------------- */
    console.log('3. Popup settings sync');
    await page.evaluate(() => window.__fixture.load('main'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    await page.evaluate(() => window.__fixture.all());
    await waitForPanel(page, expectedState(SCENARIO_MOVES.main));

    // Newest on left, no gold highlight (still compact).
    await setToggle('newestOnRight', false);
    await setToggle('highlightSurplus', false);
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, { newestOnRight: false, highlightSurplus: false })
    );
    assertCompactLayout(state, 'newest-left compact');
    assert.equal(state.advantage, 'player');
    assert.equal(state.score, '+8');
    assert.equal(state.legend.length, 0);
    assert.equal(state.rows.white.some((p) => p.surplus), false);
    assert.equal(state.rows.black.some((p) => p.surplus), false);
    assert.equal(state.styles.firstSurplus, null, 'no surplus classes when highlight is off');
    const leftmostWhite = Math.min(...state.rows.white.map((p) => p.layoutX));
    const leftmostBlack = Math.min(...state.rows.black.map((p) => p.layoutX));
    const whiteLatest = state.rows.white.find((p) => p.latest);
    const blackLatest = state.rows.black.find((p) => p.latest);
    assert.ok(Math.abs(whiteLatest.layoutX - leftmostWhite) < 0.5, 'White latest piece is leftmost');
    assert.ok(Math.abs(blackLatest.layoutX - leftmostBlack) < 0.5, 'Black latest piece is leftmost');
    assert.equal(state.rows.white[0].role, 'queen');
    assert.equal(state.rows.white[state.rows.white.length - 1].role, 'pawn');
    assertLatestMarkers(state, 'newest-left compact');

    // Row alignment is independent of capture order.
    const blackLatestLeftAligned = state.rows.black.find((p) => p.latest).layoutX;
    await setToggle('alignLeft', false);
    await waitForClass(page, '.lcp-panel', 'lcp-align-right', true, 4000);
    state = await readPanelState(page);
    assert.ok(state.panelClass.includes('lcp-align-right'), 'align-right class applied');
    assert.ok(
      state.rows.black.find((p) => p.latest).layoutX > blackLatestLeftAligned + 20,
      'align left off moves the captured line to the right edge'
    );
    await setToggle('alignLeft', true);
    await waitForClass(page, '.lcp-panel', 'lcp-align-left', true, 4000);
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, { newestOnRight: false, highlightSurplus: false })
    );
    assertLatestMarkers(state, 'newest-left compact restored alignment');

    // Compact row dots are a simple on/off toggle: only left-of-row mode exists.
    await setToggle('compactDot', true);
    await waitForClass(page, '.lcp-panel', 'lcp-dot-left', true, 4000);
    const dotToggle = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const dots = [...panel.querySelectorAll('.lcp-row-dot')];
      const card = panel.querySelector('.lcp-compact-card');
      return {
        dots: dots.map((dot) => getComputedStyle(dot).display),
        hasInside: panel.classList.contains('lcp-dot-inside'),
        paddingLeft: card ? getComputedStyle(card).paddingLeft : null
      };
    });
    assert.deepEqual(dotToggle.dots, ['block', 'block'], 'compact dot toggle shows both row dots');
    assert.equal(dotToggle.hasInside, false, 'no legacy inside-row dot mode');
    assert.equal(dotToggle.paddingLeft, '17px', 'left dots indent the compact card by the same amount');
    const popupDotPreview = await popup.evaluate(() => {
      const panel = document.querySelector('[data-preview-panel="compact"]');
      return {
        left: panel.classList.contains('lcp-dot-left'),
        dots: [...panel.querySelectorAll('.lcp-row-dot')].map((dot) => getComputedStyle(dot).display)
      };
    });
    assert.equal(popupDotPreview.left, true, 'popup preview mirrors the compact dot toggle');
    assert.deepEqual(popupDotPreview.dots, ['block', 'block']);
    await setToggle('compactDot', false);
    await waitForClass(page, '.lcp-panel', 'lcp-dot-left', false, 4000);
    const dotsOff = await page.evaluate(() =>
      [...document.querySelectorAll('.lcp-panel .lcp-row-dot')].map((dot) => getComputedStyle(dot).display)
    );
    assert.deepEqual(dotsOff, ['none', 'none'], 'compact dots are hidden when the toggle is off');

    // Hover highlight colour setting drives the CSS variable and SVG filter.
    // Purple is the default; switch to blue and back to verify updates.
    await waitForClass(page, 'html', 'lcp-hover-purple', true, 4000);
    await setToggle('hoverColor', 'blue');
    await waitForClass(page, 'html', 'lcp-hover-blue', true, 4000);
    await setToggle('hoverColor', 'purple');
    await waitForClass(page, 'html', 'lcp-hover-purple', true, 4000);
    await sleep(220);
    await page.locator('.lcp-row--white .lcp-piece[data-ply="3"]').hover();
    await sleep(100);
    const purpleHover = await page.evaluate(() => {
      const hoveredGlyph = document.querySelector('.lcp-piece--hovered .lcp-piece__glyph');
      const flood = document.querySelector('#lcp-outline-hover feFlood');
      const square = document.querySelector('.lcp-hover-square');
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        color: rootStyle.getPropertyValue('--lcp-hover').trim(),
        floodColor: flood ? getComputedStyle(flood).floodColor : null,
        filter: hoveredGlyph ? getComputedStyle(hoveredGlyph).filter : '',
        squareShadow: square ? getComputedStyle(square).boxShadow : ''
      };
    });
    assert.equal(purpleHover.color.toUpperCase(), '#B56CFF', 'purple hover CSS variable is applied');
    assert.match(
      purpleHover.filter || '',
      /lcp-outline-hover/,
      'hovered piece uses the hover outline filter: ' + JSON.stringify(purpleHover)
    );
    assert.equal(purpleHover.floodColor, 'rgb(181, 108, 255)', 'hover outline SVG flood colour follows the setting');
    assert.match(purpleHover.squareShadow || '', /181, 108, 255/, 'captured-square highlight follows the setting');
    const popupHoverPreview = await popup.evaluate(() => {
      const panel = document.querySelector('[data-preview-panel="compact"]');
      const piece = panel.querySelector('.lcp-piece');
      return {
        rootClass: document.documentElement.classList.contains('lcp-hover-purple'),
        color: piece ? getComputedStyle(piece).getPropertyValue('--lcp-hover').trim() : ''
      };
    });
    assert.equal(popupHoverPreview.rootClass, true, 'popup preview mirrors the hover colour');
    await page.mouse.move(0, 0);
    await sleep(80);

    // Active compact popup preview mirrors the toggles.
    const previewLeft = await popup.evaluate(() => {
      const panel = [...document.querySelectorAll('[data-preview-panel]')].find((el) => !el.hidden);
      return {
        mode: panel.dataset.previewPanel,
        className: panel.className,
        advantage: panel.dataset.advantage
      };
    });
    assert.equal(previewLeft.mode, 'compact');
    assert.ok(previewLeft.className.includes('lcp-preview--newest-left'));
    assert.ok(!previewLeft.className.includes('lcp-has-surplus'));
    assert.equal(previewLeft.advantage, 'player');

    // Turn compact mode off from the tray's expand button -> full panel + full preview.
    await page.locator('.lcp-expand-btn').click();
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, { compact: false, newestOnRight: false, highlightSurplus: false }),
      { timeout: 6000 }
    );
    assertFullLayout(state, 'full newest-left no-highlight');
    assert.equal(state.score, 'White +8');
    assert.deepEqual(state.legend, ['Red dot = last capture']);
    assert.ok(state.panelClass.includes('lcp-newest-left'));
    assert.ok(!state.panelClass.includes('lcp-has-surplus'));
    assert.equal(state.rows.white[0].role, 'queen');
    assert.deepEqual(state.full.rowScores, [
      { text: '+8', hidden: false },
      { text: '', hidden: true }
    ]);
    assertLatestMarkers(state, 'full newest-left no-highlight', { fullMode: true });
    const previewFull = await popup.evaluate(() => {
      const panel = [...document.querySelectorAll('[data-preview-panel]')].find((el) => !el.hidden);
      const legend = panel.querySelector('.lcp-legend');
      const items = [...panel.querySelectorAll('.lcp-legend-item')].map((el) => ({
        text: el.textContent.trim(),
        hidden: el.hidden
      }));
      return {
        mode: panel.dataset.previewPanel,
        legendHidden: legend.hidden,
        items,
        scrollHeight: document.body.scrollHeight
      };
    });
    assert.equal(previewFull.mode, 'full');
    assert.equal(previewFull.legendHidden, false);
    assert.deepEqual(previewFull.items, [
      { text: 'Gold = your material lead', hidden: true },
      { text: 'Red dot = last capture', hidden: false }
    ]);
    assert.ok(previewFull.scrollHeight <= 600, `Popup with full preview fits 600px (got ${previewFull.scrollHeight})`);

    // Gold highlight back on and dim matched captures on.
    await setToggle('highlightSurplus', true);
    await setToggle('dimMatched', true);
    await waitForClass(page, '.lcp-panel', 'lcp-dim-matched', true, 4000);
    await waitForClass(page, '.lcp-panel', 'lcp-has-surplus', true, 4000);
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, { compact: false, newestOnRight: false, highlightSurplus: true })
    );
    assertFullLayout(state, 'full newest-left highlight');
    assert.deepEqual(state.legend, ['Gold = your material lead', 'Red dot = last capture']);
    assertSurplusOutline(state, 'full newest-left highlight', 'player', { imageMode: false });
    assertLatestMarkers(state, 'full newest-left highlight', { fullMode: true });
    const dimState = await page.evaluate(() => {
      const panel = document.querySelector('.lcp-panel');
      const matched = [...panel.querySelectorAll('.lcp-piece')].find(
        (el) => !el.classList.contains('lcp-piece--surplus') && !el.classList.contains('lcp-piece--last-move')
      );
      const latest = panel.querySelector('.lcp-piece--last-move');
      const surplus = panel.querySelector('.lcp-piece--surplus');
      return {
        matchedOpacity: matched ? Number(getComputedStyle(matched).opacity) : null,
        latestOpacity: latest ? Number(getComputedStyle(latest).opacity) : null,
        surplusOpacity: surplus ? Number(getComputedStyle(surplus).opacity) : null
      };
    });
    assert.ok(dimState.matchedOpacity !== null && dimState.matchedOpacity < 0.7, 'matched captures are dimmed');
    assert.equal(dimState.latestOpacity, 1, 'overall last capture is never dimmed');
    assert.equal(dimState.surplusOpacity, 1, 'surplus pieces are never dimmed');

    // Hide legend and row score badges.
    await setToggle('showLegend', false);
    await setToggle('showScores', false);
    await page.waitForFunction(
      () => [...document.querySelectorAll('.lcp-row-score')].every((el) => el.hidden),
      { timeout: 4000 }
    );
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, {
        compact: false,
        newestOnRight: false,
        highlightSurplus: true,
        showLegend: false
      })
    );
    assert.equal(state.legend.length, 0);
    assert.equal(state.full.legendHidden, true);
    assert.ok(state.full.rowScores.every((score) => score.hidden));

    // Keep native markers: extra grid row, both visible, no overlap.
    await setToggle('hideNative', false);
    const startNative = Date.now();
    while (Date.now() - startNative < 4000) {
      const rootClass = await page.evaluate(() => document.documentElement.className);
      if (rootClass.includes('lcp-show-native') && !rootClass.includes('lcp-hide-native')) break;
      await sleep(60);
    }
    state = await readPanelState(page);
    assert.ok(state.htmlClass.includes('lcp-show-native'));
    assert.ok(!state.htmlClass.includes('lcp-hide-native'));
    assert.deepEqual(state.roundApp.nativeMaterial, ['flex', 'flex']);
    assert.match(state.roundApp.gridAreas, /"board lcp-panel" "board mat-top"/);
    assert.ok(Math.abs(state.roundApp.height - state.boardRect.height) <= 2, 'round height still equals board height');
    const nativeLayout = await page.evaluate(() => {
      const rect = (selector) => {
        const el = document.querySelector(selector);
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, height: r.height };
      };
      return {
        panel: rect('.lcp-panel'),
        matTop: rect('.material-top'),
        clockTop: rect('.rclock-top'),
        matBottom: rect('.material-bottom')
      };
    });
    assert.ok(nativeLayout.panel.bottom <= nativeLayout.matTop.top + 1, 'panel sits above native material-top');
    assert.ok(nativeLayout.matTop.bottom <= nativeLayout.clockTop.top + 1, 'native material-top sits above clock');
    assert.equal(nativeLayout.matBottom.height, 40);

    // Master disable then re-enable (settings preserved).
    await setToggle('enabled', false);
    await waitForPanelGone(page);
    const disabled = await page.evaluate(() => ({
      htmlClass: document.documentElement.className,
      nativeMaterial: [...document.querySelectorAll('.material')].map((el) => getComputedStyle(el).display),
      gridAreas: getComputedStyle(document.querySelector('.round__app')).gridTemplateAreas
    }));
    const previewOff = await popup.evaluate(() => {
      const panel = [...document.querySelectorAll('[data-preview-panel]')].find((el) => !el.hidden);
      return panel.className.includes('lcp-preview--off');
    });
    assert.ok(!disabled.htmlClass.includes('lcp-active'));
    assert.deepEqual(disabled.nativeMaterial, ['flex', 'flex']);
    assert.equal(disabled.gridAreas, NATIVE_ROUND_AREAS);
    assert.equal(previewOff, true);

    await setToggle('enabled', true);
    state = await waitForPanel(
      page,
      expectedState(SCENARIO_MOVES.main, {
        compact: false,
        newestOnRight: false,
        highlightSurplus: true,
        showLegend: false
      }),
      { timeout: 6000 }
    );
    assert.ok(state.panelClass.includes('lcp-newest-left'));
    assert.ok(state.htmlClass.includes('lcp-show-native'));

    // Reset to defaults: compact, gold-by-player, newest right, all defaults.
    await popup.locator('#reset').click();
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main), { timeout: 6000 });
    assertCompactLayout(state, 'reset defaults');
    assert.equal(state.advantage, 'player');
    assert.equal(state.score, '+8');
    assert.equal(state.htmlClass.includes('lcp-hide-native'), true);
    assert.equal(state.htmlClass.includes('lcp-show-native'), false);
    assert.deepEqual(state.roundApp.nativeMaterial, ['none', 'none']);
    assert.equal(state.roundApp.gridAreas, NATIVE_ROUND_AREAS);
    assertLatestMarkers(state, 'reset defaults');
    const resetControls = await popup.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll('[data-setting]')].map((el) => [
          el.dataset.setting,
          el.type === 'checkbox' ? el.checked : el.value
        ])
      )
    );
    assert.deepEqual(resetControls, DEFAULT_CONTROLS);
    const resetPreview = await popup.evaluate(() => ({
      visible: [...document.querySelectorAll('[data-preview-panel]')]
        .filter((panel) => !panel.hidden)
        .map((panel) => panel.dataset.previewPanel),
      scrollHeight: document.body.scrollHeight
    }));
    assert.deepEqual(resetPreview.visible, ['compact']);
    assert.ok(resetPreview.scrollHeight <= 600, 'Popup returns to compact height');

    // Match-Lichess color scheme follows the page's dark/light theme.
    await page.evaluate(() => window.__fixture.theme('dark'));
    await setToggle('colorScheme', 'lichess');
    const startFitDark = Date.now();
    while (Date.now() - startFitDark < 4000) {
      const info = await page.evaluate(() => ({
        html: document.documentElement.className,
        scheme: document.querySelector('.lcp-panel')?.dataset.colorScheme
      }));
      if (info.html.includes('lcp-color-lichess') && info.html.includes('lcp-scheme-dark') && info.scheme === 'lichess') break;
      await sleep(60);
    }
    await sleep(260);
    state = await readPanelState(page);
    assert.ok(state.htmlClass.includes('lcp-color-lichess'));
    assert.ok(state.htmlClass.includes('lcp-scheme-dark'));
    assert.equal(state.styles.rowWhiteBg, 'rgb(148, 148, 148)', 'dark fit theme: black-piece row uses cogwheel grey');
    assert.equal(state.styles.rowBlackBg, 'rgb(27, 26, 24)', 'dark fit theme: white-piece row uses Lichess info-card bg');
    assert.equal(state.styles.cardShadow, 'none', 'dark fit theme: no golden/subtle glow around the panel');
    assert.equal(state.styles.cardBorderTopWidth, '0px', 'dark fit theme: no full outline around the compact area');
    assert.equal(state.styles.cardBorderRightWidth, '0px', 'dark fit theme: divider is no longer a card border');
    assert.ok(
      state.styles.cardDivider.content !== 'none' && parseFloat(state.styles.cardDivider.width) > 1,
      'dark fit theme: a vertical divider pseudo-element is drawn'
    );
    assert.equal(
      state.styles.cardDivider.background,
      'rgb(52, 49, 45)',
      'dark fit theme: divider uses the unfold button bg'
    );
    const darkDividerTop = parseFloat(state.styles.cardDivider.top);
    const darkDividerBottom = parseFloat(state.styles.cardDivider.bottom);
    assert.ok(
      darkDividerTop > 0 && Math.abs(darkDividerTop - darkDividerBottom) <= 0.6,
      `dark fit theme: divider is inset vertically by equal rounded-corner amounts (${darkDividerTop} vs ${darkDividerBottom})`
    );
    assert.equal(state.styles.leadingBorder, 'rgba(0, 0, 0, 0)', 'dark fit theme: no golden row outline');
    assert.equal(state.styles.cardBgImage, 'none', 'dark fit theme: no panel slab around the compact rows');
    assert.ok(state.compact, 'dark fit theme: compact metrics available');
    const darkDividerWidth = parseFloat(state.styles.cardDivider.width);
    const darkGapLeft =
      state.compact.cardRect.right - state.compact.scoreRowRect.right - darkDividerWidth;
    const darkGapRight = state.compact.expandRect.left - state.compact.cardRect.right;
    assert.ok(
      darkGapLeft > 1 && Math.abs(darkGapLeft - darkGapRight) <= 0.6,
      `dark fit theme: divider is equally spaced between rows and unfold button (${darkGapLeft} vs ${darkGapRight})`
    );
    assert.ok(state.panelRect.width < state.columnRect.width - 40, 'fit theme keeps auto-width aligned left');
    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-lichess-dark.png'));

    await page.evaluate(() => window.__fixture.theme('light'));
    const startFitLight = Date.now();
    while (Date.now() - startFitLight < 4000) {
      const info = await page.evaluate(() => ({
        html: document.documentElement.className,
        scheme: document.querySelector('.lcp-panel')?.dataset.colorScheme
      }));
      if (info.html.includes('lcp-scheme-light') && info.scheme === 'lichess') break;
      await sleep(60);
    }
    await sleep(260);
    state = await readPanelState(page);
    assert.ok(state.htmlClass.includes('lcp-scheme-light'));
    assert.equal(state.styles.rowWhiteBg, 'rgb(236, 235, 235)', 'light fit theme: black-piece row uses Lichess zebra grey');
    assert.equal(state.styles.rowBlackBg, 'rgb(214, 214, 214)', 'light fit theme: white-piece row uses Lichess shade grey');
    assert.equal(state.styles.cardShadow, 'none', 'light fit theme: no glow around the panel');
    assert.equal(state.styles.cardBorderTopWidth, '0px', 'light fit theme: no full outline around the compact area');
    assert.equal(state.styles.cardBorderRightWidth, '0px', 'light fit theme: divider is no longer a card border');
    assert.ok(
      state.styles.cardDivider.content !== 'none' && parseFloat(state.styles.cardDivider.width) > 1,
      'light fit theme: a vertical divider pseudo-element is drawn'
    );
    assert.equal(
      state.styles.cardDivider.background,
      'rgb(227, 227, 227)',
      'light fit theme: divider uses the unfold button bg'
    );
    const lightDividerTop = parseFloat(state.styles.cardDivider.top);
    const lightDividerBottom = parseFloat(state.styles.cardDivider.bottom);
    assert.ok(
      lightDividerTop > 0 && Math.abs(lightDividerTop - lightDividerBottom) <= 0.6,
      `light fit theme: divider is inset vertically by equal rounded-corner amounts (${lightDividerTop} vs ${lightDividerBottom})`
    );
    assert.equal(state.styles.leadingBorder, 'rgba(0, 0, 0, 0)', 'light fit theme: no golden row outline');
    await capturePanel(page, path.join(ARTIFACTS, 'fixture-panel-lichess-light.png'));

    // Turning auto-width off restores the full column width.
    const narrowWidth = state.panelRect.width;
    await setToggle('autoWidth', false);
    const startFullWidth = Date.now();
    while (Date.now() - startFullWidth < 4000) {
      const info = await page.evaluate(() => ({
        html: document.documentElement.className,
        autoWidth: document.querySelector('.lcp-panel')?.dataset.autoWidth
      }));
      if (!info.html.includes('lcp-auto-width') && info.autoWidth === 'false') break;
      await sleep(60);
    }
    state = await readPanelState(page);
    assert.ok(state.panelRect.width >= state.columnRect.width - 6, 'auto-width off stretches to full column width');
    assert.ok(state.panelRect.width > narrowWidth + 40, 'auto-width off is noticeably wider than fit-content');
    assert.ok(Math.abs(state.panelRect.x - state.columnRect.x) <= 2, 'full-width panel still starts at the column left');

    // Restore defaults and dark fixture for the remaining tests.
    await popup.locator('#reset').click();
    const startResetFit = Date.now();
    while (Date.now() - startResetFit < 4000) {
      const info = await page.evaluate(() => ({
        html: document.documentElement.className,
        autoWidth: document.querySelector('.lcp-panel')?.dataset.autoWidth,
        scheme: document.querySelector('.lcp-panel')?.dataset.colorScheme
      }));
      if (info.html.includes('lcp-auto-width') && info.html.includes('lcp-color-lichess') && info.autoWidth === 'true' && info.scheme === 'lichess') break;
      await sleep(60);
    }
    await page.evaluate(() => window.__fixture.theme('dark'));
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main));
    assert.ok(state.htmlClass.includes('lcp-color-lichess'));

    // Curated classic-scheme screenshots (the default Lichess scheme is
    // captured above and in the dedicated dark/light panel shots).
    await setToggle('colorScheme', 'classic');
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return (
          panel &&
          panel.dataset.colorScheme === 'classic' &&
          document.documentElement.classList.contains('lcp-color-classic')
        );
      },
      null,
      { timeout: 4000 }
    );
    await sleep(160);
    await capturePanel(page, path.join(ARTIFACTS, 'classic-compact.png'));
    await page.evaluate(() => window.__fixture.flip('black'));
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { playerColor: 'black' }));
    await capturePanel(page, path.join(ARTIFACTS, 'classic-enemy.png'));
    await page.evaluate(() => window.__fixture.flip('white'));
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main));
    await page.locator('.lcp-expand-btn').click();
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main, { compact: false }), {
      timeout: 6000
    });
    await capturePanel(page, path.join(ARTIFACTS, 'classic-full.png'), 1);
    await page.locator('.lcp-collapse-btn').click();
    await waitForPanel(page, expectedState(SCENARIO_MOVES.main), { timeout: 6000 });
    await page.evaluate(() => window.__fixture.load('special'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    await page.evaluate(() => window.__fixture.all());
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.special));
    await capturePanel(page, path.join(ARTIFACTS, 'classic-promotion.png'));

    await popup.locator('#reset').click();
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return (
          panel &&
          panel.dataset.colorScheme === 'lichess' &&
          panel.classList.contains('lcp-panel--compact') &&
          document.documentElement.classList.contains('lcp-color-lichess')
        );
      },
      null,
      { timeout: 4000 }
    );
    await page.evaluate(() => window.__fixture.theme('dark'));
    await page.evaluate(() => window.__fixture.load('main'));
    await waitForPanel(page, expectedState([]), { timeout: 2500 });
    await page.evaluate(() => window.__fixture.all());
    state = await waitForPanel(page, expectedState(SCENARIO_MOVES.main));

    console.log('   fixture + popup sync OK');

    /* -------------------------------------------------------------- */
    /* 4. Real lichess.org: TV, game replay, puzzle, analysis         */
    /* -------------------------------------------------------------- */
    console.log('4. Real lichess.org pages');
    const site = await context.newPage();
    site.on('pageerror', (error) => pageErrors.push('site pageerror: ' + error.message));

    // 4a. Live TV (compact by default)
    console.log('   - live TV');
    await gotoLichess(site, 'https://lichess.org/tv', '.lcp-panel');
    await site.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return panel && panel.classList.contains('lcp-has-latest');
      },
      { timeout: 30000 }
    );
    await sleep(300);
    let tv = await readPanelState(site);
    const tvOrientation = await getOrientation(site);
    assert.equal(tv.playerColor, tvOrientation, 'TV player side follows the board orientation');
    const tvAdvantage = Logic.advantageFor({ diff: Number(tv.diff) }, tvOrientation);
    assert.equal(tv.advantage, tvAdvantage.relation);
    assert.equal(tv.badge, tvAdvantage.badge);
    assert.equal(tv.score, tvAdvantage.badge);
    assert.equal(tv.styles.accent, ACCENTS[tvAdvantage.relation]);
    assertCompactLayout(tv, 'TV');
    assert.ok(tv.htmlClass.includes('lcp-active'));
    assert.equal(tv.hostTag.startsWith('DIV.round__app'), true);
    assert.equal(tv.roundApp.gridAreas, NATIVE_ROUND_AREAS, 'TV keeps the native round grid template');
    assert.deepEqual(tv.roundApp.nativeMaterial, ['none', 'none'], 'native material hidden on TV');
    assert.ok(Math.abs(tv.roundApp.height - tv.boardRect.height) <= 2, 'TV round height equals board height');
    assert.ok(tv.panelRect.width > 80 && tv.panelRect.width <= 342, 'TV panel fits the desktop side column');
    assert.ok(tv.panelRect.x >= tv.boardRect.right, 'TV panel is to the right of the board');
    assertNoHorizontalOverflow(tv, 'TV');
    assertViewportNoHorizontalOverflow(tv, 'TV');
    assertRowInvariants(tv, 'white', 'TV');
    assertRowInvariants(tv, 'black', 'TV');
    assertLatestMarkers(tv, 'TV');
    const tvImageMode = await site.evaluate(() => {
      const piece = document.querySelector('.lcp-panel .lcp-piece');
      const glyph = piece.querySelector('.lcp-piece__glyph');
      return {
        htmlClass: document.documentElement.className,
        glyphBackground: getComputedStyle(glyph).backgroundImage,
        glyphColor: getComputedStyle(glyph).color
      };
    });
    assert.ok(!tvImageMode.htmlClass.includes('lcp-classic-pieces'), 'TV uses the Lichess piece set');
    assert.match(tvImageMode.glyphBackground, /url\(/, 'tray icons are backed by Lichess piece SVGs');
    assert.equal(tvImageMode.glyphColor, 'rgba(0, 0, 0, 0)', 'Unicode fallback text is hidden in piece-set mode');
    assertSurplusOutline(tv, 'TV', tvAdvantage.relation, { imageMode: true });
    const tvHoverPiece = site.locator('.lcp-panel .lcp-piece[data-ply]').first();
    await tvHoverPiece.hover();
    await sleep(120);
    const tvHover = await site.evaluate(() => {
      const square = document.querySelector('.lcp-hover-square');
      const move = document.querySelector('.lcp-hover-move');
      const tip = document.querySelector('.lcp-capture-tip');
      return {
        squareVisible: !!square && !square.hidden,
        moveText: move ? move.textContent.trim() : null,
        capturer: !!document.querySelector(
          'cg-board piece.lcp-hover-capturer-board, .lcp-panel .lcp-hover-capturer-tray'
        ),
        tipVisible: !!tip && !tip.hidden,
        tipText: tip ? tip.textContent.trim() : null,
        tipHasIcon: !!(tip && tip.querySelector('.lcp-capture-tip__piece .lcp-piece__glyph'))
      };
    });
    assert.equal(tvHover.squareVisible, true, 'TV hover highlights the captured square');
    assert.ok(tvHover.moveText, 'TV hover highlights the capturing move');
    assert.equal(tvHover.capturer, true, 'TV hover highlights the capturing piece');
    assert.equal(tvHover.tipVisible, false, 'TV hover alone does not show the annotation');
    await site.mouse.move(0, 0);
    await sleep(80);
    await forcePageTheme(site, 'dark');
    await site.screenshot({ path: path.join(ARTIFACTS, 'tv.png') });
    await capturePanel(site, path.join(ARTIFACTS, 'tv-panel.png'));

    // 4b. Finished game replay with 116 plies.
    console.log('   - game replay');
    await gotoLichess(site, `https://lichess.org/game/${GAME_ID}/black`, '.lcp-panel');
    const gamePlayer = await getOrientation(site);
    assert.equal(gamePlayer, 'black', 'the /black replay starts with Black at the bottom');
    await waitForPanel(site, expectedState([], { playerColor: gamePlayer }));
    const gameSans = await site.evaluate(() =>
      [...document.querySelectorAll('.analyse__tools .tview2 move san')].map((el) => el.textContent.trim())
    );
    assert.ok(gameSans.length > 100, `game PGN has plenty of moves (${gameSans.length})`);

    await site.locator('.analyse__controls button[data-act="last"]').click();
    const gameFinal = await waitForPanel(site, expectedState(gameSans, { playerColor: gamePlayer }), { timeout: 8000 });
    // Black wins by 2 and Black is "us" at the bottom -> gold outlines/badge.
    assert.equal(gameFinal.advantage, 'player');
    assert.equal(gameFinal.score, '+2');
    assert.equal(gameFinal.styles.accent, ACCENTS.player);
    assertCompactLayout(gameFinal, 'game final');
    assert.equal(gameFinal.hostTag, 'DIV.analyse__tools');
    assertNoHorizontalOverflow(gameFinal, 'game final');
    assert.ok(gameFinal.panelRect.bottom <= gameFinal.movesRect.y + 1, 'compact panel sits above the move list');
    assert.ok(gameFinal.movesRect.height > 350, 'compact mode leaves the move list plenty of height');
    assert.equal(gameFinal.rows.white.length > 5, true);
    assert.equal(gameFinal.rows.black.length > 5, true);
    assert.equal(gameFinal.roundApp, null, 'analysis pages do not use the round grid');
    assertLatestMarkers(gameFinal, 'game final');
    assertSurplusOutline(gameFinal, 'game final (player leads, SVG mode)', 'player', { imageMode: true });
    await forcePageTheme(site, 'dark');
    await site.screenshot({ path: path.join(ARTIFACTS, 'game.png') });
    await captureGameFocus(site, path.join(ARTIFACTS, 'game-focus.png'));
    await capturePanel(site, path.join(ARTIFACTS, 'game-panel.png'));

    // Schematic line-art icons on the real game's wide captured rows.
    await setToggle('schematicPieces', true);
    const startSchematicShot = Date.now();
    while (Date.now() - startSchematicShot < 4000) {
      const ready = await site.evaluate(
        () =>
          document.documentElement.classList.contains('lcp-schematic-pieces') &&
          !!document.querySelector('.lcp-panel .lcp-piece__schematic')
      );
      if (ready) break;
      await sleep(60);
    }
    await sleep(180);
    await capturePanel(site, path.join(ARTIFACTS, 'game-schematic-panel.png'));
    await captureGameFocus(site, path.join(ARTIFACTS, 'game-schematic.png'));
    await setToggle('schematicPieces', false);
    await site.waitForFunction(
      () => !document.documentElement.classList.contains('lcp-schematic-pieces'),
      { timeout: 4000 }
    );

    // Classic color scheme on the same real game.
    await setToggle('colorScheme', 'classic');
    const startClassicShot = Date.now();
    while (Date.now() - startClassicShot < 4000) {
      const scheme = await site.evaluate(() => document.querySelector('.lcp-panel')?.dataset.colorScheme);
      if (scheme === 'classic') break;
      await sleep(60);
    }
    await sleep(180);
    await capturePanel(site, path.join(ARTIFACTS, 'game-classic-panel.png'));
    await captureGameFocus(site, path.join(ARTIFACTS, 'game-classic.png'));
    await setToggle('colorScheme', 'lichess');
    await site.waitForFunction(
      () =>
        document.querySelector('.lcp-panel')?.dataset.colorScheme === 'lichess' &&
        !document.documentElement.classList.contains('lcp-color-classic'),
      { timeout: 4000 }
    );

    // Captured pieces under the left player names with a colored score badge.
    await setToggle('capturePosition', 'rightLeft');
    await setToggle('nickScoreStyle', 'colored');
    const startNamesShot = Date.now();
    let namesTrayFound = false;
    while (Date.now() - startNamesShot < 4000) {
      namesTrayFound = await site.evaluate(
        () => !!document.querySelector('.game__meta .lcp-nick-tray, .analyse__players .lcp-nick-tray')
      );
      if (namesTrayFound) break;
      await sleep(60);
    }
    if (namesTrayFound) {
      const namesClip = await site.evaluate(() => {
        const el = document.querySelector('.game__meta, .analyse__players');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          x: Math.max(0, r.left - 8),
          y: Math.max(0, r.top - 8),
          width: Math.min(window.innerWidth, r.right + 8) - Math.max(0, r.left - 8),
          height: Math.min(window.innerHeight, r.bottom + 8) - Math.max(0, r.top - 8)
        };
      });
      if (namesClip && namesClip.width > 20 && namesClip.height > 20) {
        await sleep(120);
        await site.screenshot({ path: path.join(ARTIFACTS, 'game-names.png'), clip: namesClip });
      }
    }
    await setToggle('capturePosition', 'right');
    await setToggle('nickScoreStyle', 'minimal');
    await site.waitForFunction(
      () =>
        !document.querySelector('.lcp-nick-tray') &&
        !document.querySelector('.lcp-panel')?.classList.contains('lcp-panel--trigger-only'),
      null,
      { timeout: 4000 }
    );
    await sleep(160);
    const gameAfterShots = await waitForPanel(
      site,
      expectedState(gameSans, { playerColor: gamePlayer }),
      { timeout: 8000 }
    );
    assert.equal(gameAfterShots.advantage, 'player', 'game returns to default settings after screenshots');

    const gameHoverPiece = site.locator('.lcp-panel .lcp-piece[data-ply]').last();
    const gameHoverPly = await gameHoverPiece.getAttribute('data-ply');
    await gameHoverPiece.hover();
    await sleep(120);
    const gameHover = await site.evaluate(() => {
      const square = document.querySelector('.lcp-hover-square');
      const moveEl = document.querySelector('.lcp-hover-move');
      const sanEl = moveEl && moveEl.querySelector('san');
      const tip = document.querySelector('.lcp-capture-tip');
      const scope = document.querySelector('.analyse__moves');
      const scopeRect = scope ? scope.getBoundingClientRect() : null;
      const moveRect = moveEl ? moveEl.getBoundingClientRect() : null;
      return {
        squareExists: !!square,
        squareHidden: square ? square.hidden : null,
        squareVisible: !!square && !square.hidden,
        hoveredPieces: document.querySelectorAll('.lcp-piece--hovered').length,
        moveText: (sanEl ? sanEl.textContent : moveEl ? moveEl.textContent : '').trim(),
        moveVisibleInMoves:
          !!scopeRect && !!moveRect && moveRect.top >= scopeRect.top - 2 && moveRect.bottom <= scopeRect.bottom + 2,
        tipVisible: !!tip && !tip.hidden,
        tipText: tip ? tip.textContent.trim() : null,
        capturer: !!document.querySelector(
          'cg-board piece.lcp-hover-capturer-board, .lcp-panel .lcp-hover-capturer-tray'
        )
      };
    });
    assert.equal(
      gameHover.squareVisible,
      true,
      'game replay hover highlights the captured square: ' + JSON.stringify(gameHover)
    );
    assert.equal(
      gameHover.moveText,
      gameSans[Number(gameHoverPly) - 1],
      'game replay hover highlights the exact capturing move'
    );
    assert.equal(gameHover.capturer, true, 'game replay hover highlights the capturing piece');
    assert.equal(gameHover.moveVisibleInMoves, true, 'game replay scrolls the highlighted move into view');
    assert.equal(gameHover.tipVisible, false, 'game replay hover alone does not show the annotation');
    await site.mouse.move(0, 0);
    await sleep(80);

    // Expand from the game tray -> full panel; moves list still has room.
    await site.locator('.lcp-expand-btn').click();
    const gameFull = await waitForPanel(
      site,
      expectedState(gameSans, { playerColor: gamePlayer, compact: false }),
      { timeout: 8000 }
    );
    assertFullLayout(gameFull, 'game expanded');
    assert.deepEqual(gameFull.legend, ['Gold = your material lead', 'Red dot = last capture']);
    assertNoHorizontalOverflow(gameFull, 'game expanded');
    assert.ok(gameFull.panelRect.bottom <= gameFull.movesRect.y + 1, 'full panel still sits above the move list');
    assert.ok(gameFull.movesRect.height > 300, 'full mode keeps a usable move list height');
    assertSurplusOutline(gameFull, 'game expanded', 'player', { imageMode: true });
    assertLatestMarkers(gameFull, 'game expanded', { fullMode: true });
    await site.screenshot({ path: path.join(ARTIFACTS, 'game-full.png') });
    await capturePanel(site, path.join(ARTIFACTS, 'game-panel-full.png'), 1);
    const startGamePopup = Date.now();
    let gamePopupMode = null;
    while (Date.now() - startGamePopup < 4000) {
      gamePopupMode = await popup.evaluate(() => {
        const panel = [...document.querySelectorAll('[data-preview-panel]')].find((el) => !el.hidden);
        return panel ? panel.dataset.previewPanel : null;
      });
      if (gamePopupMode === 'full') break;
      await sleep(60);
    }
    assert.equal(gamePopupMode, 'full', 'popup syncs with the in-page expand button');

    // Step back three plies; the last capture (ply 116) must disappear and
    // the latest markers must move to the previous captures.
    for (let i = 0; i < 3; i += 1) {
      await site.locator('.analyse__controls button[data-act="prev"]').click();
      await sleep(120);
    }
    const stepped = await waitForPanel(
      site,
      expectedState(gameSans.slice(0, gameSans.length - 3), { playerColor: gamePlayer, compact: false }),
      { timeout: 8000 }
    );
    assert.equal(stepped.rows.black.some((p) => p.ply === String(gameSans.length)), false);
    assert.equal(stepped.rows.black[stepped.rows.black.length - 1].lastMove, true);
    assert.equal(stepped.rows.black[stepped.rows.black.length - 1].ply, '96');
    assert.equal(stepped.rows.white[stepped.rows.white.length - 1].latest, true);
    assertNoHorizontalOverflow(stepped, 'game stepped back');

    // Collapse again before moving to the puzzle so real-site tests use the
    // default compact mode.
    await site.locator('.lcp-collapse-btn').click();
    const gameCompactAgain = await waitForPanel(
      site,
      expectedState(gameSans.slice(0, gameSans.length - 3), { playerColor: gamePlayer, compact: true }),
      { timeout: 8000 }
    );
    assertCompactLayout(gameCompactAgain, 'game collapsed again');

    // 4c. Puzzle
    console.log('   - puzzle');
    await gotoLichess(site, 'https://lichess.org/training', '.lcp-panel');
    await sleep(500);
    const puzzleOrientation = await getOrientation(site);
    const puzzleMoves = await site.evaluate(() =>
      [...document.querySelectorAll('.puzzle__moves .tview2 move')].map((el) => ({
        p: el.getAttribute('p'),
        san: (el.querySelector('san')?.textContent || el.textContent || '').trim(),
        active: el.classList.contains('active') || el.classList.contains('current'),
        hist: el.classList.contains('hist')
      }))
    );
    assert.ok(puzzleMoves.length > 2, 'puzzle move list is populated');
    const activePuzzleMove = puzzleMoves.find((entry) => entry.active && entry.p);
    const puzzleActivePath = activePuzzleMove
      ? activePuzzleMove.p
      : [...puzzleMoves].reverse().find((entry) => entry.p).p;
    const puzzleSans = Logic.selectActiveLine(puzzleMoves, puzzleActivePath);
    const puzzleExpected = expectedState(puzzleSans, { playerColor: puzzleOrientation, compact: true });
    const puzzleState = await waitForPanel(site, puzzleExpected, { timeout: 8000 });
    assertCompactLayout(puzzleState, 'puzzle');
    assert.equal(puzzleState.hostTag, 'DIV.puzzle__tools');
    assertNoHorizontalOverflow(puzzleState, 'puzzle');
    assert.ok(puzzleState.panelRect.bottom <= puzzleState.movesRect.y + 1, 'puzzle panel sits above moves/history');
    assert.ok(puzzleState.movesRect.height > 120, 'puzzle move list keeps usable height');
    const feedback = await site.evaluate(() => {
      const el = document.querySelector('.puzzle__feedback');
      const r = el.getBoundingClientRect();
      const tools = document.querySelector('.puzzle__tools').getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, toolsBottom: tools.bottom, height: r.height };
    });
    assert.ok(feedback.height > 100, 'puzzle feedback remains visible');
    assert.ok(feedback.bottom <= feedback.toolsBottom + 2, 'puzzle feedback stays inside tools column');
    assertLatestMarkers(puzzleState, 'puzzle');
    await forcePageTheme(site, 'dark');
    await site.screenshot({ path: path.join(ARTIFACTS, 'puzzle.png') });
    await capturePanel(site, path.join(ARTIFACTS, 'puzzle-panel.png'));

    // 4d. Empty analysis board
    console.log('   - analysis board');
    await gotoLichess(site, 'https://lichess.org/analysis', '.lcp-panel');
    const analysisOrientation = await getOrientation(site);
    const analysisState = await waitForPanel(
      site,
      expectedState([], { playerColor: analysisOrientation, compact: true })
    );
    assertCompactLayout(analysisState, 'analysis');
    assert.equal(analysisState.hostTag, 'DIV.analyse__tools');
    assertNoHorizontalOverflow(analysisState, 'analysis');
    assert.ok(analysisState.panelRect.bottom <= analysisState.movesRect.y + 1, 'analysis panel sits above moves area');
    assert.ok(analysisState.movesRect.height > 350, 'analysis moves area keeps usable height');

    // Narrow/mobile portrait layout (high-DPI capture).
    console.log('   - mobile layout');
    const mobilePage = await context.newPage();
    await mobilePage.setViewportSize({ width: 390, height: 844 });
    await gotoLichess(mobilePage, 'https://lichess.org/tv', '.lcp-panel');
    await mobilePage.waitForFunction(
      () => {
        const panel = document.querySelector('.lcp-panel');
        return panel && panel.classList.contains('lcp-has-captures');
      },
      null,
      { timeout: 20000 }
    );
    await sleep(250);
    await forcePageTheme(mobilePage, 'dark');
    await mobilePage.screenshot({ path: path.join(ARTIFACTS, 'mobile.png') });
    await mobilePage.close();

    assert.deepEqual(pageErrors, [], 'no uncaught page errors caused by the extension');
    console.log('All end-to-end checks passed.');
  } finally {
    await context.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (_error) {
      /* the browser may still be releasing files on Windows */
    }
  }
}

main().catch((error) => {
  console.error('\nE2E FAILED:\n' + (error && error.stack ? error.stack : error));
  process.exitCode = 1;
});
