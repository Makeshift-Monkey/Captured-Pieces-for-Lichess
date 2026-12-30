/*
 * Shared settings defaults + storage adapter for popup and content script.
 * Uses chrome.storage.sync when available, with a localStorage fallback so the
 * extension can also be exercised outside an extension environment.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.LCPSettings = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const STORAGE_KEY = 'lcpSettingsV1';
  const COLOR_SCHEMES = Object.freeze(['classic', 'lichess']);
  const HOVER_COLORS = Object.freeze(['red', 'purple', 'blue', 'green']);
  const CAPTURE_POSITIONS = Object.freeze([
    'right',
    'names',
    'both',
    'left',
    'rightLeft',
    'namesLeft',
    'all'
  ]);
  const PIECE_ORDERS = Object.freeze(['chronological', 'chesscom']);
  const NICK_SCORE_STYLES = Object.freeze(['none', 'minimal', 'colored']);
  const ELO_MODES = Object.freeze([
    'none',
    'recent',
    'ultraBullet',
    'bullet',
    'blitz',
    'rapid',
    'classical',
    'correspondence',
    'chess960',
    'crazyhouse',
    'antichess',
    'atomic',
    'horde',
    'kingOfTheHill',
    'racingKings',
    'threeCheck'
  ]);

  const DEFAULTS = Object.freeze({
    enabled: true,
    hideNative: true,
    compactMode: true,
    newestOnRight: true,
    alignLeft: true,
    autoWidth: true,
    colorScheme: 'lichess',
    highlightSurplus: true,
    dimMatched: false,
    dimStrength: 60,
    showScores: true,
    nickScoreStyle: 'minimal',
    showLegend: true,
    useLichessPieces: true,
    schematicPieces: false,
    topMatchesBoard: true,
    compactDot: false,
    hoverColor: 'purple',
    capturePosition: 'right',
    pieceOrder: 'chronological',
    eloMode: 'none'
  });

  const KEYS = Object.keys(DEFAULTS);

  function normalizeNumber(value, fallback, min, max) {
    const number = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, Math.round(number)));
  }

  function normalize(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const result = {};
    for (const key of KEYS) {
      if (key === 'colorScheme') {
        result[key] = COLOR_SCHEMES.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'compactDot') {
        // Boolean toggle: dots are shown to the left of compact rows or not.
        // Legacy string values ('left' / 'inside') migrate to the enabled state.
        result[key] =
          typeof source[key] === 'boolean'
            ? source[key]
            : source[key] === 'left' || source[key] === 'inside';
      } else if (key === 'hoverColor') {
        result[key] = HOVER_COLORS.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'capturePosition') {
        result[key] = CAPTURE_POSITIONS.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'pieceOrder') {
        result[key] = PIECE_ORDERS.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'nickScoreStyle') {
        result[key] = NICK_SCORE_STYLES.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'eloMode') {
        result[key] = ELO_MODES.includes(source[key]) ? source[key] : DEFAULTS[key];
      } else if (key === 'dimStrength') {
        result[key] = normalizeNumber(source[key], DEFAULTS[key], 0, 100);
      } else {
        result[key] = typeof source[key] === 'boolean' ? source[key] : DEFAULTS[key];
      }
    }
    return result;
  }

  function cloneDefaults() {
    return normalize(DEFAULTS);
  }

  /**
   * Visibility of a matched capture at the given slider value. The slider is
   * inverted: the left end (0) is nearly invisible and the right end (100) is
   * fully visible.
   */
  function dimOpacity(value) {
    const strength = normalizeNumber(value, DEFAULTS.dimStrength, 0, 100);
    return 0.04 + (strength / 100) * 0.96;
  }

  function hasChromeStorage() {
    try {
      return (
        typeof chrome !== 'undefined' &&
        !!chrome.storage &&
        !!chrome.storage.sync &&
        typeof chrome.storage.sync.get === 'function'
      );
    } catch (_error) {
      return false;
    }
  }

  async function load() {
    try {
      if (hasChromeStorage()) {
        const stored = await chrome.storage.sync.get(STORAGE_KEY);
        return normalize(stored && stored[STORAGE_KEY]);
      }
      const raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      return normalize(raw ? JSON.parse(raw) : null);
    } catch (_error) {
      return cloneDefaults();
    }
  }

  async function save(settings) {
    const normalized = normalize(settings);
    try {
      if (hasChromeStorage()) {
        await chrome.storage.sync.set({ [STORAGE_KEY]: normalized });
      } else if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      }
    } catch (_error) {
      // Settings are a convenience; never break the page over storage errors.
    }
    return normalized;
  }

  /**
   * Subscribe to settings changes from other extension contexts (popup -> tab).
   * Returns an unsubscribe function.
   */
  function subscribe(callback) {
    if (hasChromeStorage() && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== 'sync' || !changes || !changes[STORAGE_KEY]) return;
        callback(normalize(changes[STORAGE_KEY].newValue));
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }

    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;
      try {
        callback(normalize(event.newValue ? JSON.parse(event.newValue) : null));
      } catch (_error) {
        callback(cloneDefaults());
      }
    };
    root.addEventListener('storage', onStorage);
    return () => root.removeEventListener('storage', onStorage);
  }

  return Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    COLOR_SCHEMES: COLOR_SCHEMES,
    HOVER_COLORS: HOVER_COLORS,
    CAPTURE_POSITIONS: CAPTURE_POSITIONS,
    PIECE_ORDERS: PIECE_ORDERS,
    NICK_SCORE_STYLES: NICK_SCORE_STYLES,
    ELO_MODES: ELO_MODES,
    DEFAULTS: DEFAULTS,
    normalize: normalize,
    cloneDefaults: cloneDefaults,
    dimOpacity: dimOpacity,
    load: load,
    save: save,
    subscribe: subscribe
  });
});
