'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Settings = require('../src/settings.js');

function makeLocalStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
}

test('normalize fills defaults, rejects non-booleans and unknown keys', () => {
  assert.deepEqual(Settings.normalize(null), Settings.cloneDefaults());
  assert.deepEqual(Settings.normalize({ enabled: false, hideNative: 'no', bogus: true }), {
    enabled: false,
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
  assert.equal(Settings.normalize({ colorScheme: 'classic' }).colorScheme, 'classic');
  assert.equal(Settings.normalize({ colorScheme: 'neon' }).colorScheme, 'lichess');
  assert.equal(Settings.normalize({ compactDot: true }).compactDot, true);
  assert.equal(Settings.normalize({ compactDot: 'left' }).compactDot, true);
  assert.equal(Settings.normalize({ compactDot: 'inside' }).compactDot, true);
  assert.equal(Settings.normalize({ compactDot: 'none' }).compactDot, false);
  assert.equal(Settings.normalize({ compactDot: 'bogus' }).compactDot, false);
  assert.equal(Settings.normalize({ hoverColor: 'purple' }).hoverColor, 'purple');
  assert.equal(Settings.normalize({ hoverColor: 'blue' }).hoverColor, 'blue');
  assert.equal(Settings.normalize({ hoverColor: 'green' }).hoverColor, 'green');
  assert.equal(Settings.normalize({ hoverColor: 'neon' }).hoverColor, 'purple');
  assert.equal(Settings.normalize({ capturePosition: 'both' }).capturePosition, 'both');
  assert.equal(Settings.normalize({ capturePosition: 'left' }).capturePosition, 'left');
  assert.equal(Settings.normalize({ capturePosition: 'rightLeft' }).capturePosition, 'rightLeft');
  assert.equal(Settings.normalize({ capturePosition: 'namesLeft' }).capturePosition, 'namesLeft');
  assert.equal(Settings.normalize({ capturePosition: 'all' }).capturePosition, 'all');
  assert.equal(Settings.normalize({ capturePosition: 'up' }).capturePosition, 'right');
  assert.equal(Settings.normalize({ schematicPieces: true }).schematicPieces, true);
  assert.equal(Settings.normalize({ eloMode: 'blitz' }).eloMode, 'blitz');
  assert.equal(Settings.normalize({ eloMode: 'none' }).eloMode, 'none');
  assert.equal(Settings.normalize({ eloMode: 'bogus' }).eloMode, 'none');
  assert.equal(Settings.normalize({ pieceOrder: 'chesscom' }).pieceOrder, 'chesscom');
  assert.equal(Settings.normalize({ pieceOrder: 'bogus' }).pieceOrder, 'chronological');
  assert.equal(Settings.normalize({ dimStrength: 175 }).dimStrength, 100);
  assert.equal(Settings.normalize({ dimStrength: -5 }).dimStrength, 0);
  assert.equal(Settings.normalize({ dimStrength: '42' }).dimStrength, 42);
  assert.equal(Settings.normalize({ dimStrength: 'nope' }).dimStrength, 60);
  assert.equal(Settings.normalize({ nickScoreStyle: 'colored' }).nickScoreStyle, 'colored');
  assert.equal(Settings.normalize({ nickScoreStyle: 'none' }).nickScoreStyle, 'none');
  assert.equal(Settings.normalize({ nickScoreStyle: 'bogus' }).nickScoreStyle, 'minimal');
  assert.deepEqual(Settings.normalize({ dimMatched: true, showScores: false }).dimMatched, true);
  assert.deepEqual(Settings.normalize({ dimMatched: true, showScores: false }).showScores, false);
});

test('dimOpacity is inverted and nearly invisible at the minimum', () => {
  assert.ok(Settings.dimOpacity(0) <= 0.05, 'minimum slider value is almost invisible');
  assert.equal(Settings.dimOpacity(100), 1, 'maximum slider value is fully visible');
  assert.ok(Settings.dimOpacity(30) < Settings.dimOpacity(70), 'opacity rises with the slider');
  assert.equal(Settings.dimOpacity(-20), Settings.dimOpacity(0));
  assert.equal(Settings.dimOpacity(200), 1);
});

test('localStorage fallback round-trips settings', async () => {
  globalThis.localStorage = makeLocalStorage();
  delete globalThis.chrome;

  const defaults = await Settings.load();
  assert.deepEqual(defaults, Settings.cloneDefaults());

  const saved = await Settings.save({ enabled: true, dimMatched: true, showLegend: false });
  assert.equal(saved.dimMatched, true);
  assert.equal(saved.showLegend, false);

  const loaded = await Settings.load();
  assert.equal(loaded.dimMatched, true);
  assert.equal(loaded.showLegend, false);
  assert.equal(loaded.highlightSurplus, true);
});

test('corrupt localStorage data falls back to defaults without throwing', async () => {
  globalThis.localStorage = makeLocalStorage({ [Settings.STORAGE_KEY]: '{not json' });
  delete globalThis.chrome;
  const loaded = await Settings.load();
  assert.deepEqual(loaded, Settings.cloneDefaults());
});

test('chrome.storage.sync is preferred, and subscribe receives normalized updates', async () => {
  delete globalThis.localStorage;
  const store = { [Settings.STORAGE_KEY]: { enabled: false, dimMatched: true } };
  const listeners = new Set();

  globalThis.chrome = {
    storage: {
      sync: {
        get: async (key) => ({ [key]: store[key] }),
        set: async (value) => Object.assign(store, value)
      },
      onChanged: {
        addListener: (fn) => listeners.add(fn),
        removeListener: (fn) => listeners.delete(fn)
      }
    }
  };

  try {
    const loaded = await Settings.load();
    assert.equal(loaded.enabled, false);
    assert.equal(loaded.dimMatched, true);
    assert.equal(loaded.hideNative, true);

    await Settings.save({ enabled: true, highlightSurplus: false });
    assert.equal(store[Settings.STORAGE_KEY].enabled, true);
    assert.equal(store[Settings.STORAGE_KEY].highlightSurplus, false);

    let received = null;
    const unsubscribe = Settings.subscribe((next) => {
      received = next;
    });
    assert.equal(listeners.size, 1);
    for (const fn of listeners) {
      fn(
        { [Settings.STORAGE_KEY]: { newValue: { enabled: false, showScores: false } } },
        'sync'
      );
    }
    assert.equal(received.enabled, false);
    assert.equal(received.showScores, false);
    assert.equal(received.hideNative, true);

    unsubscribe();
    assert.equal(listeners.size, 0);
  } finally {
    delete globalThis.chrome;
  }
});
