'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { walk, compare } = require('../drift-check.js');

function tree(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-'));
  for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); }
  return d;
}

test('same files: no drift', () => {
  const a = walk(tree({ 'live.js': 'x', 'package.json': '{}' })), b = walk(tree({ 'live.js': 'x', 'package.json': '{}' }));
  assert.deepStrictEqual(compare(a, b), { changed: [], missing: [], extra: [], config: [] });
});
test('line endings do not count as a change (Windows vs Linux)', () => {
  assert.deepStrictEqual(compare(walk(tree({ 'a.js': 'l1\r\nl2\r\n' })), walk(tree({ 'a.js': 'l1\nl2\n' }))).changed, []);
});
test('changed, missing and extra code files are found', () => {
  const r = compare(walk(tree({ 'a.js': '1', 'b.js': '1' })), walk(tree({ 'a.js': '2', 'c.js': '1' })));
  assert.deepStrictEqual([r.changed, r.missing, r.extra], [['a.js'], ['b.js'], ['c.js']]);
});
test('a different bot-config.json is reported as config, not as code', () => {
  const r = compare(walk(tree({ 'bot-config.json': '{"riskPct":0.005}' })), walk(tree({ 'bot-config.json': '{"riskPct":0.025}' })));
  assert.deepStrictEqual([r.changed, r.config], [[], ['bot-config.json']]);
});
test('secrets, state, journal and node_modules are never read', () => {
  const w = walk(tree({ '.env': 'S', 'mexc-keys.json': 'S', 'state/x.js': 'S', 'journal/y.js': 'S', 'node_modules/z.js': 'S', 'live.js': 'ok' }));
  assert.deepStrictEqual(Object.keys(w), ['live.js']);
});
