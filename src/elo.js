/*
 * Player Elo helpers shared by the content script and the popup.
 *
 * Ratings come from Lichess's public user/game endpoints on the same origin.
 * The module is pure apart from optional storage helpers so it can be unit
 * tested without a browser.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.LCPElo = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const PROFILE_STORAGE_KEY = 'lcpEloProfileV1';

  const MODES = Object.freeze([
    { key: 'ultraBullet', short: '0.5+0', name: 'Ultra Bullet' },
    { key: 'bullet', short: '1+0', name: 'Bullet' },
    { key: 'blitz', short: '3+2', name: 'Blitz' },
    { key: 'rapid', short: '10+0', name: 'Rapid' },
    { key: 'classical', short: '30+0', name: 'Classical' },
    { key: 'correspondence', short: 'Corr', name: 'Correspondence' },
    { key: 'chess960', short: '960', name: 'Chess960' },
    { key: 'crazyhouse', short: 'Crazy', name: 'Crazyhouse' },
    { key: 'antichess', short: 'Anti', name: 'Antichess' },
    { key: 'atomic', short: 'Atomic', name: 'Atomic' },
    { key: 'horde', short: 'Horde', name: 'Horde' },
    { key: 'kingOfTheHill', short: 'KOTH', name: 'King of the Hill' },
    { key: 'racingKings', short: 'Racing', name: 'Racing Kings' },
    { key: 'threeCheck', short: '3-Check', name: 'Three-check' }
  ]);

  const MODE_KEYS = Object.freeze(MODES.map((mode) => mode.key));
  const ELO_MODES = Object.freeze(['none', 'recent'].concat(MODE_KEYS));
  const MODE_BY_KEY = Object.freeze(
    MODES.reduce((map, mode) => {
      map[mode.key] = mode;
      return map;
    }, {})
  );

  function normalizeMode(value) {
    return ELO_MODES.includes(value) ? value : 'none';
  }

  function modeInfo(key) {
    return MODE_BY_KEY[key] || null;
  }

  /**
   * "1500" for a real rating, "?" when the mode is unrated/absent.
   */
  function ratingText(perf) {
    if (!perf) return '?';
    const games = Number(perf.games);
    if (Number.isFinite(games) && games <= 0) return '?';
    const rating = Number(perf.rating);
    return Number.isFinite(rating) && rating > 0 ? String(Math.round(rating)) : '?';
  }

  /**
   * Recently most-played perf: count perf types among the latest games
   * (newest game wins ties), falling back to the perf with the most games.
   */
  function pickRecentMode(perfs, recentGames) {
    if (Array.isArray(recentGames) && recentGames.length) {
      const counts = new Map();
      let first = null;
      for (const game of recentGames) {
        const key = game && (game.perf || game.speed);
        if (!MODE_KEYS.includes(key)) continue;
        if (!first) first = key;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      if (counts.size) {
        let best = first;
        let bestCount = -1;
        for (const [key, count] of counts.entries()) {
          if (count > bestCount) {
            best = key;
            bestCount = count;
          }
        }
        return best;
      }
    }
    let best = null;
    let bestGames = 0;
    for (const mode of MODES) {
      const games = Number(perfs && perfs[mode.key] && perfs[mode.key].games) || 0;
      if (games > bestGames) {
        best = mode.key;
        bestGames = games;
      }
    }
    return best;
  }

  function buildProfile(user, recentGames) {
    const source = (user && user.perfs) || {};
    const perfs = {};
    for (const mode of MODES) {
      const perf = source[mode.key];
      perfs[mode.key] = perf
        ? {
            games: Number(perf.games) || 0,
            rating: Number(perf.rating) || 0,
            prov: !!perf.prov
          }
        : null;
    }
    return {
      username: (user && (user.username || user.id)) || '',
      perfs: perfs,
      recentMode: pickRecentMode(perfs, recentGames),
      updatedAt: Date.now()
    };
  }

  /**
   * Build a profile from Lichess /api/user/{name}/perf/{mode} responses.
   * Those endpoints are available even when the combined /api/user endpoint
   * is rate-limited (HTTP 429).
   */
  function buildProfileFromPerfStats(username, perfStats, recentGames) {
    const perfs = {};
    for (let index = 0; index < MODES.length; index += 1) {
      const mode = MODES[index];
      let stats = null;
      if (Array.isArray(perfStats)) {
        stats = perfStats[index];
      } else if (perfStats && typeof perfStats === 'object') {
        stats = perfStats[mode.key];
      }
      const perf = stats && (stats.perf || stats);
      if (!perf) {
        perfs[mode.key] = null;
        continue;
      }
      const glicko = perf.glicko || {};
      const games = Number(perf.nb != null ? perf.nb : perf.games) || 0;
      const rating = Number(glicko.rating != null ? glicko.rating : perf.rating);
      perfs[mode.key] = {
        games: games,
        rating: Number.isFinite(rating) ? rating : 0,
        prov: glicko.provisional != null ? !!glicko.provisional : !!perf.prov
      };
    }
    return {
      username: username || '',
      perfs: perfs,
      recentMode: pickRecentMode(perfs, recentGames),
      updatedAt: Date.now()
    };
  }

  function ratingFor(profile, mode) {
    if (mode === 'none') return null;
    if (!profile) return '?';
    if (mode === 'recent') {
      const recent = profile.recentMode;
      if (!recent) return '?';
      return ratingText(profile.perfs && profile.perfs[recent]);
    }
    return ratingText(profile.perfs && profile.perfs[mode]);
  }

  /**
   * Text appended to a player name, e.g. " (695)" or " (?)". Null for "none".
   */
  function displayFor(profile, mode) {
    const rating = ratingFor(profile, mode);
    return rating == null ? null : ' (' + rating + ')';
  }

  function optionLabel(mode, profile, t) {
    const translate = typeof t === 'function' ? t : (key) => key;
    if (mode === 'none') return translate('eloModeNone');
    if (mode === 'recent') {
      const recent = profile && profile.recentMode;
      const prefix = translate('eloModeRecent');
      if (!profile) return prefix;
      if (recent && MODE_BY_KEY[recent]) {
        return prefix + ' ' + MODE_BY_KEY[recent].short + ' (' + ratingFor(profile, mode) + ')';
      }
      return prefix + ' (' + ratingFor(profile, mode) + ')';
    }
    const info = MODE_BY_KEY[mode];
    const short = info ? info.short : mode;
    if (!profile) return short;
    return short + ' (' + ratingFor(profile, mode) + ')';
  }

  function options(profile, t) {
    return ELO_MODES.map((value) => ({ value: value, label: optionLabel(value, profile, t) }));
  }

  async function loadStoredProfile() {
    try {
      if (
        typeof chrome !== 'undefined' &&
        chrome.storage &&
        chrome.storage.local &&
        typeof chrome.storage.local.get === 'function'
      ) {
        const data = await chrome.storage.local.get(PROFILE_STORAGE_KEY);
        const stored = data && data[PROFILE_STORAGE_KEY];
        return stored && typeof stored === 'object' ? stored : null;
      }
      if (root && root.localStorage) {
        const raw = root.localStorage.getItem(PROFILE_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      }
    } catch (_error) {
      /* ignore storage errors */
    }
    return null;
  }

  async function saveStoredProfile(profile) {
    if (!profile) return;
    try {
      if (
        typeof chrome !== 'undefined' &&
        chrome.storage &&
        chrome.storage.local &&
        typeof chrome.storage.local.set === 'function'
      ) {
        await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: profile });
      } else if (root && root.localStorage) {
        root.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      }
    } catch (_error) {
      /* ignore storage errors */
    }
  }

  function subscribeStoredProfile(callback) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== 'local' || !changes || !changes[PROFILE_STORAGE_KEY]) return;
        callback(changes[PROFILE_STORAGE_KEY].newValue || null);
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
    if (root && typeof root.addEventListener === 'function') {
      const onStorage = (event) => {
        if (event.key !== PROFILE_STORAGE_KEY) return;
        try {
          callback(event.newValue ? JSON.parse(event.newValue) : null);
        } catch (_error) {
          callback(null);
        }
      };
      root.addEventListener('storage', onStorage);
      return () => root.removeEventListener('storage', onStorage);
    }
    return () => {};
  }

  return Object.freeze({
    PROFILE_STORAGE_KEY: PROFILE_STORAGE_KEY,
    MODES: MODES,
    MODE_KEYS: MODE_KEYS,
    ELO_MODES: ELO_MODES,
    normalizeMode: normalizeMode,
    modeInfo: modeInfo,
    ratingText: ratingText,
    pickRecentMode: pickRecentMode,
    buildProfile: buildProfile,
    buildProfileFromPerfStats: buildProfileFromPerfStats,
    ratingFor: ratingFor,
    displayFor: displayFor,
    optionLabel: optionLabel,
    options: options,
    loadStoredProfile: loadStoredProfile,
    saveStoredProfile: saveStoredProfile,
    subscribeStoredProfile: subscribeStoredProfile
  });
});
