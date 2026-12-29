'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Schematic = require('../src/schematic.js');

test('schematic icons have a body fill and a line-art layer', () => {
  for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen']) {
    const svg = Schematic.svg(role);
    assert.match(svg, /^<svg class="lcp-piece__schematic"/);
    assert.match(svg, /class="lcp-piece__schematic-body"/);
    assert.match(svg, /class="lcp-piece__schematic-line/);
    assert.equal((svg.match(/<path/g) || []).length, 2);
    assert.match(svg, /<\/svg>$/);
  }
  assert.match(Schematic.svg('pawn'), /lcp-piece__schematic-line--stroke/);
  assert.match(Schematic.svg('unknown'), /lcp-piece__schematic-body/);
});

test('outline filters use constant-radius multi-direction dilation', () => {
  const markup = Schematic.outlineFilters();
  for (const [name, color] of [
    ['player', '#ffc247'],
    ['enemy', '#ff6b3d'],
    ['even', '#b7cde4']
  ]) {
    assert.match(markup, new RegExp(`<filter id="lcp-outline-${name}"`));
    assert.match(markup, new RegExp(`flood-color="${color}"`));
  }
  assert.equal((markup.match(/<filter /g) || []).length, 3);
  assert.equal((markup.match(/<feOffset /g) || []).length, 48);
  assert.doesNotMatch(markup, /<feGaussianBlur/);
  const radii = [...markup.matchAll(/<feOffset[^>]*dx="([^"]+)" dy="([^"]+)"/g)].map((match) =>
    Math.hypot(Number(match[1]), Number(match[2]))
  );
  assert.ok(radii.every((radius) => Math.abs(radius - 1.4) < 0.01), 'every outline offset sits on the same radius');
});
