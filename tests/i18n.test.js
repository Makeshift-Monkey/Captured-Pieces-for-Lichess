'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const I18n = require('../src/i18n.js');

test('language normalisation supports regional codes and falls back to English', () => {
  assert.equal(I18n.normalizeLang('en-US'), 'en');
  assert.equal(I18n.normalizeLang('pt-BR'), 'pt');
  assert.equal(I18n.normalizeLang('zh-CN'), 'zh');
  assert.equal(I18n.normalizeLang('ru'), 'ru');
  assert.equal(I18n.normalizeLang('xx-YY'), 'en');
  assert.equal(I18n.normalizeLang(''), 'en');
  assert.equal(I18n.normalizeLang(null), 'en');
});

test('translations cover major Lichess languages and fall back to English keys', () => {
  for (const lang of ['en', 'ru', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'tr', 'uk', 'cs', 'sv', 'ja', 'zh', 'ko', 'ar', 'hi', 'id', 'vi']) {
    assert.ok(I18n.SUPPORTED.includes(lang), `supports ${lang}`);
    assert.ok(I18n.translate('appName', null, lang), `appName for ${lang}`);
    assert.ok(I18n.translate('legendLatest', null, lang), `legendLatest for ${lang}`);
    assert.ok(I18n.translate('schematicPieces', null, lang), `schematicPieces for ${lang}`);
    assert.ok(I18n.translate('positionAll', null, lang), `positionAll for ${lang}`);
  }
  assert.equal(I18n.translate('statusWhiteLead', { n: 5 }, 'en'), 'White +5');
  assert.equal(I18n.translate('statusWhiteLead', { n: 5 }, 'ru'), 'Белые +5');
  assert.equal(I18n.translate('missingKey', null, 'ru'), 'missingKey');
  assert.equal(I18n.translate('appName', null, 'bogus'), I18n.translate('appName', null, 'en'));
});

test('setLanguage updates active language used by t()', () => {
  const previous = I18n.getLanguage();
  try {
    assert.equal(I18n.setLanguage('de-DE'), 'de');
    assert.equal(I18n.getLanguage(), 'de');
    assert.equal(I18n.t('statusEven'), I18n.translate('statusEven', null, 'de'));
    assert.equal(I18n.setLanguage('unsupported'), 'en');
    assert.equal(I18n.getLanguage(), 'en');
  } finally {
    I18n.setLanguage(previous);
  }
});
