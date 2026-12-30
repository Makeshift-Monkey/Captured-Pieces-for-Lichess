'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Elo = require('../src/elo.js');

const user = {
  username: 'Tester',
  perfs: {
    bullet: { games: 30, rating: 1765, prov: false },
    blitz: { games: 120, rating: 1432, prov: false },
    rapid: { games: 0, rating: 1500, prov: true },
    classical: { games: 4, rating: 1611, prov: true },
    atomic: { games: 8, rating: 1555, prov: false }
  }
};

test('Elo profile extracts ratings, unrated modes and recent mode from latest games', () => {
  const profile = Elo.buildProfile(user, [
    { perf: 'blitz' },
    { perf: 'bullet' },
    { perf: 'blitz' },
    { perf: 'atomic' }
  ]);
  assert.equal(profile.username, 'Tester');
  assert.equal(profile.recentMode, 'blitz');
  assert.equal(Elo.ratingFor(profile, 'blitz'), '1432');
  assert.equal(Elo.ratingFor(profile, 'rapid'), '?');
  assert.equal(Elo.ratingFor(profile, 'chess960'), '?');
  assert.equal(Elo.ratingFor(profile, 'recent'), '1432');
  assert.equal(Elo.ratingFor(profile, 'none'), null);
  assert.equal(Elo.displayFor(profile, 'bullet'), ' (1765)');
  assert.equal(Elo.displayFor(profile, 'rapid'), ' (?)');
  assert.equal(Elo.displayFor(profile, 'none'), null);
});

test('recent mode falls back to most-played perf when game history is unavailable', () => {
  const profile = Elo.buildProfile(user, []);
  assert.equal(profile.recentMode, 'blitz');
  const unrated = Elo.buildProfile({ username: 'New', perfs: {} }, []);
  assert.equal(unrated.recentMode, null);
  assert.equal(Elo.ratingFor(unrated, 'recent'), '?');
  assert.equal(Elo.ratingFor(unrated, 'blitz'), '?');
});

test('Elo profile can be built from per-perf API responses when /api/user is rate-limited', () => {
  const perfs = {
    bullet: { perf: { glicko: { rating: 1765.4 }, nb: 30 } },
    blitz: { perf: { glicko: { rating: 1432.2 }, nb: 120 } },
    rapid: { perf: { glicko: { rating: 1500, provisional: true }, nb: 0 } }
  };
  const profile = Elo.buildProfileFromPerfStats('Tester', perfs, [{ perf: 'bullet' }]);
  assert.equal(profile.username, 'Tester');
  assert.equal(profile.recentMode, 'bullet');
  assert.equal(Elo.ratingFor(profile, 'recent'), '1765');
  assert.equal(Elo.ratingFor(profile, 'blitz'), '1432');
  assert.equal(Elo.ratingFor(profile, 'rapid'), '?');
  assert.equal(Elo.ratingFor(profile, 'classical'), '?');
});

test('Elo dropdown options list none, recent, and every mode with ratings', () => {
  const profile = Elo.buildProfile(user, [{ perf: 'blitz' }]);
  const t = (key) => ({ eloModeNone: 'None', eloModeRecent: 'Recent' }[key] || key);
  const options = Elo.options(profile, t);
  assert.equal(options[0].value, 'none');
  assert.equal(options[0].label, 'None');
  assert.equal(options[1].value, 'recent');
  assert.equal(options[1].label, 'Recent 3+2 (1432)');
  const blitz = options.find((option) => option.value === 'blitz');
  const rapid = options.find((option) => option.value === 'rapid');
  const chess960 = options.find((option) => option.value === 'chess960');
  assert.equal(blitz.label, '3+2 (1432)');
  assert.equal(rapid.label, '10+0 (?)');
  assert.equal(chess960.label, '960 (?)');
  assert.equal(options.length, 16);
  assert.equal(Elo.normalizeMode('bogus'), 'none');
  assert.equal(Elo.normalizeMode('none'), 'none');
  assert.equal(Elo.normalizeMode('recent'), 'recent');
});
