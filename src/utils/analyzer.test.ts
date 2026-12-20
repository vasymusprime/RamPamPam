import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureSnapshot,
  colorFor,
  compareSnapshots,
  computeExtensionStats,
  findDuplicateGroups,
  findTopFiles,
  formatReportPage,
  human,
  searchNodes,
  squarify,
  walkNodes,
} from './analyzer';
import { buildArchiveTree, buildWorkstationTree } from '../data/sampleFs';

test('human() formats bytes cleanly across B, KB, MB, GB', () => {
  assert.equal(human(0), '0 B');
  assert.equal(human(512), '512 B');
  assert.equal(human(1024), '1.00 KB');
  assert.equal(human(1024 * 1024 * 2.5), '2.50 MB');
  assert.equal(human(1024 ** 3 * 12), '12.00 GB');
});

test('squarify() preserves total bounding area with non-overlapping positive rectangles', () => {
  const root = buildWorkstationTree();
  const kids = (root.children || []).filter((c) => c.size > 0);
  const W = 600;
  const H = 400;
  const items = kids.map((node) => ({ node, area: (node.size / root.size) * W * H }));
  const rects = squarify(items, 0, 0, W, H);

  assert.equal(rects.length, kids.length);
  const totalArea = rects.reduce((acc, r) => acc + r.w * r.h, 0);
  assert.ok(Math.abs(totalArea - W * H) < 0.01, `Expected area ${W * H}, got ${totalArea}`);
  for (const r of rects) {
    assert.ok(r.w > 0 && r.h > 0);
    assert.ok(r.x >= -0.001 && r.y >= -0.001);
    assert.ok(r.x + r.w <= W + 0.01 && r.y + r.h <= H + 0.01);
  }
});

test('findDuplicateGroups() identifies exact duplicate groups and reclaimable space', () => {
  const root = buildWorkstationTree();
  const groups = findDuplicateGroups(root, 1);
  assert.equal(groups.length, 3);
  const llama = groups.find((g) => g.name === 'llama-3.1-8b-q8.gguf');
  assert.ok(llama, 'Expected llama-3.1-8b-q8.gguf duplicate group');
  assert.equal(llama.nodes.length, 3);
  assert.equal(llama.reclaimable, llama.unitSize * 2);

  // Archives containing '!/' must be skipped by duplicate finder, matching RAM_226ca14a.py
  const archive = buildArchiveTree();
  assert.equal(findDuplicateGroups(archive, 1).length, 0);
});

test('searchNodes() supports substring, regex, invalid regex error, and min MB filtering', () => {
  const root = buildWorkstationTree();
  const sub = searchNodes(root, '.gguf', false, 100);
  assert.equal(sub.error, null);
  assert.ok(sub.hits.length >= 4);
  assert.ok(sub.hits.every((h) => h.path.toLowerCase().includes('.gguf')));

  const reRes = searchNodes(root, 'llama.*q[48]\\.gguf$', true, 1000);
  assert.equal(reRes.error, null);
  assert.equal(reRes.hits.length, 4);

  const badRe = searchNodes(root, '[unclosed', true, 0);
  assert.ok(badRe.error !== null);
  assert.equal(badRe.hits.length, 0);
});

test('compareSnapshots() detects added, changed, and removed files accurately', () => {
  const before = buildWorkstationTree(false);
  const snap = captureSnapshot(before, '2026-12-20 12:00:00');
  const after = buildWorkstationTree(true);
  const diff = compareSnapshots(snap, after);

  assert.equal(diff.added, 1);
  assert.equal(diff.changed, 1);
  assert.equal(diff.removed, 1);
  assert.ok(diff.netDelta > 0);
  assert.ok(diff.topChanges.some((c) => c.tag === 'added' && c.path.includes('qwen2.5-coder-7b-q8.gguf')));
  assert.ok(diff.topChanges.some((c) => c.tag === 'removed' && c.path.includes('old_installer.msi')));
});

test('formatReportPage() outputs valid CSV, JSON, and HTML table previews', () => {
  const root = buildWorkstationTree();
  const rows = walkNodes(root).slice(0, 5);

  const csv = formatReportPage('csv', rows);
  assert.ok(csv.startsWith('path,dir,size_bytes,allocated,files,mtime\n'));

  const parsedJson = JSON.parse(formatReportPage('json', rows));
  assert.equal(parsedJson.length, 5);

  const html = formatReportPage('html', rows);
  assert.ok(html.startsWith('<table>') && html.endsWith('</table>'));
});

test('computeExtensionStats() and findTopFiles() aggregate and rank accurately', () => {
  const root = buildWorkstationTree();
  const top = findTopFiles(root, 5);
  assert.equal(top.length, 5);
  assert.equal(top[0].name, 'llama-3.1-70b-q4.gguf');

  const exts = computeExtensionStats(root);
  assert.ok(exts.length > 5);
  assert.equal(exts[0].ext, '.gguf');
  assert.equal(colorFor({ isDir: false, name: 'a.gguf', ext: '.gguf' }), '#ec4899');
});
