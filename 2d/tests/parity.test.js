import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { checkStandalone } from '../scripts/build-standalone.js';
import { runComparison } from '../js/comparison.js';

test('the checked-in standalone is exactly generated from the modular sources', async () => {
  assert.equal(await checkStandalone(), true, 'Run npm run build to sync the standalone edition');
  const html = readFileSync(new URL('../../metromind-2d.html', import.meta.url), 'utf8');
  assert.equal(/<script[^>]+src=/.test(html), false, 'the standalone script must be embedded');
  assert.equal(/href="css\/styles.css"/.test(html), false, 'the standalone CSS must be embedded');
  assert.equal(/type="module"/.test(html), false, 'file:// use must not require module loading');
});

test('all entry points restore the saved theme before the first stylesheet or app markup', () => {
  const entries = [
    ['../../index.html', '../../theme.js'],
    ['../index.html', '../js/theme.js'],
    ['../../3d/index.html', '../../3d/js/theme.js'],
    ['../../metromind-2d.html', null],
    ['../../metromind-3d.html', null]
  ];
  for (const [entry, source] of entries) {
    const html = readFileSync(new URL(entry, import.meta.url), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    const firstScript = head.match(/<script\b[^>]*>([\s\S]*?)<\/script>/);
    assert.ok(firstScript, entry);
    const faviconLink = head.search(/<link\b[^>]*rel="icon"/);
    assert.ok(faviconLink >= 0 && faviconLink < firstScript.index, entry);
    const firstStyle = head.search(/<style\b|<link\b[^>]*rel="stylesheet"/);
    assert.ok(firstStyle > firstScript.index, entry);
    assert.doesNotMatch(firstScript[0], /\b(?:async|defer)\b[^>]*>/);
    const script = source ? readFileSync(new URL(source, import.meta.url), 'utf8') : firstScript[1];
    for (const [saved, dark, expectedTheme, expectedBg, expectedAccent] of [
      ['paper', false, 'paper', '#F7F1E6', '#925223'],
      ['black', false, 'black', '#050608', '#79D6F6'],
      ['system', true, 'blue-hour', '#0B111C', '#A7C7FF'],
      [null, true, 'light', '#F1F5FA', '#2457A5']
    ]) {
      const attributes = {};
      const values = {};
      const icon = {};
      const root = { setAttribute: (name, value) => { attributes[name] = value; }, style: { setProperty: (name, value) => { values[name] = value; } } };
      runInNewContext(script, {
        document: { documentElement: root, querySelector: selector => selector === 'link[rel="icon"]' ? { setAttribute: (name, value) => { icon[name] = value; } } : null },
        localStorage: { getItem: () => saved },
        matchMedia: () => ({ matches: dark, addEventListener() {} })
      });
      assert.equal(attributes['data-theme'], expectedTheme, entry);
      assert.equal(root.style.backgroundColor, expectedBg, entry);
      assert.equal(values['--mm-bg'], expectedBg, entry);
      assert.equal(root.style.colorScheme, attributes['data-theme-mode'], entry);
      const svg = decodeURIComponent(icon.href);
      assert.ok(svg.includes(`fill="${expectedBg}"`) && svg.includes(`fill="${expectedAccent}"`), entry);
    }
  }
});

test('dashboard starts with themed loading previews and reserves images for fallback', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const preview of ['city', 'grid']) {
    const image = html.match(new RegExp(`<img[^>]*id="${preview}-snapshot"[^>]*>`))[0];
    assert.match(image, /\sdata-src=/);
    assert.match(image, /\shidden(?:\s|>)/);
    assert.doesNotMatch(image, /\ssrc=/);
    const loader = html.match(new RegExp(`<div[^>]*id="${preview}-loading"[^>]*>`))[0];
    assert.match(loader, /role="status"/);
    assert.doesNotMatch(loader, /\shidden(?:\s|>)/);
  }
});

test('both shipped entry points produce identical results through the same user interactions', () => {
  const runner = fileURLToPath(new URL('./helpers/edition-runner.js', import.meta.url));
  const results = ['modular', 'standalone'].map(edition => {
    const result = spawnSync(process.execPath, [runner, edition], { encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
    assert.equal(result.status, 0, `${edition}: ${result.stderr || result.error || ''}`);
    return JSON.parse(result.stdout);
  });
  assert.deepEqual(results[0], results[1]);
});

test('comparison preserves the editor map, includes D* Lite, and handles diagonal JPS', () => {
  const grid = Array.from({ length: 10 }, () => Array(10).fill(0));
  const terrain = grid.map(row => row.map(() => 0));
  grid[0][0] = 2; grid[9][9] = 3; grid[3][4] = 1; terrain[2][2] = 7;
  const before = structuredClone({ grid, terrain });
  const results = runComparison({ grid, terrain, start: { r: 0, c: 0 }, goal: { r: 9, c: 9 }, allowDiagonals: true });
  assert.equal(results.length, 9);
  assert.equal(results.find(r => r.algo === 'jps').skipped, true);
  // Existing static algorithms store rounded costs; D* Lite retains exact costs for repairs.
  assert.equal(Math.round(results.find(r => r.algo === 'dstarlite').cost), results.find(r => r.algo === 'dijkstra').cost);
  assert.deepEqual({ grid, terrain }, before);
});
