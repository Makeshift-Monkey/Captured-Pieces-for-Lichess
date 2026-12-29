'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Schematic = require('../src/schematic.js');

test('schematic icons exist for every capturable piece role', () => {
  for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen']) {
    const svg = Schematic.svg(role);
    assert.match(svg, /^<svg class="lcp-piece__schematic"/);
    assert.match(svg, /<path|<circle/);
    assert.match(svg, /<\/svg>$/);
  }
  assert.match(Schematic.svg('pawn'), /<path/);
  assert.match(Schematic.svg('unknown'), /<path/);
});
