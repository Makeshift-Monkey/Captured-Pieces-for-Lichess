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
    ['even', '#b7cde4'],
    ['hover', '#b56cff']
  ]) {
    assert.match(markup, new RegExp(`<filter id="lcp-outline-${name}"`));
    assert.match(markup, new RegExp(`flood-color="${color}"`));
  }
  assert.equal((markup.match(/<filter /g) || []).length, 4);
  assert.equal((markup.match(/<feOffset /g) || []).length, 64);
  assert.doesNotMatch(markup, /<feGaussianBlur/);
  const filterBlocks = markup.split('<filter ').slice(1);
  for (const block of filterBlocks) {
    const radii = [...block.matchAll(/<feOffset[^>]*dx="([^"]+)" dy="([^"]+)"/g)].map((match) =>
      Math.hypot(Number(match[1]), Number(match[2]))
    );
    const expected = block.startsWith('id="lcp-outline-hover"') ? 1.1 : 1.4;
    assert.ok(
      radii.every((radius) => Math.abs(radius - expected) < 0.01),
      'every outline offset is sampled on the same radius'
    );
  }
});
