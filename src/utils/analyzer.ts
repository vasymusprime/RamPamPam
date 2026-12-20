// Core pure logic ported directly from RAM_226ca14a.py for deterministic UI + unit tests

export const PAGE_SIZE = 200;

export const EXT_COLORS: Record<string, string> = {};
const EXT_GROUPS: Array<[string, string, string]> = [
  ['.mp4 .mkv .avi .mov .webm .wmv .flv .m4v', '#a855f7', 'Video'],
  ['.jpg .jpeg .png .gif .webp .bmp .svg .tiff .raw .heic', '#22c55e', 'Images'],
  ['.mp3 .wav .flac .ogg .m4a .aac .opus', '#f59e0b', 'Audio'],
  ['.zip .rar .7z .tar .gz .bz2 .xz .iso .img', '#ef4444', 'Archives'],
  ['.exe .msi .dll .sys .bat .cmd .com', '#eab308', 'Executables'],
  ['.py .js .ts .c .cpp .h .java .rs .go .html .css .json .xml', '#3b82f6', 'Source Code'],
  ['.pdf .doc .docx .xls .xlsx .ppt .pptx .txt .md .odt', '#06b6d4', 'Documents'],
  ['.gguf .bin .safetensors .pt .pth .onnx .ckpt', '#ec4899', 'AI Models'],
  ['.db .sqlite .mdb .log .tmp .cache', '#94a3b8', 'Data & Temp'],
];

for (const [exts, col] of EXT_GROUPS) {
  for (const e of exts.split(' ')) {
    EXT_COLORS[e] = col;
  }
}

export const CATEGORY_LEGEND = EXT_GROUPS.map(([exts, color, label]) => ({
  label,
  color,
  extensions: exts.split(' '),
}));

export const PALETTE = [
  '#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa',
  '#2dd4bf', '#fb923c', '#e879f9', '#a3e635', '#60a5fa', '#f472b6',
];

export interface FsNode {
  id: string;
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  allocated: number;
  files: number;
  folders: number;
  ext: string;
  mtime: number; // unix seconds
  contentHash?: string;
  parentId: string | null;
  children?: FsNode[];
}

export interface TreemapRect {
  node: FsNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtensionStat {
  ext: string;
  size: number;
  count: number;
  pct: number;
  color: string;
}

export interface DuplicateGroup {
  hash: string;
  name: string;
  unitSize: number;
  reclaimable: number;
  nodes: FsNode[];
}

export interface SnapshotDiffEntry {
  path: string;
  delta: number;
  tag: 'added' | 'changed' | 'removed';
}

export interface SnapshotDiffReport {
  rootPath: string;
  capturedAt: string;
  added: number;
  changed: number;
  removed: number;
  netDelta: number;
  topChanges: SnapshotDiffEntry[];
}

export function human(bytes: number): string {
  let n = Number(bytes || 0);
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  for (const u of units) {
    if (Math.abs(n) < 1024 || u === 'PB') {
      if (u === 'B') {
        return `${Math.round(n).toLocaleString('en-US')} ${u}`;
      }
      return `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${u}`;
    }
    n /= 1024;
  }
  return '0 B';
}

export function fmtDate(ts: number): string {
  if (!ts) return '-';
  const d = new Date(ts * 1000);
  if (Number.isNaN(d.getTime())) return '-';
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function colorFor(node: Pick<FsNode, 'isDir' | 'name' | 'ext'>): string {
  if (node.isDir) {
    // Domain-aligned deterministic color for recognizable top folders
    const lower = node.name.toLowerCase();
    if (lower.includes('ai') || lower.includes('model')) return '#ec4899';
    if (lower.includes('media') || lower.includes('video')) return '#a855f7';
    if (lower.includes('backup') || lower.includes('archive')) return '#ef4444';
    if (lower.includes('code') || lower.includes('src') || lower.includes('repo')) return '#3b82f6';
    if (lower.includes('data') || lower.includes('doc')) return '#06b6d4';
    if (lower.includes('cache') || lower.includes('temp') || lower.includes('log')) return '#94a3b8';
    return PALETTE[stableHash(lower) % PALETTE.length];
  }
  if (node.ext && EXT_COLORS[node.ext]) {
    return EXT_COLORS[node.ext];
  }
  return PALETTE[stableHash(node.ext || node.name) % PALETTE.length];
}

export function shade(hexcol: string, factor = 0.62): string {
  const clean = hexcol.replace('#', '');
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function walkNodes(root: FsNode): FsNode[] {
  const out: FsNode[] = [];
  const stack: FsNode[] = [root];
  while (stack.length > 0) {
    const n = stack.pop()!;
    out.push(n);
    if (n.children) {
      for (let i = n.children.length - 1; i >= 0; i--) {
        stack.push(n.children[i]);
      }
    }
  }
  return out;
}

export function aggregateTree(root: FsNode): FsNode {
  const order: FsNode[] = [];
  const stack: FsNode[] = [root];
  while (stack.length > 0) {
    const n = stack.pop()!;
    order.push(n);
    if (n.children) {
      for (const c of n.children) {
        if (c.isDir) stack.push(c);
      }
    }
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const n = order[i];
    if (n.isDir && n.children) {
      n.children.sort((a, b) => b.size - a.size);
      n.size = n.children.reduce((acc, c) => acc + c.size, 0);
      n.allocated = n.children.reduce((acc, c) => acc + c.allocated, 0);
      n.files = n.children.reduce((acc, c) => acc + (c.isDir ? c.files : 1), 0);
      n.folders = n.children.reduce((acc, c) => acc + (c.isDir ? 1 + c.folders : 0), 0);
    }
  }
  return root;
}

export function pctOfParent(node: FsNode, parent: FsNode | null): number {
  if (!parent || !parent.size) return 100.0;
  return (100.0 * node.size) / parent.size;
}

/** Exact balanced-area squarify algorithm from RAM_226ca14a.py */
export function squarify(
  items: Array<{ node: FsNode; area: number }>,
  x: number,
  y: number,
  w: number,
  h: number
): TreemapRect[] {
  if (!items.length || w <= 0 || h <= 0) return [];
  if (items.length === 1) {
    return [{ node: items[0].node, x, y, w, h }];
  }
  const total = items.reduce((acc, it) => acc + it.area, 0);
  if (total <= 0) return [];

  let acc = 0;
  let split = 1;
  for (let i = 0; i < items.length; i++) {
    acc += items[i].area;
    if (acc >= total / 2) {
      split = i + 1;
      break;
    }
  }
  split = Math.max(1, Math.min(items.length - 1, split));
  const aItems = items.slice(0, split);
  const bItems = items.slice(split);
  const aArea = aItems.reduce((sum, it) => sum + it.area, 0);
  const frac = aArea / total;

  if (w >= h) {
    return [
      ...squarify(aItems, x, y, w * frac, h),
      ...squarify(bItems, x + w * frac, y, w * (1 - frac), h),
    ];
  }
  return [
    ...squarify(aItems, x, y, w, h * frac),
    ...squarify(bItems, x, y + h * frac, w, h * (1 - frac)),
  ];
}

export function findTopFiles(root: FsNode, limit = 200): FsNode[] {
  return walkNodes(root)
    .filter((n) => !n.isDir)
    .sort((a, b) => b.size - a.size)
    .slice(0, limit);
}

export function computeExtensionStats(root: FsNode): ExtensionStat[] {
  const map = new Map<string, { size: number; count: number }>();
  for (const n of walkNodes(root)) {
    if (!n.isDir) {
      const key = n.ext || '(no extension)';
      const cur = map.get(key) || { size: 0, count: 0 };
      cur.size += n.size;
      cur.count += 1;
      map.set(key, cur);
    }
  }
  const total = root.size || 1;
  return Array.from(map.entries())
    .sort((a, b) => b[1].size - a[1].size)
    .map(([ext, { size, count }]) => ({
      ext,
      size,
      count,
      pct: (100 * size) / total,
      color: EXT_COLORS[ext] || PALETTE[stableHash(ext) % PALETTE.length],
    }));
}

export function searchNodes(
  root: FsNode,
  query: string,
  useRegex: boolean,
  minMb: number
): { hits: FsNode[]; error: string | null } {
  const minBytes = Math.max(0, minMb) * 1024 * 1024;
  const trimmed = query.trim();
  let regex: RegExp | null = null;
  if (useRegex && trimmed) {
    try {
      regex = new RegExp(trimmed, 'i');
    } catch (err) {
      return { hits: [], error: err instanceof Error ? err.message : 'Invalid regular expression' };
    }
  }
  const needle = trimmed.toLowerCase();
  const hits = walkNodes(root)
    .filter((n) => {
      if (n.size < minBytes) return false;
      if (!trimmed) return true;
      return regex ? regex.test(n.path) : n.path.toLowerCase().includes(needle);
    })
    .sort((a, b) => b.size - a.size);
  return { hits, error: null };
}

export function findDuplicateGroups(root: FsNode, minMb: number): DuplicateGroup[] {
  const minBytes = Math.max(1, Math.floor(minMb * 1024 * 1024));
  const bySize = new Map<number, FsNode[]>();
  for (const n of walkNodes(root)) {
    if (!n.isDir && n.size >= minBytes && !n.path.includes('!/')) {
      const list = bySize.get(n.size) || [];
      list.push(n);
      bySize.set(n.size, list);
    }
  }
  const groups: DuplicateGroup[] = [];
  for (const [, candidates] of bySize) {
    if (candidates.length < 2) continue;
    const byHash = new Map<string, FsNode[]>();
    for (const n of candidates) {
      if (!n.contentHash) continue;
      const list = byHash.get(n.contentHash) || [];
      list.push(n);
      byHash.set(n.contentHash, list);
    }
    for (const [hash, nodes] of byHash) {
      if (nodes.length > 1) {
        groups.push({
          hash,
          name: nodes[0].name,
          unitSize: nodes[0].size,
          reclaimable: nodes[0].size * (nodes.length - 1),
          nodes,
        });
      }
    }
  }
  groups.sort((a, b) => b.reclaimable - a.reclaimable);
  return groups;
}

export function captureSnapshot(root: FsNode, capturedAt: string): { rootPath: string; capturedAt: string; files: Map<string, number> } {
  const files = new Map<string, number>();
  for (const n of walkNodes(root)) {
    if (!n.isDir) {
      files.set(n.path, n.size);
    }
  }
  return { rootPath: root.path, capturedAt, files };
}

export function compareSnapshots(
  snapshot: { rootPath: string; capturedAt: string; files: Map<string, number> },
  currentRoot: FsNode
): SnapshotDiffReport {
  const missing = new Map(snapshot.files);
  let added = 0;
  let changed = 0;
  let netDelta = 0;
  const changes: SnapshotDiffEntry[] = [];

  for (const n of walkNodes(currentRoot)) {
    if (n.isDir) continue;
    const before = missing.get(n.path);
    missing.delete(n.path);
    if (before === n.size) continue;
    const delta = n.size - (before ?? 0);
    netDelta += delta;
    if (before === undefined) {
      added += 1;
      changes.push({ path: n.path, delta, tag: 'added' });
    } else {
      changed += 1;
      changes.push({ path: n.path, delta, tag: 'changed' });
    }
  }
  for (const [path, size] of missing.entries()) {
    netDelta -= size;
    changes.push({ path, delta: -size, tag: 'removed' });
  }
  changes.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  return {
    rootPath: snapshot.rootPath,
    capturedAt: snapshot.capturedAt,
    added,
    changed,
    removed: missing.size,
    netDelta,
    topChanges: changes.slice(0, 80),
  };
}

export function formatReportPage(kind: 'csv' | 'json' | 'html', rows: FsNode[]): string {
  const slice = rows.slice(0, PAGE_SIZE);
  if (kind === 'csv') {
    const header = 'path,dir,size_bytes,allocated,files,mtime';
    const body = slice.map((n) => {
      const escaped = `"${n.path.replace(/"/g, '""')}"`;
      return `${escaped},${n.isDir},${n.size},${n.allocated},${n.files},${n.mtime}`;
    });
    return [header, ...body].join('\n');
  }
  if (kind === 'json') {
    return JSON.stringify(
      slice.map((n) => ({
        path: n.path,
        dir: n.isDir,
        size: n.size,
        allocated: n.allocated,
        files: n.files,
        mtime: n.mtime,
      })),
      null,
      2
    );
  }
  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    '<table>\n' +
    slice
      .map((n) => `  <tr><td>${human(n.size)}</td><td>${escapeHtml(n.path)}</td></tr>`)
      .join('\n') +
    '\n</table>'
  );
}
