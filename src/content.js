/*
 * Captured Pieces for Lichess — content script.
 *
 * Injects a two-row captured-pieces tray into the right-hand column of:
 *   - live / TV games (round grid)
 *   - analysis, game replay, studies and puzzles (tools column)
 *
 * The script uses no background service worker; optional Elo labels read public
 * ratings from same-origin lichess.org endpoints.
 */
(function () {
  'use strict';

  const Logic = globalThis.LCPLogic;
  const Settings = globalThis.LCPSettings;
  const I18n = globalThis.LCPI18n;
  const Elo = globalThis.LCPElo;
  const Schematic = globalThis.LCPSchematic;
  if (!Logic || !Settings) return;

  function t(key, vars) {
    return I18n ? I18n.t(key, vars) : key;
  }

  const root = document.documentElement;
  const GLYPHS = Object.freeze({ pawn: '♟', knight: '♞', bishop: '♝', rook: '♜', queen: '♛' });
  const ICON_CHEVRON_DOWN =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.2 5.7 8 10.5l4.8-4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CHEVRON_UP =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.2 10.3 8 5.5l4.8 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_GEAR =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';
  const INLINE_SETTINGS = Object.freeze([
    { key: 'autoWidth', labelKey: 'sAutoWidth' },
    { key: 'newestOnRight', labelKey: 'sNewestOnRight' },
    { key: 'alignLeft', labelKey: 'sAlignLeft' },
    { key: 'topMatchesBoard', labelKey: 'sTopMatchesBoard' },
    { key: 'highlightSurplus', labelKey: 'sHighlightSurplus' },
    { key: 'dimMatched', labelKey: 'sDimMatched' },
    { key: 'hideNative', labelKey: 'sHideNative' },
    { key: 'showScores', labelKey: 'sShowScores' },
    { key: 'showLegend', labelKey: 'sShowLegend' },
    { key: 'useLichessPieces', labelKey: 'sUseLichessPieces' },
    { key: 'schematicPieces', labelKey: 'sSchematicIcons' },
    { key: 'compactDot', labelKey: 'sCompactDot' }
  ]);
  const INLINE_SELECTS = Object.freeze([
    {
      key: 'capturePosition',
      labelKey: 'sCapturePosition',
      options: [
        ['right', 'positionRight'],
        ['names', 'positionNames'],
        ['both', 'positionBoth'],
        ['left', 'positionLeft'],
        ['rightLeft', 'positionRightLeft'],
        ['namesLeft', 'positionNamesLeft'],
        ['all', 'positionAll']
      ]
    },
    {
      key: 'pieceOrder',
      labelKey: 'sPieceOrder',
      options: [
        ['chronological', 'orderChronological'],
        ['chesscom', 'orderChesscom']
      ]
    },
    {
      key: 'eloMode',
      labelKey: 'sEloMode',
      dynamic: 'elo',
      options: []
    },
    {
      key: 'colorScheme',
      labelKey: 'sColorScheme',
      options: [
        ['classic', 'schemeClassic'],
        ['lichess', 'schemeLichess']
      ]
    },
    {
      key: 'hoverColor',
      labelKey: 'sHoverColor',
      options: [
        ['red', 'hoverRed'],
        ['purple', 'hoverPurple'],
        ['blue', 'hoverBlue'],
        ['green', 'hoverGreen']
      ]
    },
    {
      key: 'nickScoreStyle',
      labelKey: 'sNickScore',
      options: [
        ['none', 'nickScoreNone'],
        ['minimal', 'nickScoreMinimal'],
        ['colored', 'nickScoreColored']
      ]
    }
  ]);
  function ensureOutlineFilters() {
    const existing = document.getElementById('lcp-outline-player');
    if (existing && document.getElementById('lcp-outline-hover')) return;
    if (!Schematic || typeof Schematic.outlineFilters !== 'function') return;
    if (existing) existing.remove();
    const holder = document.createElement('div');
    holder.innerHTML = Schematic.outlineFilters();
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
  let captureTipFadeTimer = 0;
  let lastStoredLang = null;
  const CAPTURE_TIP_FADE_MS = 150;
  const ELO_PROFILE_TTL = 10 * 60 * 1000;
  const ELO_FAILURE_TTL = 20 * 1000;
  let eloProfileCache = new Map();
  let eloProfilePromises = new Map();
  let eloStoredProfile = null;
  let eloPrimaryProfile = null;
  let eloPrimaryUsername = null;
  let eloScanFrame = 0;

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function makeElement(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function capturePositionFlags(position) {
    const pos = position || 'right';
    return {
      rightTray: pos === 'right' || pos === 'both' || pos === 'rightLeft' || pos === 'all',
      rightNames: pos === 'names' || pos === 'both' || pos === 'namesLeft' || pos === 'all',
      leftNames: pos === 'left' || pos === 'rightLeft' || pos === 'namesLeft' || pos === 'all'
    };
  }

  function fillGlyph(glyph, role) {
    if (settings.schematicPieces && Schematic) {
      glyph.classList.add('lcp-piece__glyph--schematic');
      glyph.innerHTML = Schematic.svg(role);
    } else {
      glyph.classList.remove('lcp-piece__glyph--schematic');
      glyph.textContent = GLYPHS[role] || '';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Player Elo next to the profile name in the site header              */
  /* ------------------------------------------------------------------ */

  function eloProfileNameElement() {
    const el = document.getElementById('user_tag');
    if (!el) return null;
    return el.closest('#top, .site-buttons, .dasher') ? el : null;
  }

  function eloProfileNameText(el) {
    if (!el) return '';
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === 3) text += node.nodeValue || '';
      else if (node.nodeType === 1 && !node.classList.contains('lcp-elo')) {
        text += node.textContent || '';
      }
    }
    // Drop an Elo suffix that may already be present in the rendered name
    // (for example after editing the DOM or in a future Lichess layout).
    text = text
      .replace(/\s+/g, ' ')
      .replace(/\s*\((?:[0-9]+|\?)\)\s*$/, '')
      .trim();
    if (text) return text;
    const body = document.body;
    const candidate = body && (body.dataset.user || body.dataset.username);
    return candidate ? String(candidate).trim() : '';
  }

  function setEloPrimaryProfile(username, profile, options) {
    if (!profile || !username) return;
    const key = username.toLowerCase();
    const persist = !options || options.persist !== false;
    if (
      eloPrimaryProfile &&
      eloPrimaryUsername === key &&
      eloPrimaryProfile.updatedAt === profile.updatedAt
    ) {
      return;
    }
    eloPrimaryUsername = key;
    eloPrimaryProfile = profile;
    if (persist && Elo && typeof Elo.saveStoredProfile === 'function') {
      Elo.saveStoredProfile(profile).catch(() => {});
    }
    refreshInlineEloSelects();
  }

  async function fetchEloUser(username) {
    const encoded = encodeURIComponent(username);
    try {
      const response = await fetch('/api/user/' + encoded, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) return null;
      const user = await response.json();
      return user && (user.username || user.id) ? user : null;
    } catch (_error) {
      return null;
    }
  }

  async function fetchEloGames(username) {
    const encoded = encodeURIComponent(username);
    const games = [];
    try {
      const response = await fetch(
        '/api/games/user/' +
          encoded +
          '?max=10&rated=true&moves=false&clocks=false&evals=false&opening=false',
        {
          credentials: 'same-origin',
          headers: { Accept: 'application/x-ndjson' }
        }
      );
      if (!response.ok) return games;
      const text = await response.text();
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          games.push(JSON.parse(line));
        } catch (_error) {
          /* skip malformed line */
        }
      }
    } catch (_error) {
      /* recent games are optional; perfs still work */
    }
    return games;
  }

  async function fetchEloPerfStats(username) {
    const encoded = encodeURIComponent(username);
    return Promise.all(
      Elo.MODES.map(async (mode) => {
        try {
          const response = await fetch(
            '/api/user/' + encoded + '/perf/' + encodeURIComponent(mode.key),
            {
              credentials: 'same-origin',
              headers: { Accept: 'application/json' }
            }
          );
          if (!response.ok) return null;
          return await response.json();
        } catch (_error) {
          return null;
        }
      })
    );
  }

  function fetchEloProfile(username) {
    if (!Elo || !username) return Promise.resolve(null);
    const key = username.toLowerCase();
    const now = Date.now();
    const cached = eloProfileCache.get(key);
    const lastFailure = cached && cached.retryAt ? cached.retryAt : 0;
    if (cached && cached.profile) {
      if (now - cached.at < ELO_PROFILE_TTL) return Promise.resolve(cached.profile);
      if (lastFailure && now - lastFailure < ELO_FAILURE_TTL) {
        return Promise.resolve(cached.profile);
      }
    } else if (cached && now - Math.max(cached.at || 0, lastFailure) < ELO_FAILURE_TTL) {
      return Promise.resolve(null);
    }
    if (eloProfilePromises.has(key)) return eloProfilePromises.get(key);

    const task = (async () => {
      const previous = eloProfileCache.get(key);
      const gamesPromise = fetchEloGames(username);
      let profile = null;
      const user = await fetchEloUser(username);
      if (user) {
        profile = Elo.buildProfile(user, await gamesPromise);
      } else {
        // /api/user is rate-limited aggressively for unauthenticated
        // requests; the per-perf endpoints keep working, so use them as a
        // fallback instead of silently hiding the rating.
        const [games, stats] = await Promise.all([gamesPromise, fetchEloPerfStats(username)]);
        if (stats.some(Boolean) && typeof Elo.buildProfileFromPerfStats === 'function') {
          profile = Elo.buildProfileFromPerfStats(username, stats, games);
        }
      }
      if (!profile || !profile.username) {
        if (previous && previous.profile) {
          eloProfileCache.set(key, {
            profile: previous.profile,
            at: previous.at,
            retryAt: Date.now()
          });
          return previous.profile;
        }
        eloProfileCache.set(key, { profile: null, at: Date.now(), retryAt: Date.now() });
        return null;
      }
      eloProfileCache.set(key, { profile: profile, at: Date.now() });
      setEloPrimaryProfile(username, profile);
      if (
        eloStoredProfile &&
        eloStoredProfile.username &&
        eloStoredProfile.username.toLowerCase() === key
      ) {
        eloStoredProfile = profile;
      }
      return profile;
    })();

    eloProfilePromises.set(key, task);
    task
      .catch(() => {})
      .then(() => {
        if (eloProfilePromises.get(key) === task) eloProfilePromises.delete(key);
      });
    return task;
  }

  function clearEloDecorations() {
    document.querySelectorAll('.lcp-elo').forEach((el) => el.remove());
  }

  function applyEloToProfileName(el, profile) {
    if (!el || !el.isConnected || !Elo) return;
    const rating =
      settings.enabled && settings.eloMode !== 'none' && profile
        ? Elo.displayFor(profile, settings.eloMode)
        : null;
    let span = el.querySelector(':scope > .lcp-elo');
    if (!rating) {
      if (span) span.remove();
      return;
    }
    if (!span) {
      span = document.createElement('span');
      span.className = 'lcp-elo';
      span.setAttribute('aria-hidden', 'true');
    }
    if (span.textContent !== rating) span.textContent = rating;
    if (span.parentElement !== el) el.appendChild(span);
  }

  function refreshInlineEloSelects() {
    if (!Elo || !binding || !binding.panel) return;
    const selects = binding.panel.querySelectorAll('select[data-lcp-setting="eloMode"]');
    if (!selects.length) return;
    const options = Elo.options(eloPrimaryProfile, (key) => t(key));
    const signature = options.map((option) => option.value + ':' + option.label).join('|');
    for (const select of selects) {
      if (select.dataset.lcpOptionsSig === signature) continue;
      const current = select.value || settings.eloMode;
      select.replaceChildren(
        ...options.map((option) => {
          const el = document.createElement('option');
          el.value = option.value;
          el.textContent = option.label;
          return el;
        })
      );
      select.dataset.lcpOptionsSig = signature;
      select.value = current;
    }
  }

  function updateEloNames() {
    if (!Elo) return;
    const active = !!(settings.enabled && settings.eloMode !== 'none');
    const target = eloProfileNameElement();
    if (!active || !target) {
      if (document.querySelector('.lcp-elo')) clearEloDecorations();
      return;
    }
    const username = eloProfileNameText(target);
    if (!username) return;
    const key = username.toLowerCase();
    const cached = eloProfileCache.get(key);
    const stored =
      eloStoredProfile &&
      eloStoredProfile.username &&
      eloStoredProfile.username.toLowerCase() === key
        ? eloStoredProfile
        : null;
    const profile = cached && cached.profile ? cached.profile : stored;
    if (profile) {
      setEloPrimaryProfile(username, profile, { persist: false });
      applyEloToProfileName(target, profile);
    } else {
      applyEloToProfileName(target, null);
    }
    if (!eloProfilePromises.has(key)) {
      const now = Date.now();
      const lastAttempt = cached ? Math.max(cached.at || 0, cached.retryAt || 0) : 0;
      let shouldFetch = false;
      if (!profile) {
        shouldFetch = !lastAttempt || now - lastAttempt >= ELO_FAILURE_TTL;
      } else if (cached && cached.profile) {
        shouldFetch =
          now - cached.at >= ELO_PROFILE_TTL &&
          (!cached.retryAt || now - cached.retryAt >= ELO_FAILURE_TTL);
      } else if (stored) {
        shouldFetch = !lastAttempt || now - lastAttempt >= ELO_FAILURE_TTL;
      }
      if (shouldFetch) {
        fetchEloProfile(username)
          .then(() => scheduleEloScan())
          .catch(() => {});
      }
    }
    refreshInlineEloSelects();
  }

  function scheduleEloScan() {
    if (!Elo || eloScanFrame) return;
    eloScanFrame = requestAnimationFrame(() => {
      eloScanFrame = 0;
      if (!running) return;
      updateEloNames();
    });
  }

  function currentDimOpacity() {
    if (Settings && typeof Settings.dimOpacity === 'function') {
      return Settings.dimOpacity(settings.dimStrength);
    }
    return 0.04 + (Math.max(0, Math.min(100, Number(settings.dimStrength) || 0)) / 100) * 0.96;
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

  function cancelCaptureTipFade() {
    if (!captureTipFadeTimer) return;
    clearTimeout(captureTipFadeTimer);
    captureTipFadeTimer = 0;
  }

  function hideCaptureTip() {
    cancelCaptureTipFade();
    if (captureTipEl) {
      captureTipEl.hidden = true;
      captureTipEl.classList.remove('lcp-capture-tip--leaving');
      captureTipEl.style.removeProperty('transition');
    }
    if (binding) binding.annotatedPly = null;
  }

  function fadeCaptureTip() {
    if (!binding || binding.annotatedPly == null) return;
    if (!captureTipEl || captureTipEl.hidden) {
      hideCaptureTip();
      return;
    }
    if (captureTipEl.classList.contains('lcp-capture-tip--leaving')) return;
    cancelCaptureTipFade();
    captureTipEl.classList.add('lcp-capture-tip--leaving');
    captureTipFadeTimer = setTimeout(() => {
      captureTipFadeTimer = 0;
      hideCaptureTip();
    }, CAPTURE_TIP_FADE_MS);
  }

  function holdCaptureTip() {
    if (!captureTipEl) return;
    cancelCaptureTipFade();
    captureTipEl.classList.remove('lcp-capture-tip--leaving');
  }

  function ensureCaptureTip() {
    if (captureTipEl && captureTipEl.isConnected) return captureTipEl;
    captureTipEl = makeElement('div', 'lcp-capture-tip');
    captureTipEl.setAttribute('role', 'tooltip');
    captureTipEl.hidden = true;
    (document.body || document.documentElement).append(captureTipEl);
    return captureTipEl;
  }

  /**
   * The annotation floats above the whole capture block (both rows in the
   * right-hand tray, or the complete player block for nickname trays) instead
   * of the individual figure, so it never covers the other row.
   */
  function captureTipSurface(pieceEl) {
    if (!pieceEl || !pieceEl.closest) return pieceEl;
    const panel = pieceEl.closest('.lcp-panel');
    if (panel) {
      if (panel.classList.contains('lcp-panel--compact')) {
        const card = panel.querySelector('.lcp-compact-card');
        if (card) return card;
      }
      return panel;
    }
    const tray = pieceEl.closest('.lcp-nick-tray');
    if (tray) return tray.parentElement || tray;
    return pieceEl;
  }

  function positionCaptureTip(tip, anchorEl, surfaceEl) {
    const anchor = anchorEl.getBoundingClientRect();
    const surface = (surfaceEl || anchorEl).getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 6;
    const gap = 8;
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    let left = anchor.left + anchor.width / 2 - tipRect.width / 2;
    left = Math.max(margin, Math.min(left, viewportWidth - tipRect.width - margin));
    let placement = 'top';
    let top = surface.top - tipRect.height - gap;
    if (top < margin) {
      const below = surface.bottom + gap;
      if (below + tipRect.height <= viewportHeight - margin) {
        placement = 'bottom';
        top = below;
      } else {
        placement = surface.top > viewportHeight - surface.bottom ? 'top' : 'bottom';
        top = placement === 'bottom' ? Math.min(below, viewportHeight - tipRect.height - margin) : margin;
      }
    }
    if (top + tipRect.height > viewportHeight - margin) {
      top = Math.max(margin, viewportHeight - tipRect.height - margin);
    }
    const anchorCenter = anchor.left + anchor.width / 2;
    const caretInset = 12;
    const caretX = Math.max(caretInset, Math.min(anchorCenter - left, tipRect.width - caretInset));
    tip.dataset.placement = placement;
    tip.style.setProperty('--lcp-tip-anchor-x', Math.round(caretX) + 'px');
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function showCaptureTip(pieceEl, detail) {
    cancelCaptureTipFade();
    const tip = ensureCaptureTip();
    const color = detail.capturerColor === 'black' ? 'black' : 'white';
    const role = Logic.ROLES.includes(detail.capturerRole) ? detail.capturerRole : 'pawn';
    const icon = makeElement(
      'span',
      'lcp-capture-tip__piece lcp-piece--' + color + ' lcp-piece--' + role
    );
    const glyph = makeElement('span', 'lcp-piece__glyph');
    glyph.setAttribute('aria-hidden', 'true');
    fillGlyph(glyph, role);
    icon.append(glyph);
    const square = detail.capturedSquare || detail.toSquare || '';
    const key = square ? 'tipCapturedBy' : 'tipCapturedByNoSquare';
    const turn = Math.max(1, Math.ceil(Number(detail.ply || 0) / 2));
    const full = t(key, { turn: turn, square: square });
    const split = full.split('{piece}');
    const children = [document.createTextNode(split[0] || '')];
    children.push(icon);
    if (split.length > 1) children.push(document.createTextNode(split.slice(1).join('{piece}')));
    tip.replaceChildren(...children);
    tip.classList.remove('lcp-capture-tip--leaving');
    tip.style.transition = 'none';
    tip.hidden = false;
    positionCaptureTip(tip, pieceEl, captureTipSurface(pieceEl));
    void tip.offsetWidth;
    tip.style.removeProperty('transition');
  }

  function isOwnedPieceEl(target) {
    if (!binding || !target) return false;
    if (binding.panel && binding.panel.contains(target)) return true;
    const items = (binding.nickState && binding.nickState.items) || [];
    return items.some((item) => item.tray && item.tray.contains(target));
  }

  function ownedPieceByPly(ply) {
    if (!binding) return null;
    const selector = '.lcp-piece[data-ply="' + ply + '"]';
    const direct = binding.panel && binding.panel.querySelector(selector);
    if (direct && direct.getClientRects().length) return direct;
    const items = (binding.nickState && binding.nickState.items) || [];
    for (const item of items) {
      if (!item.tray) continue;
      const found = item.tray.querySelector(selector);
      if (found && found.getClientRects().length) return found;
    }
    if (direct) return direct;
    return null;
  }

  function ownedTrayCapturerByPly(ply) {
    if (!binding) return null;
    const selector = '.lcp-piece[data-ply="' + ply + '"]';
    const direct = binding.panel && binding.panel.querySelector(selector);
    if (direct && direct.getClientRects().length) return direct;
    const items = (binding.nickState && binding.nickState.items) || [];
    for (const item of items) {
      if (!item.tray) continue;
      const found = item.tray.querySelector(selector);
      if (found && found.getClientRects().length) return found;
    }
    if (direct) return direct;
    return null;
  }

  function refreshAnnotation() {
    if (!binding || binding.annotatedPly == null) {
      hideCaptureTip();
      return;
    }
    const pieceEl = ownedPieceByPly(binding.annotatedPly);
    const detail =
      binding.captureDetailsByPly && binding.captureDetailsByPly.get(binding.annotatedPly);
    if (!pieceEl || !detail) {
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
      const trayCapturer = ownedTrayCapturerByPly(detail.capturerCapturedPly);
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
    if (
      !captureTipEl ||
      captureTipEl.hidden ||
      captureTipEl.classList.contains('lcp-capture-tip--leaving')
    ) {
      hideCaptureTip();
      return;
    }
    const pieceEl = ownedPieceByPly(binding.annotatedPly);
    const detail =
      binding.captureDetailsByPly && binding.captureDetailsByPly.get(binding.annotatedPly);
    if (!pieceEl || !detail) {
      hideCaptureTip();
      return;
    }
    binding.hoverPieceEl = pieceEl;
    showPieceDetails(pieceEl);
    showCaptureTip(pieceEl, detail);
  }

  function handlePanelHover(event) {
    if (!binding) return;
    const target = event.target && event.target.closest ? event.target.closest('.lcp-piece') : null;
    if (!target || !isOwnedPieceEl(target)) {
      binding.hoverPieceEl = null;
      fadeCaptureTip();
      clearHighlight();
      return;
    }
    if (binding.hoverPieceEl === target) return;
    binding.hoverPieceEl = target;
    const hoverPly = Number(target.dataset.ply);
    if (
      binding.annotatedPly != null &&
      Number.isFinite(hoverPly) &&
      hoverPly === binding.annotatedPly
    ) {
      holdCaptureTip();
    } else {
      fadeCaptureTip();
    }
    if (!showPieceDetails(target)) {
      fadeCaptureTip();
      clearHighlight();
    }
  }

  function handlePanelLeave() {
    if (!binding) return;
    binding.hoverPieceEl = null;
    fadeCaptureTip();
    clearHighlight();
  }

  function handlePanelClick(event) {
    if (!binding) return;
    const target = event.target && event.target.closest ? event.target.closest('.lcp-piece') : null;
    if (!target || !isOwnedPieceEl(target)) return;
    const ply = Number(target.dataset.ply);
    if (!Number.isFinite(ply) || ply <= 0) return;
    const detail = binding.captureDetailsByPly && binding.captureDetailsByPly.get(ply);
    if (!detail) return;

    if (binding.annotatedPly === ply) {
      hideCaptureTip();
      binding.hoverPieceEl = target;
      if (!showPieceDetails(target)) clearHighlight();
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
    if (Elo) {
      if (settings.enabled && settings.eloMode !== 'none') scheduleEloScan();
      else clearEloDecorations();
    }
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

  function applyDimStyles(el) {
    if (!el) return;
    el.classList.toggle('lcp-dim-matched', !!settings.dimMatched);
    el.style.setProperty('--lcp-dim-opacity', String(currentDimOpacity()));
  }

  function syncDimControl() {
    if (!binding || !binding.panel || !binding.panel._lcp) return;
    const settingsPanel = binding.panel._lcp.settings;
    if (!settingsPanel) return;
    const dimControl = settingsPanel.querySelector('[data-role="dim-control"]');
    if (!dimControl) return;
    dimControl.classList.toggle('is-on', !!settings.dimMatched);
    const checkbox = dimControl.querySelector('input[type="checkbox"]');
    if (checkbox) checkbox.checked = !!settings.dimMatched;
    const fill = dimControl.querySelector('.lcp-inline-dim-fill');
    if (fill) fill.style.width = settings.dimStrength + '%';
    const range = dimControl.querySelector('input[type="range"]');
    if (range) {
      range.value = String(settings.dimStrength);
      range.setAttribute('aria-valuetext', settings.dimStrength + '%');
    }
  }

  function refreshDimVisuals() {
    if (!binding) return;
    if (binding.panel) applyDimStyles(binding.panel);
    const items = (binding.nickState && binding.nickState.items) || [];
    for (const item of items) {
      if (item.tray) applyDimStyles(item.tray);
    }
    syncDimControl();
  }

  function applyDimStrength(value) {
    settings = Settings.normalize(Object.assign({}, settings, { dimStrength: value }));
    refreshDimVisuals();
    Settings.save(settings).catch(() => {});
  }

  function applyDimMatched(value) {
    settings = Settings.normalize(Object.assign({}, settings, { dimMatched: !!value }));
    refreshDimVisuals();
    Settings.save(settings).catch(() => {});
  }

  function togglePanelSettings(panel) {
    if (!panel || !panel._lcp) return;
    const refs = panel._lcp;
    if (!refs.settings) return;
    const open = refs.settings.hidden;
    refs.settings.hidden = !open;
    panel.classList.toggle('lcp-settings-open', open);
    const label = open ? t('buttonHideSettings') : t('buttonShowSettings');
    if (refs.settingsBtn) {
      refs.settingsBtn.classList.toggle('is-open', open);
      refs.settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      refs.settingsBtn.title = label;
      refs.settingsBtn.setAttribute('aria-label', label);
    }
  }

  function buildInlineDimControl() {
    const wrap = makeElement('div', 'lcp-inline-setting lcp-inline-setting--dim');
    wrap.dataset.role = 'dim-control';

    const textWrap = makeElement('label', 'lcp-inline-dim-copy');
    const text = makeElement('span', 'lcp-inline-dim-text', t('sDimMatched'));
    const slider = makeElement('span', 'lcp-inline-dim-slider');
    const fill = makeElement('span', 'lcp-inline-dim-fill');
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '1';
    range.className = 'lcp-inline-dim-range';
    range.dataset.lcpSetting = 'dimStrength';
    range.setAttribute('aria-label', t('dimMatchedDesc'));
    range.addEventListener('input', () => {
      applyDimStrength(Number(range.value));
    });
    slider.append(fill, range);
    textWrap.append(slider, text);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.lcpSetting = 'dimMatched';
    checkbox.setAttribute('aria-label', t('sDimMatched'));
    checkbox.addEventListener('change', () => applyDimMatched(checkbox.checked));

    textWrap.addEventListener('click', (event) => {
      if (event.target === range) return;
      if (settings.dimMatched) return;
      event.preventDefault();
      checkbox.checked = !checkbox.checked;
      applyDimMatched(checkbox.checked);
    });

    wrap.append(textWrap, checkbox);
    return wrap;
  }

  function buildInlineSelect(item) {
    const label = makeElement('label', 'lcp-inline-setting lcp-inline-setting--wide');
    const text = makeElement('span', '', t(item.labelKey));
    const select = document.createElement('select');
    select.className = 'lcp-settings-select';
    select.dataset.lcpSetting = item.key;
    select.setAttribute('aria-label', t(item.labelKey));
    const pairs =
      item.dynamic === 'elo' && Elo
        ? Elo.options(eloPrimaryProfile, (key) => t(key)).map((option) => [option.value, option.label])
        : (item.options || []).map(([value, key]) => [value, t(key)]);
    for (const [value, optionLabel] of pairs) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = optionLabel;
      select.append(option);
    }
    if (item.dynamic === 'elo' && Elo) {
      select.dataset.lcpOptionsSig = pairs.map(([value, optionLabel]) => value + ':' + optionLabel).join('|');
    }
    select.addEventListener('change', () => applySetting(item.key, select.value));
    label.append(text, select);
    return label;
  }

  function buildInlineSettings() {
    const wrapper = makeElement('div', 'lcp-settings');
    wrapper.dataset.role = 'settings';
    wrapper.hidden = true;

    const grid = makeElement('div', 'lcp-settings-grid');
    for (const item of INLINE_SETTINGS) {
      if (item.key === 'dimMatched') {
        grid.append(buildInlineDimControl());
        continue;
      }
      const label = makeElement('label', 'lcp-inline-setting');
      const text = makeElement('span', '', t(item.labelKey));
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.lcpSetting = item.key;
      input.setAttribute('aria-label', t(item.labelKey));
      input.addEventListener('change', () => applySetting(item.key, input.checked));
      label.append(text, input);
      grid.append(label);
    }

    for (const item of INLINE_SELECTS) {
      grid.append(buildInlineSelect(item));
    }
    wrapper.append(grid);
    return wrapper;
  }

  function createRow(side, withHeader, refs) {
    const row = makeElement('div', 'lcp-row lcp-row--' + side);
    row.dataset.side = side;
    const rowRefs = { row: row };

    if (withHeader) {
      const rowHead = makeElement('div', 'lcp-row-head');
      const label = makeElement('span', 'lcp-row-label');
      const dot = makeElement('span', 'lcp-side-dot');
      dot.setAttribute('aria-hidden', 'true');
      const labelText = makeElement(
        'span',
        '',
        t(side === 'white' ? 'whiteCaptured' : 'blackCaptured')
      );
      label.append(dot, labelText);

      const score = makeElement('span', 'lcp-row-score');
      score.dataset.role = 'score-' + side;
      score.hidden = true;
      rowHead.append(label, score);
      row.append(rowHead);
      rowRefs.score = score;
      rowRefs.labelText = labelText;
    } else {
      const rowDot = makeElement('span', 'lcp-side-dot lcp-row-dot');
      rowDot.setAttribute('aria-hidden', 'true');
      row.append(rowDot);
      rowRefs.rowDot = rowDot;
    }

    const tray = makeElement('div', 'lcp-tray');
    tray.dataset.role = 'tray-' + side;
    tray.setAttribute('role', 'list');
    tray.setAttribute('aria-label', t(side === 'white' ? 'whiteCaptured' : 'blackCaptured'));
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
    title.append(titleMark, document.createTextNode(t('panelTitle')));

    const actions = makeElement('div', 'lcp-head-actions');
    const status = makeElement('span', 'lcp-status');
    status.dataset.role = 'status';
    const settingsPanel = buildInlineSettings();
    const settingsBtn = makeIconButton(
      'lcp-settings-btn',
      t('buttonShowSettings'),
      ICON_GEAR,
      false,
      () => togglePanelSettings(panel)
    );
    const collapse = makeIconButton(
      'lcp-collapse-btn',
      t('buttonCollapse'),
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
    latestItem.title = t('legendLatest');
    const latestSwatch = makeElement('span', 'lcp-legend-swatch lcp-legend-swatch--dot');
    latestSwatch.setAttribute('aria-hidden', 'true');
    const latestText = makeElement('span', '', t('legendLatest'));
    latestItem.append(latestSwatch, latestText);

    legend.append(advantageItem, latestItem);
    refs.status = status;
    refs.settings = settingsPanel;
    refs.settingsBtn = settingsBtn;
    refs.collapseBtn = collapse;
    refs.legend = legend;
    refs.legendAdvantage = advantageItem;
    refs.legendAdvantageText = advantageText;
    refs.legendLatest = latestItem;
    refs.legendLatestText = latestText;

    panel.append(head, rows, legend, settingsPanel);
    panel._lcp = refs;
  }

  function buildCompactContents(panel) {
    const refs = {};
    const row = makeElement('div', 'lcp-compact-row');
    const card = makeElement('div', 'lcp-compact-card');
    const main = makeElement('div', 'lcp-compact-main');
    main.append(createRow('white', false, refs), createRow('black', false, refs));
    card.append(main);

    const sideRail = makeElement('div', 'lcp-compact-side');
    const compactScore = makeElement('span', 'lcp-compact-score');
    compactScore.dataset.role = 'compact-score';
    compactScore.dataset.side = 'white';
    refs.white.row.append(compactScore);
    const settingsPanel = buildInlineSettings();
    const settingsBtn = makeIconButton(
      'lcp-settings-btn',
      t('buttonShowSettings'),
      ICON_GEAR,
      false,
      () => togglePanelSettings(panel)
    );
    const expand = makeIconButton(
      'lcp-expand-btn',
      t('buttonExpand'),
      ICON_CHEVRON_DOWN,
      false,
      () => toggleCompactMode()
    );
    sideRail.append(settingsBtn, expand);
    row.append(card, sideRail);
    refs.compactScore = compactScore;
    refs.compactCard = card;
    refs.compactSide = sideRail;
    refs.expandBtn = expand;
    refs.settingsBtn = settingsBtn;
    refs.settings = settingsPanel;

    panel.append(row, settingsPanel);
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
    panel.setAttribute('aria-label', t('panelTitle'));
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

  function buildPiecesFragment(side, pieces, previousTotal, options) {
    const fragment = document.createDocumentFragment();
    const sideWord = side === 'white' ? 'White' : 'Black';
    const sideKey = side === 'white' ? 'colorWhite' : 'colorBlack';
    const chesscom = options.pieceOrder === 'chesscom';
    let previousRole = null;

    for (const piece of pieces) {
      const isSurplus = !!(options.highlightSurplus && piece.surplus);
      const classes = 'lcp-piece lcp-piece--' + piece.color + ' lcp-piece--' + piece.role;
      const pieceEl = makeElement('span', classes);
      if (isSurplus) pieceEl.classList.add('lcp-piece--surplus');
      if (!piece.surplus) pieceEl.classList.add('lcp-piece--matched');
      if (piece.latest) pieceEl.classList.add('lcp-piece--latest');
      if (piece.lastMove) pieceEl.classList.add('lcp-piece--last-move');
      if (chesscom) {
        if (previousRole === piece.role) pieceEl.classList.add('lcp-piece--stacked');
        else if (previousRole !== null) pieceEl.classList.add('lcp-piece--group-start');
      }
      previousRole = piece.role;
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
      if (isSurplus) parts.push(t('ariaUnmatched'));
      if (piece.lastMove) parts.push(t('ariaRecent'));
      else if (piece.latest) parts.push(t('ariaLatest', { side: t(sideKey) }));

      const roleKey = 'role' + piece.role.charAt(0).toUpperCase() + piece.role.slice(1);
      const colorKey = piece.color === 'black' ? 'colorBlack' : 'colorWhite';
      pieceEl.setAttribute('role', 'img');
      pieceEl.setAttribute(
        'aria-label',
        t('ariaCapturedBy', {
          color: t(colorKey),
          role: t(roleKey),
          side: t(sideKey)
        }) +
          (piece.inferred || piece.ply === null
            ? ''
            : t('ariaTurn', { turn: Math.ceil(piece.ply / 2) })) +
          parts.join('')
      );
      pieceEl.removeAttribute('title');

      const glyph = makeElement('span', 'lcp-piece__glyph');
      glyph.setAttribute('aria-hidden', 'true');
      fillGlyph(glyph, piece.role);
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

  function buildRowContent(side, pieces, previousTotal, options) {
    const fragment = document.createDocumentFragment();

    if (!pieces.length) {
      fragment.append(makeElement('span', 'lcp-empty', t('noCaptures')));
      return fragment;
    }

    fragment.append(buildPiecesFragment(side, pieces, previousTotal, options));
    return fragment;
  }

  function localizeLead(result) {
    if (!result || result.diff === 0) return t('statusEven');
    return result.diff > 0
      ? t('statusWhiteLead', { n: Math.abs(result.diff) })
      : t('statusBlackLead', { n: Math.abs(result.diff) });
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

    panel.setAttribute('aria-label', t('panelTitle'));
    panel.dataset.diff = String(result.diff);
    panel.dataset.leader = result.leader || 'even';
    panel.dataset.advantage = advantage.relation;
    panel.dataset.playerColor = advantage.playerColor;
    panel.dataset.badge = advantage.badge;
    panel.dataset.colorScheme = settings.colorScheme;
    panel.dataset.autoWidth = settings.autoWidth ? 'true' : 'false';
    panel.style.setProperty('--lcp-dim-opacity', String(currentDimOpacity()));
    panel.classList.toggle('lcp-has-captures', result.hasCaptures);
    panel.classList.toggle('lcp-has-surplus', !!(settings.highlightSurplus && result.hasSurplus));
    panel.classList.toggle('lcp-has-latest', !!display.hasLatest);
    panel.classList.toggle('lcp-dim-matched', !!settings.dimMatched);
    panel.classList.toggle('lcp-newest-left', !display.newestOnRight);
    panel.classList.toggle('lcp-align-left', !!settings.alignLeft);
    panel.classList.toggle('lcp-align-right', !settings.alignLeft);
    panel.classList.toggle('lcp-rows-flipped', !!(settings.topMatchesBoard && playerColor === 'white'));
    panel.classList.toggle('lcp-dot-left', !!settings.compactDot);

    const previousWhite = previousTotals ? previousTotals.white : null;
    const previousBlack = previousTotals ? previousTotals.black : null;
    const pieceOptions = {
      highlightSurplus: settings.highlightSurplus,
      pieceOrder: settings.pieceOrder
    };

    refs.white.tray.replaceChildren(
      buildRowContent('white', display.rows.white, previousWhite, pieceOptions)
    );
    refs.black.tray.replaceChildren(
      buildRowContent('black', display.rows.black, previousBlack, pieceOptions)
    );
    refs.white.tray.setAttribute('aria-label', t('whiteCaptured'));
    refs.black.tray.setAttribute('aria-label', t('blackCaptured'));

    const whiteLeads = result.leader === 'white';
    const blackLeads = result.leader === 'black';
    refs.white.row.classList.toggle('lcp-row--leading', whiteLeads);
    refs.black.row.classList.toggle('lcp-row--leading', blackLeads);
    refs.white.row.classList.toggle('lcp-row--trailing', blackLeads);
    refs.black.row.classList.toggle('lcp-row--trailing', whiteLeads);

    if (refs.settings) {
      if (Elo) refreshInlineEloSelects();
      refs.settings.querySelectorAll('[data-lcp-setting]').forEach((control) => {
        const key = control.dataset.lcpSetting;
        if (control.type === 'checkbox') control.checked = !!settings[key];
        else control.value = String(settings[key]);
      });
      const dimControl = refs.settings.querySelector('[data-role="dim-control"]');
      if (dimControl) {
        dimControl.classList.toggle('is-on', !!settings.dimMatched);
        const fill = dimControl.querySelector('.lcp-inline-dim-fill');
        if (fill) fill.style.width = settings.dimStrength + '%';
        const range = dimControl.querySelector('input[type="range"]');
        if (range) {
          range.value = String(settings.dimStrength);
          range.setAttribute('aria-valuetext', settings.dimStrength + '%');
        }
      }
    }

    if (refs.expandBtn) {
      refs.expandBtn.title = t('buttonExpand');
      refs.expandBtn.setAttribute('aria-label', t('buttonExpand'));
    }
    if (refs.collapseBtn) {
      refs.collapseBtn.title = t('buttonCollapse');
      refs.collapseBtn.setAttribute('aria-label', t('buttonCollapse'));
    }
    if (refs.settingsBtn) {
      const settingsOpen = refs.settings && !refs.settings.hidden;
      const label = settingsOpen ? t('buttonHideSettings') : t('buttonShowSettings');
      refs.settingsBtn.title = label;
      refs.settingsBtn.setAttribute('aria-label', label);
    }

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
          ? t('badgePlayerLead', { n: advantage.advantage })
          : relation === 'enemy'
            ? t('badgeEnemyLead', { n: advantage.advantage })
            : t('statusEven');
      refs.compactScore.title = scoreTitle;
      refs.compactScore.setAttribute('aria-label', scoreTitle);
      if (annotatedPly != null && binding && binding.annotatedPly === annotatedPly) {
        restoreAnnotatedHighlight();
      } else {
        hideCaptureTip();
      }
      return;
    }

    if (refs.white.labelText) refs.white.labelText.textContent = t('whiteCaptured');
    if (refs.black.labelText) refs.black.labelText.textContent = t('blackCaptured');

    refs.status.textContent = localizeLead(result);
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
    if (refs.legendLatestText) refs.legendLatestText.textContent = t('legendLatest');
    if (showAdvantageLegend) {
      refs.legendAdvantageText.textContent =
        advantage.relation === 'player'
          ? t('legendLead')
          : advantage.relation === 'enemy'
            ? t('legendRed')
            : t('legendOutline');
    }
    if (annotatedPly != null && binding && binding.annotatedPly === annotatedPly) {
      restoreAnnotatedHighlight();
    } else {
      hideCaptureTip();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Captured pieces under player nicknames                              */
  /* ------------------------------------------------------------------ */

  function clearNickRows(target) {
    if (!target || !target.nickState) return;
    for (const item of target.nickState.items || []) {
      try {
        if (item.tray && item.tray.parentNode) item.tray.remove();
        if (item.el) {
          item.el.classList.remove(
            'lcp-has-nick-tray',
            'lcp-has-nick-tray--left',
            'lcp-has-nick-tray--right'
          );
          delete item.el.dataset.lcpNickSide;
        }
      } catch (_error) {
        /* ignore */
      }
    }
    target.nickState = null;
  }

  function collectNickTargets(target, playerColor, flags) {
    const elements = [];
    const seen = new Set();
    const pushElement = (el, side, region) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (el.closest('.lcp-panel') || el.closest('.lcp-nick-tray')) return;
      try {
        if (el.getClientRects().length === 0) return;
      } catch (_error) {
        /* keep element in non-layout environments */
      }
      elements.push({ el: el, side: side, region: region });
    };

    if (flags.rightNames) {
      const scope = target.kind === 'round' ? target.host : target.main || target.host;
      if (scope) {
        const selector = [
          '.ruser-top',
          '.ruser-bottom',
          '.ruser',
          '.study__player-top',
          '.study__player-bot',
          '.study__player-bottom',
          '.relay-board-player-top',
          '.relay-board-player-bot',
          '.relay-board-player-bottom'
        ].join(', ');
        for (const el of scope.querySelectorAll(selector)) {
          if (el.closest('.lcp-panel') || el.closest('.lcp-nick-tray')) continue;
          try {
            if (el.getClientRects().length === 0) continue;
          } catch (_error) {
            /* keep element in non-layout environments */
          }
          const className = ' ' + String(el.className || '') + ' ';
          let isTop;
          if (/\btop\b|[-_]top\b/.test(className)) isTop = true;
          else if (/\bbottom\b|\bbot\b|[-_](?:bottom|bot)\b/.test(className)) isTop = false;
          else {
            try {
              const rect = el.getBoundingClientRect();
              const boardRect = target.board.getBoundingClientRect();
              isTop = rect.top + rect.height / 2 < boardRect.top + boardRect.height / 2;
            } catch (_error) {
              isTop = false;
            }
          }
          const bottomColor = playerColor === 'black' ? 'black' : 'white';
          const topColor = bottomColor === 'white' ? 'black' : 'white';
          let side = isTop ? topColor : bottomColor;
          const explicit = el.querySelector('.relay-player-white, .relay-player-black');
          if (explicit) {
            side = explicit.classList.contains('relay-player-white') ? 'white' : 'black';
          }
          pushElement(el, side, 'right');
        }
      }
    }

    if (flags.leftNames) {
      const leftScope = document;
      if (leftScope) {
        const leftSelector = [
          '.game__meta__players .player',
          '.game__meta .player',
          '.analyse__players .player'
        ].join(', ');
        for (const el of leftScope.querySelectorAll(leftSelector)) {
          if (el.closest('.lcp-panel') || el.closest('.lcp-nick-tray')) continue;
          try {
            if (el.getClientRects().length === 0) continue;
          } catch (_error) {
            /* keep element in non-layout environments */
          }
          const tokens = String(el.className || '').split(/\s+/);
          let side = null;
          if (tokens.includes('white')) side = 'white';
          else if (tokens.includes('black')) side = 'black';
          if (!side) {
            const firstLink = el.querySelector('.user-link');
            if (firstLink && firstLink.classList.contains('white')) side = 'white';
            else if (firstLink && firstLink.classList.contains('black')) side = 'black';
          }
          if (!side) continue;
          pushElement(el, side, 'left');
        }
      }
    }
    return elements;
  }

  function renderNickRows(target, result, display, playerColor) {
    const flags = capturePositionFlags(settings.capturePosition);
    const active = flags.rightNames || flags.leftNames;
    if (!active) {
      clearNickRows(target);
      if (target.panel) {
        target.panel.hidden = false;
        target.panel.classList.remove('lcp-panel--trigger-only');
      }
      return;
    }
    const targets = collectNickTargets(target, playerColor, flags);
    // If this page has no player-name blocks (for example a puzzle), keep the
    // regular right-side tray visible instead of hiding all captures. When
    // the right tray is off but nickname rows are active, leave a small
    // trigger button so the settings menu stays reachable.
    if (target.panel) {
      target.panel.hidden = false;
      const triggerOnly = !flags.rightTray && targets.length > 0;
      target.panel.classList.toggle('lcp-panel--trigger-only', triggerOnly);
    }
    const lang = I18n ? I18n.getLanguage() : 'en';
    const targetKeys = targets.map((item) => item.region + ':' + item.side).join('|');
    const signature = JSON.stringify([
      settings.capturePosition,
      settings.highlightSurplus,
      settings.pieceOrder,
      settings.schematicPieces,
      settings.newestOnRight,
      settings.alignLeft,
      settings.showScores,
      settings.nickScoreStyle,
      settings.compactMode,
      playerColor,
      lang,
      display.rows,
      result && result.leader,
      targetKeys
    ]);
    if (
      target.nickState &&
      target.nickState.signature === signature &&
      target.nickState.items.every(
        (item) => item.el.isConnected && item.tray.isConnected && item.el.contains(item.tray)
      )
    ) {
      return;
    }
    clearNickRows(target);
    const items = [];
    const options = {
      highlightSurplus: settings.highlightSurplus,
      pieceOrder: settings.pieceOrder
    };
    const advantage = Logic.advantageFor(result, playerColor);
    for (const info of targets) {
      const pieces = display.rows[info.side] || [];
      if (!pieces.length) continue;
      const tray = makeElement('div', 'lcp-nick-tray lcp-nick-tray--' + info.side + ' lcp-nick-tray--' + info.region);
      tray.dataset.lcpUi = 'true';
      tray.dataset.side = info.side;
      tray.dataset.region = info.region;
      tray.dataset.advantage = advantage.relation;
      tray.classList.toggle('lcp-has-surplus', !!(settings.highlightSurplus && result.hasSurplus));
      tray.classList.toggle('lcp-dim-matched', !!settings.dimMatched);
      tray.style.setProperty('--lcp-dim-opacity', String(currentDimOpacity()));
      tray.setAttribute('role', 'list');
      tray.setAttribute('aria-label', t(info.side === 'white' ? 'whiteCaptured' : 'blackCaptured'));
      tray.append(buildPiecesFragment(info.side, pieces, null, options));
      if (result && settings.nickScoreStyle !== 'none') {
        const diff = info.side === 'white' ? result.diff : -result.diff;
        if (diff > 0) {
          const score = makeElement(
            'span',
            'lcp-nick-score' +
              (settings.nickScoreStyle === 'colored' ? ' lcp-nick-score--colored' : ''),
            '+' + diff
          );
          score.dataset.style = settings.nickScoreStyle;
          tray.append(score);
        }
      }
      tray.addEventListener('mouseover', handlePanelHover);
      tray.addEventListener('mouseleave', handlePanelLeave);
      tray.addEventListener('click', handlePanelClick);
      info.el.append(tray);
      info.el.classList.add('lcp-has-nick-tray');
      info.el.classList.add('lcp-has-nick-tray--' + info.region);
      info.el.dataset.lcpNickSide = info.side;
      items.push({ el: info.el, tray: tray, side: info.side, region: info.region });
    }
    target.nickState = { signature: signature, items: items };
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
      settings.showScores,
      settings.nickScoreStyle,
      settings.showLegend,
      settings.useLichessPieces,
      settings.schematicPieces,
      settings.topMatchesBoard,
      settings.compactDot,
      settings.hoverColor,
      settings.capturePosition,
      settings.pieceOrder,
      I18n ? I18n.getLanguage() : 'en',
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
      if (signature === target.lastSignature) {
        if (target.lastResult && target.lastDisplay) {
          renderNickRows(target, target.lastResult, target.lastDisplay, target.lastPlayerColor);
        }
        return;
      }

      const result = Logic.computeCaptures({ initial: initial, current: current, promoted: promoted });
      const display = Logic.buildCaptureRows(result, replay.ok ? replay.captures : null, {
        newestOnRight: settings.newestOnRight,
        pieceOrder: settings.pieceOrder
      });
      target.captureDetailsByPly = new Map();
      if (replay.ok && Array.isArray(replay.captureDetails)) {
        for (const detail of replay.captureDetails) {
          target.captureDetailsByPly.set(detail.ply, detail);
        }
      }
      target.moveElements = readMoveElements(target);
      updatePanel(target.panel, result, display, target.lastTotals, playerColor);
      target.lastResult = result;
      target.lastDisplay = display;
      target.lastPlayerColor = playerColor;
      renderNickRows(target, result, display, playerColor);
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
    clearNickRows(binding);
    hideCaptureTip();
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
      annotatedPly: null,
      nickState: null,
      lastResult: null,
      lastDisplay: null,
      lastPlayerColor: null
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

  function syncLanguage() {
    if (!I18n) return false;
    const raw = I18n.detectDocumentLang();
    const before = I18n.getLanguage();
    const next = I18n.setLanguage(raw);
    if (lastStoredLang !== raw) {
      I18n.storeDetectedLang(raw || 'en');
      lastStoredLang = raw;
    }
    if (next !== before) {
      if (binding) {
        binding.lastSignature = null;
        if (binding.panel) binding.panel._lcp = null;
      }
      return true;
    }
    return false;
  }

  function reconcile() {
    if (!running) return;
    syncLanguage();
    if (Elo) scheduleEloScan();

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
    if (syncLanguage()) {
      /* language change may have invalidated static panel labels */
    }
    const enabled = !!settings.enabled;
    const hasPanel = !!(binding && binding.panel && binding.panel.isConnected);
    const scheme = detectLichessTheme();
    const fit = settings.colorScheme === 'lichess';
    const hoverColors = Settings.HOVER_COLORS || ['red', 'purple', 'blue', 'green'];
    for (const color of hoverColors) {
      root.classList.toggle('lcp-hover-' + color, settings.hoverColor === color);
    }
    root.classList.toggle('lcp-enabled', enabled);
    root.classList.toggle('lcp-hide-native', enabled && settings.hideNative);
    root.classList.toggle('lcp-show-native', enabled && !settings.hideNative);
    root.classList.toggle(
      'lcp-schematic-pieces',
      !!(settings.schematicPieces && Schematic)
    );
    root.classList.toggle('lcp-show-elo', !!(enabled && settings.eloMode !== 'none'));
    root.classList.toggle(
      'lcp-classic-pieces',
      !settings.schematicPieces && (!settings.useLichessPieces || !pieceVarsPresent())
    );
    root.classList.toggle('lcp-active', enabled && hasPanel);
    root.classList.toggle('lcp-color-classic', !fit);
    root.classList.toggle('lcp-color-lichess', fit);
    root.classList.toggle('lcp-scheme-dark', scheme === 'dark');
    root.classList.toggle('lcp-scheme-light', scheme === 'light');
    root.classList.toggle('lcp-auto-width', !!settings.autoWidth);
    const hoverFlood = document.querySelector('#lcp-outline-hover feFlood');
    if (hoverFlood) {
      const hoverColor = getComputedStyle(root).getPropertyValue('--lcp-hover').trim();
      if (hoverColor) hoverFlood.setAttribute('flood-color', hoverColor);
    }
    root.classList.toggle('lcp-position-right', settings.capturePosition === 'right');
    root.classList.toggle('lcp-position-names', settings.capturePosition === 'names');
    root.classList.toggle('lcp-position-both', settings.capturePosition === 'both');
  }

  function start() {
    if (running) return;
    running = true;
    if (!docObserver) {
      docObserver = new MutationObserver(() => {
        if (!running) return;
        if (Elo && settings.eloMode !== 'none') scheduleEloScan();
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
      attributeFilter: ['class', 'data-theme', 'data-color-scheme', 'lang']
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
    if (eloScanFrame) {
      cancelAnimationFrame(eloScanFrame);
      eloScanFrame = 0;
    }
    if (Elo) clearEloDecorations();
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
    syncLanguage();
    applyRootClasses();
    if (Elo) {
      if (settings.enabled && settings.eloMode !== 'none') scheduleEloScan();
      else clearEloDecorations();
    }
    if (!settings.enabled) {
      stop();
      return;
    }
    if (!running) start();
    else {
      refreshDimVisuals();
      if (binding) scheduleRender();
    }
    scheduleReconcile();
  }

  function boot() {
    if (started) return;
    started = true;
    syncLanguage();
    Settings.subscribe((next) => setSettings(next));
    if (Elo && typeof Elo.loadStoredProfile === 'function') {
      Elo.loadStoredProfile()
        .then((profile) => {
          if (!profile || !profile.username) return;
          eloStoredProfile = profile;
          setEloPrimaryProfile(profile.username, profile, { persist: false });
          if (running) scheduleEloScan();
        })
        .catch(() => {});
    }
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
