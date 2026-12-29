/*
 * Captured Pieces for Lichess — content script.
 *
 * Injects a two-row captured-pieces tray into the right-hand column of:
 *   - live / TV games (round grid)
 *   - analysis, game replay, studies and puzzles (tools column)
 *
 * The script has no network access and uses no background service worker.
 */
(function () {
  'use strict';

  const Logic = globalThis.LCPLogic;
  const Settings = globalThis.LCPSettings;
  if (!Logic || !Settings) return;

  const root = document.documentElement;
  const GLYPHS = Object.freeze({ pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛' });
  const ICON_CHEVRON_DOWN =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.2 5.7 8 10.5l4.8-4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CHEVRON_UP =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.2 10.3 8 5.5l4.8 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_GEAR =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';
  const INLINE_SETTINGS = Object.freeze([
    { key: 'autoWidth', label: 'Auto width' },
    { key: 'newestOnRight', label: 'Newest on right' },
    { key: 'alignLeft', label: 'Align left' },
    { key: 'highlightSurplus', label: 'Highlight lead' },
    { key: 'dimMatched', label: 'Dim matched' },
    { key: 'hideNative', label: 'Hide native' },
    { key: 'showScores', label: 'Row scores' },
    { key: 'showLegend', label: 'Show legend' },
    { key: 'useLichessPieces', label: 'Lichess pieces' },
    { key: 'compactMode', label: 'Compact tray' }
  ]);
  const OUTLINE_FILTERS = `
    <svg xmlns="http://www.w3.org/2000/svg" class="lcp-outline-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        ${outlineFilter('player', '#ffc247')}
        ${outlineFilter('enemy', '#ff6b3d')}
        ${outlineFilter('even', '#b7cde4')}
      </defs>
    </svg>`;

  function outlineFilter(name, color) {
    return `<filter id="lcp-outline-${name}" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.85" result="blur"/>
      <feComponentTransfer in="blur" result="mask"><feFuncA type="linear" slope="18" intercept="-3.6"/></feComponentTransfer>
      <feFlood flood-color="${color}" result="color"/>
      <feComposite in="color" in2="mask" operator="in" result="outline"/>
      <feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
  }

  function ensureOutlineFilters() {
    if (document.getElementById('lcp-outline-player')) return;
    const holder = document.createElement('div');
    holder.innerHTML = OUTLINE_FILTERS;
    const svg = holder.firstElementChild;
    if (svg) (document.body || document.documentElement).appendChild(svg);
  }

  const SAN_TOKEN =
    /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h][1-8](?:=[QRBN])?[+#]?)$/;

  let settings = Settings.cloneDefaults();
  let running = false;
  let binding = null;
  let frame = 0;
  let docObserver = null;
  let rootObserver = null;
  let periodic = null;
  let pieceVarsAvailable = false;
  let started = false;
  let captureTipEl = null;

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function makeElement(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function asSan(raw) {
    const cleaned = Logic.cleanSan(raw);
    if (!cleaned) return null;
    if (SAN_TOKEN.test(cleaned)) return cleaned;
    const match = cleaned.match(
      /O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?/
    );
    return match ? match[0] : null;
  }

  function findVariant(scope) {
    let holder = null;
    try {
      holder = scope.closest('[class*="variant-"]');
    } catch (_error) {
      holder = null;
    }
    if (!holder) {
      holder = [...scope.classList].some((name) => name.startsWith('variant-'))
        ? scope
        : scope.querySelector('[class*="variant-"]');
    }
    if (!holder) return 'standard';
    const variantClass = [...holder.classList].find((name) => name.startsWith('variant-'));
    return variantClass ? variantClass.slice('variant-'.length) : 'standard';
  }

  function isStandardScope(scope) {
    return findVariant(scope) === 'standard';
  }

  /**
   * Lichess marks its current UI theme with `light` / `dark` on <html> (the
   * default is dark), and stores the preference in <body data-theme>. Fall
   * back to computed colors when that markup is unavailable (fixtures, tests,
   * future redesigns).
   */
  function detectLichessTheme() {
    const html = document.documentElement;
    const body = document.body;
    if (html.classList.contains('light')) return 'light';
    if (html.classList.contains('dark')) return 'dark';

    const attr =
      (body && body.getAttribute('data-theme')) ||
      html.getAttribute('data-theme') ||
      html.getAttribute('data-color-scheme') ||
      '';
    if (attr === 'light') return 'light';
    if (attr === 'dark') return 'dark';
    if (attr === 'system') {
      try {
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
          return 'light';
        }
      } catch (_error) {
        /* ignore */
      }
      return 'dark';
    }

    try {
      const scheme = String(getComputedStyle(body || html).colorScheme || '').toLowerCase();
      const hasLight = scheme.includes('light');
      const hasDark = scheme.includes('dark');
      if (hasLight && !hasDark) return 'light';
      if (hasDark && !hasLight) return 'dark';
    } catch (_error) {
      /* ignore */
    }

    try {
      const bg = getComputedStyle(body || html).backgroundColor || '';
      const match = bg.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
      if (match) {
        const luminance =
          (0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3])) / 255;
        return luminance > 0.55 ? 'light' : 'dark';
      }
    } catch (_error) {
      /* ignore */
    }
    return 'dark';
  }

  /* ------------------------------------------------------------------ */
  /* Page structure detection                                            */
  /* ------------------------------------------------------------------ */

  function findRoundMovesScope(app) {
    const known = app.querySelector('r7lv, .r7lv');
    if (known) return known;

    const dv2x = app.querySelector('dv2x');
    if (dv2x && dv2x.parentElement && app.contains(dv2x.parentElement)) return dv2x.parentElement;

    // Fallback for deployments that rename Lichess's hashed move-list tags.
    const excludedSelector =
      '.main-board, .round__app__board, .round__app__table, .material, .ruser, .rclock, .rcontrols, .follow-up, .game__meta, .cg-wrap';
    for (const child of app.children) {
      if (child.matches(excludedSelector) || child.querySelector('cg-board')) continue;
      const directSan = [...child.children].filter((node) => asSan(node.textContent)).length;
      if (directSan >= 1) return child;
    }
    return null;
  }

  function detectTarget() {
    // 1) Live, correspondence and TV games use the round grid.
    for (const app of document.querySelectorAll('.round__app')) {
      if (!isStandardScope(app)) continue;
      const board =
        app.querySelector('.round__app__board cg-board') ||
        app.querySelector('.main-board cg-board');
      if (!board) continue;
      return {
        kind: 'round',
        host: app,
        main: app.closest('main') || app,
        board: board,
        movesScope: findRoundMovesScope(app)
      };
    }

    // 2) Analysis board and finished-game replay / study.
    for (const main of document.querySelectorAll('main.analyse, main.analyse-app')) {
      if (!isStandardScope(main)) continue;
      const tools = main.querySelector('.analyse__tools');
      const board =
        main.querySelector('.analyse__board cg-board') || main.querySelector('.main-board cg-board');
      if (!tools || !board) continue;
      const movesScope =
        tools.querySelector('.analyse__moves') || main.querySelector('.analyse__moves');
      return {
        kind: 'tools',
        host: tools,
        main: main,
        board: board,
        movesScope: movesScope
      };
    }

    // 3) Puzzles.
    for (const main of document.querySelectorAll('main.puzzle')) {
      const tools = main.querySelector('.puzzle__tools');
      const board = main.querySelector('.puzzle__board cg-board');
      if (!tools || !board) continue;
      const movesScope = tools.querySelector('.puzzle__moves');
      return {
        kind: 'tools',
        host: tools,
        main: main,
        board: board,
        movesScope: movesScope
      };
    }

    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Reading the board, moves and initial position                       */
  /* ------------------------------------------------------------------ */

  function readBoardCounts(board) {
    const pieces = board.querySelectorAll('piece');
    const result = { white: Logic.emptyRoleCounts(), black: Logic.emptyRoleCounts() };

    for (const piece of pieces) {
      const tokens = String(piece.className || '').split(/\s+/);
      if (tokens.includes('ghost')) continue;
      const color = tokens.includes('white') ? 'white' : tokens.includes('black') ? 'black' : null;
      if (!color) continue;
      const role = Logic.ROLES.find((candidate) => tokens.includes(candidate));
      if (role) result[color][role] += 1;
    }
    return result;
  }

  function collectRoundMoveElements(movesScope) {
    if (!movesScope) return [];
    const container = movesScope.querySelector('dv2x') || movesScope;
    const elements = [];

    // Current Lichess markup: <dv2x><ukxz>1</ukxz><aux8>d4</aux8>...</dv2x>.
    for (const child of container.children) {
      if (asSan(child.textContent)) {
        elements.push(child);
        continue;
      }
      if (child.children.length) {
        for (const leaf of child.children) {
          if (asSan(leaf.textContent)) elements.push(leaf);
        }
      }
    }
    return elements;
  }

  function collectRoundMoves(movesScope) {
    if (!movesScope) return [];
    const elements = collectRoundMoveElements(movesScope);
    if (elements.length) return elements.map((el) => asSan(el.textContent));

    // Generic fallback: parse visible SAN tokens from the move list.
    const text = (movesScope.innerText || movesScope.textContent || '').replace(/\{[^}]*\}/g, ' ');
    const sans = [];
    for (const raw of text.split(/\s+/)) {
      if (!raw) continue;
      const san = asSan(raw.replace(/^\d+\.(?:\.\.)?/, ''));
      if (san) sans.push(san);
    }
    return sans;
  }

  function extractMoveSan(moveEl) {
    const sanEl = moveEl.querySelector('san');
    const san = asSan(sanEl ? sanEl.textContent : moveEl.textContent);
    return san || Logic.cleanSan(sanEl ? sanEl.textContent : moveEl.textContent);
  }

  function collectTreeLine(movesScope) {
    if (!movesScope) return [];
    const tree = movesScope.querySelector('.tview2') || movesScope;
    const moveEls = [...tree.querySelectorAll('move')];

    if (!moveEls.length) {
      return [...tree.querySelectorAll('san')]
        .map((sanEl) => ({ san: asSan(sanEl.textContent), el: sanEl }))
        .filter((entry) => !!entry.san);
    }

    const entries = moveEls.map((el) => ({
      p: el.getAttribute('p'),
      san: extractMoveSan(el),
      active: el.classList.contains('active') || el.classList.contains('current'),
      hist: el.classList.contains('hist'),
      el: el
    }));

    const hasPaths = entries.some((entry) => !!entry.p);

    if (!hasPaths) {
      const activeIndex = entries.findIndex((entry) => entry.active);
      if (activeIndex >= 0) return entries.slice(0, activeIndex + 1);
      if (entries.some((entry) => entry.hist)) return entries;
      return [];
    }

    let activePath = null;
    const activeEntry = entries.find((entry) => entry.active && entry.p);
    if (activeEntry) {
      activePath = activeEntry.p;
    } else if (entries.some((entry) => entry.hist)) {
      // Puzzles: the board is at the end of the historical line.
      activePath = [...entries].reverse().find((entry) => entry.p).p;
    }

    if (!activePath) return [];

    const line = entries.filter(
      (entry) => entry && entry.p && activePath.startsWith(entry.p)
    );
    if (line.length) return line;

    // Safety net if a future path encoding is not prefix based.
    const activeIndex = entries.findIndex((entry) => entry.active);
    return activeIndex >= 0 ? entries.slice(0, activeIndex + 1) : [];
  }

  function collectTreeMoves(movesScope) {
    return collectTreeLine(movesScope).map((entry) => entry.san);
  }

  function collectTreeMoveElements(movesScope) {
    return collectTreeLine(movesScope).map((entry) => entry.el);
  }

  function readMoveSans(target) {
    if (target.kind === 'round') return collectRoundMoves(target.movesScope);
    return collectTreeMoves(target.movesScope);
  }

  function readMoveElements(target) {
    if (target.kind === 'round') return collectRoundMoveElements(target.movesScope);
    return collectTreeMoveElements(target.movesScope);
  }

  /**
   * Analysis of imported positions can start from a FEN stored in the PGN
   * textarea. Standard games, replays and puzzles start from the normal set.
   */
  function readInitialPosition(target) {
    if (target.kind !== 'tools' || !target.main) return Logic.defaultPosition();
    const fields = target.main.querySelectorAll(
      '.copyables textarea, .analyse__underboard textarea, textarea.copyable'
    );
    for (const field of fields) {
      const value = field.value || '';
      const marker = value.indexOf('[FEN "');
      if (marker < 0) continue;
      const end = value.indexOf('"]', marker + 6);
      if (end < 0) continue;
      const fen = value.slice(marker + 6, end);
      if (target.lastFenSource === fen && target.cachedPosition) return target.cachedPosition;
      const parsed = Logic.parseFen(fen);
      if (parsed) {
        target.lastFenSource = fen;
        target.cachedPosition = parsed;
        return parsed;
      }
    }
    target.lastFenSource = null;
    target.cachedPosition = null;
    return Logic.defaultPosition();
  }

  /* ------------------------------------------------------------------ */
  /* Hover details: captured square, capturing piece and move            */
  /* ------------------------------------------------------------------ */

  function parseBoardSquare(square) {
    if (typeof square !== 'string' || square.length < 2) return null;
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    if (!(file >= 0 && file < 8 && rank >= 0 && rank < 8)) return null;
    return { file: file, rank: rank };
  }

  function boardCell(square, orientation) {
    const parsed = parseBoardSquare(square);
    if (!parsed) return null;
    const flipped = orientation === 'black';
    return {
      col: flipped ? 7 - parsed.file : parsed.file,
      row: flipped ? parsed.rank : 7 - parsed.rank
    };
  }

  function ensureHoverOverlay() {
    if (!binding || !binding.board) return null;
    if (binding.hoverOverlay && binding.hoverOverlay.isConnected) return binding.hoverOverlay;
    const overlay = makeElement('div', 'lcp-hover-square');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.hidden = true;
    binding.board.append(overlay);
    binding.hoverOverlay = overlay;
    return overlay;
  }

  function clearHighlight() {
    if (!binding) return;
    const state = binding.hoverState;
    if (state) {
      if (state.pieceEl) state.pieceEl.classList.remove('lcp-piece--hovered');
      if (state.boardPieceEl) state.boardPieceEl.classList.remove('lcp-hover-capturer-board');
      if (state.trayPieceEl) state.trayPieceEl.classList.remove('lcp-hover-capturer-tray');
      if (state.moveEl) state.moveEl.classList.remove('lcp-hover-move');
    }
    if (binding.hoverOverlay) binding.hoverOverlay.hidden = true;
    binding.hoverState = null;
  }

  function hideCaptureTip() {
    if (captureTipEl) captureTipEl.hidden = true;
  }

  function ensureCaptureTip() {
    if (captureTipEl && captureTipEl.isConnected) return captureTipEl;
    captureTipEl = makeElement('div', 'lcp-capture-tip');
    captureTipEl.setAttribute('role', 'tooltip');
    captureTipEl.hidden = true;
    (document.body || document.documentElement).append(captureTipEl);
    return captureTipEl;
  }

  function positionCaptureTip(tip, anchorEl) {
    const anchor = anchorEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 6;
    const gap = 6;
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    let left = anchor.left + anchor.width / 2 - tipRect.width / 2;
    left = Math.max(margin, Math.min(left, viewportWidth - tipRect.width - margin));
    let top = anchor.top - tipRect.height - gap;
    if (top < margin) top = anchor.bottom + gap;
    if (top + tipRect.height > viewportHeight - margin) {
      top = Math.max(margin, viewportHeight - tipRect.height - margin);
    }
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function showCaptureTip(pieceEl, detail) {
    const tip = ensureCaptureTip();
    const color = detail.capturerColor === 'black' ? 'black' : 'white';
    const role = Logic.ROLES.includes(detail.capturerRole) ? detail.capturerRole : 'pawn';
    const icon = makeElement(
      'span',
      'lcp-capture-tip__piece lcp-piece--' + color + ' lcp-piece--' + role
    );
    const glyph = makeElement('span', 'lcp-piece__glyph', GLYPHS[role] || '');
    glyph.setAttribute('aria-hidden', 'true');
    icon.append(glyph);
    const turn = Math.max(1, Math.ceil(Number(detail.ply || 0) / 2));
    const square = detail.capturedSquare || detail.toSquare || '';
    const children = [
      document.createTextNode('Captured by '),
      icon,
      document.createTextNode(' at turn #' + turn)
    ];
    if (square) {
      children.push(document.createTextNode(' on ' + square));
    }
    tip.replaceChildren(...children);
    tip.hidden = false;
    positionCaptureTip(tip, pieceEl);
  }

  function refreshAnnotation() {
    if (!binding || binding.annotatedPly == null) {
      hideCaptureTip();
      return;
    }
    const pieceEl = binding.panel.querySelector(
      '.lcp-piece[data-ply="' + binding.annotatedPly + '"]'
    );
    const detail =
      binding.captureDetailsByPly && binding.captureDetailsByPly.get(binding.annotatedPly);
    if (!pieceEl || !detail) {
      binding.annotatedPly = null;
      hideCaptureTip();
      return;
    }
    showCaptureTip(pieceEl, detail);
  }

  function ensureMoveVisible(moveEl) {
    if (!moveEl || !moveEl.isConnected) return;
    try {
      let container = moveEl.parentElement;
      while (container && container !== document.body) {
        const style = getComputedStyle(container);
        const overflowY = style.overflowY;
        const scrollable =
          (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
          container.scrollHeight > container.clientHeight + 1;
        if (scrollable) {
          const containerRect = container.getBoundingClientRect();
          const moveRect = moveEl.getBoundingClientRect();
          const pad = 4;
          if (moveRect.top < containerRect.top + pad) {
            container.scrollTop -= containerRect.top + pad - moveRect.top;
          } else if (moveRect.bottom > containerRect.bottom - pad) {
            container.scrollTop += moveRect.bottom - (containerRect.bottom - pad);
          }
          return;
        }
        container = container.parentElement;
      }
      if (binding && binding.movesScope && binding.movesScope.getBoundingClientRect) {
        const scopeRect = binding.movesScope.getBoundingClientRect();
        const moveRect = moveEl.getBoundingClientRect();
        if (moveRect.top < scopeRect.top || moveRect.bottom > scopeRect.bottom) {
          moveEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
    } catch (_error) {
      /* scrolling is only a convenience */
    }
  }

  function findBoardPieceAtSquare(board, square, orientation, color) {
    const cell = boardCell(square, orientation);
    if (!cell || !board) return null;
    const boardRect = board.getBoundingClientRect();
    if (!boardRect.width || !boardRect.height) return null;
    const cellWidth = boardRect.width / 8;
    const cellHeight = boardRect.height / 8;
    const targetX = boardRect.left + (cell.col + 0.5) * cellWidth;
    const targetY = boardRect.top + (cell.row + 0.5) * cellHeight;
    let best = null;
    let bestDistance = Infinity;
    for (const el of board.querySelectorAll('piece')) {
      if (color && !el.classList.contains(color)) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const distance = Math.hypot(cx - targetX, cy - targetY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = el;
      }
    }
    const limit = Math.min(cellWidth, cellHeight) * 0.55;
    return best && bestDistance <= limit ? best : null;
  }

  function showPieceDetails(pieceEl) {
    if (!binding || !pieceEl) return false;
    const ply = Number(pieceEl.dataset.ply);
    if (!Number.isFinite(ply) || ply <= 0) return false;
    const detail = binding.captureDetailsByPly && binding.captureDetailsByPly.get(ply);
    if (!detail) return false;

    clearHighlight();
    const state = {
      pieceEl: pieceEl,
      boardPieceEl: null,
      trayPieceEl: null,
      moveEl: null
    };
    pieceEl.classList.add('lcp-piece--hovered');

    const orientation = getPlayerColor(binding);
    const capturedSquare = detail.capturedSquare || detail.toSquare;
    const cell = boardCell(capturedSquare, orientation);
    const overlay = ensureHoverOverlay();
    if (overlay && cell) {
      overlay.style.left = cell.col * 12.5 + '%';
      overlay.style.top = cell.row * 12.5 + '%';
      overlay.hidden = false;
    }

    if (detail.capturerAlive && detail.capturerSquare) {
      const capturerEl = findBoardPieceAtSquare(
        binding.board,
        detail.capturerSquare,
        orientation,
        detail.capturerColor
      );
      if (capturerEl) {
        capturerEl.classList.add('lcp-hover-capturer-board');
        state.boardPieceEl = capturerEl;
      }
    } else if (detail.capturerCapturedPly) {
      const trayCapturer = binding.panel.querySelector(
        '.lcp-piece[data-ply="' + detail.capturerCapturedPly + '"]'
      );
      if (trayCapturer) {
        trayCapturer.classList.add('lcp-hover-capturer-tray');
        state.trayPieceEl = trayCapturer;
      }
    }

    const moveEl = binding.moveElements && binding.moveElements[ply - 1];
    if (moveEl && moveEl.classList && moveEl.isConnected) {
      moveEl.classList.add('lcp-hover-move');
      state.moveEl = moveEl;
      ensureMoveVisible(moveEl);
    }
    binding.hoverState = state;
    return true;
  }

  function restoreAnnotatedHighlight() {
    if (!binding || binding.annotatedPly == null) return;
    const pieceEl = binding.panel.querySelector(
      '.lcp-piece[data-ply="' + binding.annotatedPly + '"]'
    );
    if (!pieceEl || !showPieceDetails(pieceEl)) {
      binding.annotatedPly = null;
      clearHighlight();
      hideCaptureTip();
      return;
    }
    refreshAnnotation();
  }

  function handlePanelHover(event) {
    if (!binding) return;
    const target = event.target && event.target.closest ? event.target.closest('.lcp-piece') : null;
    if (!target || !binding.panel.contains(target)) {
      binding.hoverPieceEl = null;
      if (binding.annotatedPly != null) {
        restoreAnnotatedHighlight();
        return;
      }
      clearHighlight();
      return;
    }
    if (binding.hoverPieceEl === target) return;
    binding.hoverPieceEl = target;
    if (!showPieceDetails(target)) {
      if (binding.annotatedPly != null) {
        restoreAnnotatedHighlight();
        return;
      }
      clearHighlight();
    }
  }

  function handlePanelLeave() {
    if (!binding) return;
    binding.hoverPieceEl = null;
    if (binding.annotatedPly != null) {
      restoreAnnotatedHighlight();
      return;
    }
    hideCaptureTip();
    clearHighlight();
  }

  function handlePanelClick(event) {
    if (!binding) return;
    const target = event.target && event.target.closest ? event.target.closest('.lcp-piece') : null;
    if (!target || !binding.panel.contains(target)) return;
    const ply = Number(target.dataset.ply);
    if (!Number.isFinite(ply) || ply <= 0) return;
    const detail = binding.captureDetailsByPly && binding.captureDetailsByPly.get(ply);
    if (!detail) return;

    if (binding.annotatedPly === ply) {
      binding.annotatedPly = null;
      binding.hoverPieceEl = target;
      hideCaptureTip();
      if (!binding.hoverState || binding.hoverState.pieceEl !== target) {
        showPieceDetails(target);
      }
      return;
    }
    binding.annotatedPly = ply;
    binding.hoverPieceEl = target;
    showPieceDetails(target);
    refreshAnnotation();
  }

  /* ------------------------------------------------------------------ */
  /* Panel markup                                                        */
  /* ------------------------------------------------------------------ */

  function makeIconButton(className, title, svg, expanded, action) {
    const button = makeElement('button', 'lcp-icon-btn ' + className);
    button.type = 'button';
    button.title = title;
    button.setAttribute('aria-label', title);
    button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    button.innerHTML = svg;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof action === 'function') action();
      else toggleCompactMode();
    });
    return button;
  }

  function applySetting(key, value) {
    settings = Settings.normalize(Object.assign({}, settings, { [key]: value }));
    applyRootClasses();
    if (!settings.enabled) {
      stop();
      return;
    }
    if (binding) {
      binding.lastSignature = null;
      render();
    }
    Settings.save(settings).catch(() => {});
  }

  function buildInlineSettings() {
    const wrapper = makeElement('div', 'lcp-settings');
    wrapper.dataset.role = 'settings';
    wrapper.hidden = true;

    const grid = makeElement('div', 'lcp-settings-grid');
    for (const item of INLINE_SETTINGS) {
      const label = makeElement('label', 'lcp-inline-setting');
      const text = makeElement('span', '', item.label);
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.lcpSetting = item.key;
      input.setAttribute('aria-label', item.label);
      input.addEventListener('change', () => applySetting(item.key, input.checked));
      label.append(text, input);
      grid.append(label);
    }

    const schemeLabel = makeElement('label', 'lcp-inline-setting lcp-inline-setting--wide');
    const schemeText = makeElement('span', '', 'Color scheme');
    const select = document.createElement('select');
    select.className = 'lcp-settings-select';
    select.dataset.lcpSetting = 'colorScheme';
    select.setAttribute('aria-label', 'Color scheme');
    for (const [value, text] of [
      ['classic', 'Classic'],
      ['lichess', 'Match Lichess']
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      select.append(option);
    }
    select.addEventListener('change', () => applySetting('colorScheme', select.value));
    schemeLabel.append(schemeText, select);
    grid.append(schemeLabel);
    wrapper.append(grid);
    return wrapper;
  }

  function createRow(side, withHeader, refs) {
    const capturedWord = side === 'white' ? 'White' : 'Black';
    const row = makeElement('div', 'lcp-row lcp-row--' + side);
    row.dataset.side = side;
    const rowRefs = { row: row };

    if (withHeader) {
      const rowHead = makeElement('div', 'lcp-row-head');
      const label = makeElement('span', 'lcp-row-label');
      const dot = makeElement('span', 'lcp-side-dot');
      dot.setAttribute('aria-hidden', 'true');
      label.append(dot, document.createTextNode(capturedWord + ' captured'));

      const score = makeElement('span', 'lcp-row-score');
      score.dataset.role = 'score-' + side;
      score.hidden = true;
      rowHead.append(label, score);
      row.append(rowHead);
      rowRefs.score = score;
    }

    const tray = makeElement('div', 'lcp-tray');
    tray.dataset.role = 'tray-' + side;
    tray.setAttribute('role', 'list');
    tray.setAttribute('aria-label', 'Pieces captured by ' + capturedWord);
    row.append(tray);
    rowRefs.tray = tray;

    refs[side] = rowRefs;
    return row;
  }

  function buildFullContents(panel) {
    const refs = {};

    const head = makeElement('div', 'lcp-head');
    const title = makeElement('span', 'lcp-title');
    const titleMark = makeElement('span', 'lcp-title-mark', '♟');
    titleMark.setAttribute('aria-hidden', 'true');
    title.append(titleMark, document.createTextNode('Captured pieces'));

    const actions = makeElement('div', 'lcp-head-actions');
    const status = makeElement('span', 'lcp-status');
    status.dataset.role = 'status';
    const settingsPanel = buildInlineSettings();
    const settingsBtn = makeIconButton(
      'lcp-settings-btn',
      'Show settings',
      ICON_GEAR,
      false,
      () => {
        const open = settingsPanel.hidden;
        settingsPanel.hidden = !open;
        settingsBtn.classList.toggle('is-open', open);
        settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        const label = open ? 'Hide settings' : 'Show settings';
        settingsBtn.title = label;
        settingsBtn.setAttribute('aria-label', label);
      }
    );
    const collapse = makeIconButton(
      'lcp-collapse-btn',
      'Collapse to compact tray',
      ICON_CHEVRON_UP,
      true
    );
    actions.append(status, settingsBtn, collapse);
    head.append(title, actions);

    const rows = makeElement('div', 'lcp-rows');
    rows.append(createRow('white', true, refs), createRow('black', true, refs));

    const legend = makeElement('div', 'lcp-legend');
    legend.dataset.role = 'legend';
    legend.hidden = true;

    const advantageItem = makeElement('span', 'lcp-legend-item');
    advantageItem.dataset.role = 'legend-advantage';
    const advantageSwatch = makeElement('span', 'lcp-legend-swatch lcp-legend-swatch--outline');
    advantageSwatch.setAttribute('aria-hidden', 'true');
    const advantageText = makeElement('span', '', '');
    advantageItem.append(advantageSwatch, advantageText);

    const latestItem = makeElement('span', 'lcp-legend-item');
    latestItem.dataset.role = 'legend-latest';
    latestItem.title = 'The red dot with a white ring marks the game’s most recent capture.';
    const latestSwatch = makeElement('span', 'lcp-legend-swatch lcp-legend-swatch--dot');
    latestSwatch.setAttribute('aria-hidden', 'true');
    latestItem.append(latestSwatch, makeElement('span', '', 'Red dot = last capture'));

    legend.append(advantageItem, latestItem);
    refs.status = status;
    refs.settings = settingsPanel;
    refs.settingsBtn = settingsBtn;
    refs.legend = legend;
    refs.legendAdvantage = advantageItem;
    refs.legendAdvantageText = advantageText;
    refs.legendLatest = latestItem;

    panel.append(head, rows, legend, settingsPanel);
    panel._lcp = refs;
  }

  function buildCompactContents(panel) {
    const refs = {};
    const card = makeElement('div', 'lcp-compact-card');
    const main = makeElement('div', 'lcp-compact-main');
    main.append(createRow('white', false, refs), createRow('black', false, refs));
    card.append(main);

    const sideRail = makeElement('div', 'lcp-compact-side');
    const compactScore = makeElement('span', 'lcp-compact-score');
    compactScore.dataset.role = 'compact-score';
    compactScore.dataset.side = 'white';
    refs.white.row.append(compactScore);
    const expand = makeIconButton(
      'lcp-expand-btn',
      'Expand captured pieces',
      ICON_CHEVRON_DOWN,
      false
    );
    sideRail.append(expand);
    refs.compactScore = compactScore;
    refs.compactCard = card;
    refs.compactSide = sideRail;

    panel.append(card, sideRail);
    panel._lcp = refs;
  }

  function ensurePanelMode(panel, compact) {
    const mode = compact ? 'compact' : 'full';
    if (panel.dataset.mode === mode && panel._lcp) return;
    panel.dataset.mode = mode;
    panel.className = 'lcp-panel' + (compact ? ' lcp-panel--compact' : '');
    panel.replaceChildren();
    panel._lcp = null;
    if (compact) buildCompactContents(panel);
    else buildFullContents(panel);
  }

  function buildPanel() {
    const panel = makeElement('section', 'lcp-panel');
    panel.setAttribute('aria-label', 'Captured pieces');
    panel.dataset.lcpUi = 'true';
    panel._lcp = null;
    panel.addEventListener('mouseover', handlePanelHover);
    panel.addEventListener('mouseleave', handlePanelLeave);
    panel.addEventListener('click', handlePanelClick);
    return panel;
  }

  function toggleCompactMode() {
    settings = Settings.normalize(Object.assign({}, settings, { compactMode: !settings.compactMode }));
    applyRootClasses();
    if (binding) {
      binding.lastSignature = null;
      render();
    }
    Settings.save(settings).catch(() => {});
  }

  function buildRowContent(side, pieces, previousTotal, options) {
    const fragment = document.createDocumentFragment();
    const sideWord = side === 'white' ? 'White' : 'Black';

    if (!pieces.length) {
      fragment.append(makeElement('span', 'lcp-empty', 'No captures yet'));
      return fragment;
    }

    for (const piece of pieces) {
      const isSurplus = !!(options.highlightSurplus && piece.surplus);
      const classes = 'lcp-piece lcp-piece--' + piece.color + ' lcp-piece--' + piece.role;
      const pieceEl = makeElement('span', classes);
      if (isSurplus) pieceEl.classList.add('lcp-piece--surplus');
      if (piece.latest) pieceEl.classList.add('lcp-piece--latest');
      if (piece.lastMove) pieceEl.classList.add('lcp-piece--last-move');
      if (
        previousTotal !== null &&
        previousTotal !== undefined &&
        !piece.inferred &&
        piece.order > previousTotal
      ) {
        pieceEl.classList.add('lcp-piece--new');
      }

      pieceEl.dataset.role = piece.role;
      pieceEl.dataset.color = piece.color;
      pieceEl.dataset.surplus = isSurplus ? 'true' : 'false';
      pieceEl.dataset.latest = piece.latest ? 'true' : 'false';
      pieceEl.dataset.lastMove = piece.lastMove ? 'true' : 'false';
      pieceEl.dataset.order = piece.inferred ? '' : String(piece.order);
      if (piece.ply !== null) pieceEl.dataset.ply = String(piece.ply);

      const parts = [];
      if (isSurplus) parts.push('unmatched, material lead');
      if (piece.lastMove) parts.push('most recent capture overall');
      else if (piece.latest) parts.push('latest capture by ' + sideWord);

      pieceEl.setAttribute('role', 'img');
      pieceEl.setAttribute(
        'aria-label',
        'Captured ' +
          piece.color +
          ' ' +
          piece.role +
          ', captured by ' +
          sideWord +
          (piece.inferred || piece.ply === null ? '' : ', turn #' + Math.ceil(piece.ply / 2)) +
          (parts.length ? ', ' + parts.join(', ') : '')
      );
      pieceEl.removeAttribute('title');

      const glyph = makeElement('span', 'lcp-piece__glyph', GLYPHS[piece.role]);
      glyph.setAttribute('aria-hidden', 'true');
      pieceEl.append(glyph);
      if (piece.lastMove) {
        const dot = makeElement('span', 'lcp-piece__dot');
        dot.setAttribute('aria-hidden', 'true');
        pieceEl.append(dot);
      }
      fragment.append(pieceEl);
    }
    return fragment;
  }

  function updatePanel(panel, result, display, previousTotals, playerColor) {
    const annotatedPly = binding ? binding.annotatedPly : null;
    clearHighlight();
    if (binding) binding.hoverPieceEl = null;
    const compact = !!settings.compactMode;
    ensurePanelMode(panel, compact);
    const refs = panel._lcp;
    if (!refs) return;

    const advantage = Logic.advantageFor(result, playerColor);

    panel.dataset.diff = String(result.diff);
    panel.dataset.leader = result.leader || 'even';
    panel.dataset.advantage = advantage.relation;
    panel.dataset.playerColor = advantage.playerColor;
    panel.dataset.badge = advantage.badge;
    panel.dataset.colorScheme = settings.colorScheme;
    panel.dataset.autoWidth = settings.autoWidth ? 'true' : 'false';
    panel.classList.toggle('lcp-has-captures', result.hasCaptures);
    panel.classList.toggle('lcp-has-surplus', !!(settings.highlightSurplus && result.hasSurplus));
    panel.classList.toggle('lcp-has-latest', !!display.hasLatest);
    panel.classList.toggle('lcp-dim-matched', !!settings.dimMatched);
    panel.classList.toggle('lcp-newest-left', !display.newestOnRight);
    panel.classList.toggle('lcp-align-left', !!settings.alignLeft);
    panel.classList.toggle('lcp-align-right', !settings.alignLeft);

    const previousWhite = previousTotals ? previousTotals.white : null;
    const previousBlack = previousTotals ? previousTotals.black : null;

    refs.white.tray.replaceChildren(
      buildRowContent('white', display.rows.white, previousWhite, {
        highlightSurplus: settings.highlightSurplus
      })
    );
    refs.black.tray.replaceChildren(
      buildRowContent('black', display.rows.black, previousBlack, {
        highlightSurplus: settings.highlightSurplus
      })
    );

    const whiteLeads = result.leader === 'white';
    const blackLeads = result.leader === 'black';
    refs.white.row.classList.toggle('lcp-row--leading', whiteLeads);
    refs.black.row.classList.toggle('lcp-row--leading', blackLeads);
    refs.white.row.classList.toggle('lcp-row--trailing', blackLeads);
    refs.black.row.classList.toggle('lcp-row--trailing', whiteLeads);

    if (compact) {
      const relation = advantage.relation;
      const scoreSide = result.leader === 'black' ? 'black' : 'white';
      const scoreRow = refs[scoreSide].row;
      if (refs.compactScore.parentNode !== scoreRow) scoreRow.append(refs.compactScore);
      refs.compactScore.dataset.side = scoreSide;
      refs.compactScore.textContent = advantage.badge;
      refs.compactScore.dataset.advantage = relation;
      const scoreTitle =
        relation === 'player'
          ? 'You are ahead by ' + advantage.advantage
          : relation === 'enemy'
            ? 'Opponent is ahead by ' + advantage.advantage
            : 'Material even';
      refs.compactScore.title = scoreTitle;
      refs.compactScore.setAttribute('aria-label', scoreTitle);
      if (annotatedPly != null && binding && binding.annotatedPly === annotatedPly) {
        restoreAnnotatedHighlight();
      } else {
        hideCaptureTip();
      }
      return;
    }

    if (refs.settings) {
      refs.settings.querySelectorAll('[data-lcp-setting]').forEach((control) => {
        const key = control.dataset.lcpSetting;
        if (control.type === 'checkbox') control.checked = !!settings[key];
        else control.value = String(settings[key]);
      });
    }

    refs.status.textContent = Logic.formatLead(result);
    refs.status.dataset.leader = result.leader || 'even';
    refs.status.dataset.advantage = advantage.relation;

    refs.white.score.hidden = !(settings.showScores && whiteLeads);
    refs.black.score.hidden = !(settings.showScores && blackLeads);
    if (whiteLeads) refs.white.score.textContent = '+' + result.diff;
    if (blackLeads) refs.black.score.textContent = '+' + Math.abs(result.diff);

    const showAnyLegend = settings.showLegend && result.hasCaptures;
    const showAdvantageLegend = showAnyLegend && settings.highlightSurplus && result.hasSurplus;
    const showLatestLegend = showAnyLegend && display.hasLatest;
    refs.legend.hidden = !(showAdvantageLegend || showLatestLegend);
    refs.legendAdvantage.hidden = !showAdvantageLegend;
    refs.legendLatest.hidden = !showLatestLegend;
    if (showAdvantageLegend) {
      refs.legendAdvantageText.textContent =
        advantage.relation === 'player'
          ? 'Gold = your material lead'
          : advantage.relation === 'enemy'
            ? 'Red = opponent lead'
            : 'Outline = unmatched';
    }
    if (annotatedPly != null && binding && binding.annotatedPly === annotatedPly) {
      restoreAnnotatedHighlight();
    } else {
      hideCaptureTip();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function getPlayerColor(target) {
    const board = target && target.board;
    const wrap = (board && board.closest('.cg-wrap')) || (target && target.orientationEl);
    if (wrap && wrap.classList.contains('orientation-black')) return 'black';
    return 'white';
  }

  function buildSignature(target, initial, current, promoted, replay, newestOnRight, playerColor) {
    return JSON.stringify([
      target.kind,
      initial,
      current,
      promoted,
      replay.ok ? replay.captures : null,
      replay.ok ? replay.captureDetails : null,
      newestOnRight,
      settings.alignLeft,
      playerColor,
      settings.compactMode,
      settings.autoWidth,
      settings.colorScheme,
      settings.highlightSurplus,
      settings.dimMatched,
      settings.showScores,
      settings.showLegend,
      settings.useLichessPieces,
      detectLichessTheme()
    ]);
  }

  function render() {
    if (!running || !binding) return;
    const target = binding;

    try {
      const position = readInitialPosition(target);
      const initial = position.counts;
      const current = readBoardCounts(target.board);
      const sans = readMoveSans(target);
      const promoted = Logic.promotionsFromSan(sans, initial.turn);
      const replay = Logic.replayCaptures(sans, position);
      const playerColor = getPlayerColor(target);
      const signature = buildSignature(
        target,
        initial,
        current,
        promoted,
        replay,
        settings.newestOnRight,
        playerColor
      );
      if (signature === target.lastSignature) return;

      const result = Logic.computeCaptures({ initial: initial, current: current, promoted: promoted });
      const display = Logic.buildCaptureRows(result, replay.ok ? replay.captures : null, {
        newestOnRight: settings.newestOnRight
      });
      target.captureDetailsByPly = new Map();
      if (replay.ok && Array.isArray(replay.captureDetails)) {
        for (const detail of replay.captureDetails) {
          target.captureDetailsByPly.set(detail.ply, detail);
        }
      }
      target.moveElements = readMoveElements(target);
      updatePanel(target.panel, result, display, target.lastTotals, playerColor);
      target.lastTotals = { white: result.byWhite.total, black: result.byBlack.total };
      target.lastSignature = signature;
    } catch (error) {
      // Never let a site redesign break gameplay. The periodic reconcile and
      // the next board mutation will retry.
      if (typeof console !== 'undefined' && console.debug) console.debug('[Captured Pieces]', error);
    }
  }

  function scheduleRender() {
    if (frame || !running) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!running) return;
      if (!binding) reconcile();
      else render();
    });
  }

  function scheduleReconcile() {
    if (frame || !running) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!running) return;
      reconcile();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Binding / observers                                                 */
  /* ------------------------------------------------------------------ */

  function disconnectBinding() {
    if (!binding) return;
    clearHighlight();
    if (captureTipEl) captureTipEl.hidden = true;
    try {
      binding.hostObserver && binding.hostObserver.disconnect();
      binding.boardObserver && binding.boardObserver.disconnect();
      binding.movesObserver && binding.movesObserver.disconnect();
      binding.orientationObserver && binding.orientationObserver.disconnect();
      binding.resizeObserver && binding.resizeObserver.disconnect();
    } catch (_error) {
      /* ignore */
    }
    if (binding.panel && binding.panel.parentNode) binding.panel.remove();
    if (binding.kind === 'round' && binding.host) binding.host.classList.remove('lcp-host-round');
    binding = null;
    root.classList.remove('lcp-active');
  }

  function bind(target) {
    disconnectBinding();

    const panel = buildPanel();
    if (target.kind === 'round') {
      target.host.append(panel);
      target.host.classList.add('lcp-host-round');
    } else {
      const moves = target.host.querySelector('.analyse__moves, .puzzle__moves');
      if (moves && moves.parentElement === target.host) {
        target.host.insertBefore(panel, moves);
      } else {
        target.host.append(panel);
      }
    }

    const orientationEl = target.board.closest('.cg-wrap');
    binding = Object.assign({}, target, {
      panel: panel,
      orientationEl: orientationEl,
      lastSignature: null,
      lastTotals: null,
      hostObserver: null,
      boardObserver: null,
      movesObserver: null,
      orientationObserver: null,
      resizeObserver: null,
      lastFenSource: null,
      cachedPosition: null,
      captureDetailsByPly: new Map(),
      moveElements: [],
      hoverOverlay: null,
      hoverState: null,
      hoverPieceEl: null,
      annotatedPly: null
    });

    if (typeof ResizeObserver === 'function') {
      binding.resizeObserver = new ResizeObserver((entries) => {
        const entry = entries && entries[0];
        if (!entry || !binding || binding.panel !== entry.target) return;
        const width = entry.contentRect ? entry.contentRect.width : entry.target.clientWidth;
        entry.target.classList.toggle('lcp-panel--narrow', width <= 310);
      });
      binding.resizeObserver.observe(panel);
    }

    // Direct children of the host: notice boards/move panes being replaced.
    binding.hostObserver = new MutationObserver(() => {
      if (!binding) return;
      if (!binding.panel || !binding.panel.isConnected) {
        scheduleReconcile();
      } else if (!binding.board.isConnected) {
        scheduleReconcile();
      } else if (binding.movesScope && !binding.movesScope.isConnected) {
        scheduleReconcile();
      } else {
        scheduleRender();
      }
    });
    binding.hostObserver.observe(target.host, { childList: true });

    // Pieces appearing, disappearing or changing class (captures/promotions).
    binding.boardObserver = new MutationObserver(() => {
      if (binding) scheduleRender();
    });
    binding.boardObserver.observe(target.board, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });

    // Flipping the board changes which colour is "ours" for advantage colours.
    if (orientationEl) {
      binding.orientationObserver = new MutationObserver(() => {
        if (binding) scheduleRender();
      });
      binding.orientationObserver.observe(orientationEl, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    // Move list changes: new SAN, active move class, variation navigation.
    if (target.movesScope) {
      binding.movesObserver = new MutationObserver((mutations) => {
        if (!binding) return;
        if (mutations.every((mutation) => isInsidePanel(mutation.target))) return;
        scheduleRender();
      });
      binding.movesObserver.observe(target.movesScope, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class']
      });
    }

    root.classList.add('lcp-active');
    applyRootClasses();
    scheduleRender();
  }

  function isInsidePanel(node) {
    const el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return !!(el && el.closest && el.closest('.lcp-panel'));
  }

  function reconcile() {
    if (!running) return;

    let target = null;
    try {
      target = detectTarget();
    } catch (_error) {
      target = null;
    }

    if (!target) {
      disconnectBinding();
      applyRootClasses();
      return;
    }

    if (
      binding &&
      binding.host === target.host &&
      binding.kind === target.kind &&
      binding.board === target.board &&
      binding.panel.isConnected
    ) {
      if (binding.movesScope !== target.movesScope) {
        bind(target);
        return;
      }
      if (binding.kind === 'round') binding.host.classList.add('lcp-host-round');
      applyRootClasses();
      render();
      return;
    }

    bind(target);
  }

  /* ------------------------------------------------------------------ */
  /* Settings, lifecycle and boot                                        */
  /* ------------------------------------------------------------------ */

  function pieceVarsPresent() {
    if (pieceVarsAvailable) return true;
    try {
      const styles = getComputedStyle(root);
      if (
        styles.getPropertyValue('---black-pawn').trim() ||
        styles.getPropertyValue('---white-pawn').trim()
      ) {
        pieceVarsAvailable = true;
        return true;
      }
    } catch (_error) {
      /* ignore */
    }
    return false;
  }

  function applyRootClasses() {
    ensureOutlineFilters();
    const enabled = !!settings.enabled;
    const hasPanel = !!(binding && binding.panel && binding.panel.isConnected);
    const scheme = detectLichessTheme();
    const fit = settings.colorScheme === 'lichess';
    root.classList.toggle('lcp-enabled', enabled);
    root.classList.toggle('lcp-hide-native', enabled && settings.hideNative);
    root.classList.toggle('lcp-show-native', enabled && !settings.hideNative);
    root.classList.toggle('lcp-classic-pieces', !settings.useLichessPieces || !pieceVarsPresent());
    root.classList.toggle('lcp-active', enabled && hasPanel);
    root.classList.toggle('lcp-color-classic', !fit);
    root.classList.toggle('lcp-color-lichess', fit);
    root.classList.toggle('lcp-scheme-dark', scheme === 'dark');
    root.classList.toggle('lcp-scheme-light', scheme === 'light');
    root.classList.toggle('lcp-auto-width', !!settings.autoWidth);
  }

  function start() {
    if (running) return;
    running = true;
    if (!docObserver) {
      docObserver = new MutationObserver(() => {
        if (!running) return;
        if (!binding) {
          scheduleReconcile();
          return;
        }
        if (
          !binding.host.isConnected ||
          !binding.panel.isConnected ||
          !binding.board.isConnected ||
          (binding.movesScope && !binding.movesScope.isConnected)
        ) {
          scheduleReconcile();
        }
      });
    }
    if (document.body) {
      docObserver.observe(document.body, { childList: true, subtree: true });
    }
    // Lichess may rewrite <html class> when it applies its theme. Re-assert
    // our root classes immediately instead of waiting for the safety timer.
    if (!rootObserver) {
      rootObserver = new MutationObserver(() => {
        if (running) scheduleReconcile();
      });
    }
    rootObserver.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-color-scheme']
    });
    if (!periodic) {
      periodic = setInterval(() => {
        if (running) scheduleReconcile();
      }, 1200);
    }
    applyRootClasses();
    scheduleReconcile();
  }

  function stop() {
    running = false;
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (docObserver) docObserver.disconnect();
    if (rootObserver) rootObserver.disconnect();
    if (periodic) {
      clearInterval(periodic);
      periodic = null;
    }
    disconnectBinding();
    applyRootClasses();
  }

  function setSettings(next) {
    settings = Settings.normalize(next);
    applyRootClasses();
    if (!settings.enabled) {
      stop();
      return;
    }
    if (!running) start();
    else if (binding) scheduleRender();
    scheduleReconcile();
  }

  function boot() {
    if (started) return;
    started = true;
    Settings.subscribe((next) => setSettings(next));
    Settings.load().then((loaded) => setSettings(loaded));
    window.addEventListener('hashchange', () => {
      if (running) scheduleReconcile();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
