import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  FileText,
  Folder,
  Home,
  Play,
  RefreshCw,
  Search as SearchIcon,
  Square,
  X,
} from 'lucide-react';
import {
  captureSnapshot,
  colorFor,
  compareSnapshots,
  computeExtensionStats,
  DuplicateGroup,
  findDuplicateGroups,
  findTopFiles,
  fmtDate,
  formatReportPage,
  FsNode,
  human,
  pctOfParent,
  searchNodes,
  shade,
  SnapshotDiffReport,
  squarify,
  walkNodes,
} from '../utils/analyzer';
import { DRIVE_PRESETS } from '../data/sampleFs';

type SortKey = 'name' | 'size' | 'allocated' | 'pct' | 'files' | 'mtime';
type BottomTab = 'top' | 'extensions' | 'duplicates' | 'search' | 'analysis';

const TREEMAP_W = 640;
const TREEMAP_H = 340;

function findNodeById(root: FsNode, id: string): FsNode | null {
  if (root.id === id) return root;
  if (root.children) {
    for (const c of root.children) {
      const hit = findNodeById(c, id);
      if (hit) return hit;
    }
  }
  return null;
}

function getBreadcrumbChain(root: FsNode, target: FsNode): FsNode[] {
  const byId = new Map<string, FsNode>();
  for (const n of walkNodes(root)) {
    byId.set(n.id, n);
  }
  const chain: FsNode[] = [];
  let cur: FsNode | undefined = target;
  while (cur) {
    chain.push(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain.reverse();
}

export function InteractiveSimulator() {
  const [presetId, setPresetId] = useState<string>(DRIVE_PRESETS[0].id);
  const [threads, setThreads] = useState<number>(4);
  const [followLinks, setFollowLinks] = useState<boolean>(false);
  const [dedupHardlinks, setDedupHardlinks] = useState<boolean>(true);
  const [mutatedState, setMutatedState] = useState<boolean>(false);

  const [rootNode, setRootNode] = useState<FsNode>(() => DRIVE_PRESETS[0].build(false));
  const [currentDirId, setCurrentDirId] = useState<string>(() => DRIVE_PRESETS[0].build(false).id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<FsNode | null>(null);

  const [scanning, setScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(100);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Scan complete · Click any row or treemap tile to synchronize selection, double-click a folder to zoom'
  );

  const [sortKey, setSortKey] = useState<SortKey>('size');
  const [sortDesc, setSortDesc] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<BottomTab>('top');

  // Duplicates state
  const [dupMinMb, setDupMinMb] = useState<string>('1.0');
  const [dupGroups, setDupGroups] = useState<DuplicateGroup[] | null>(null);
  const [dupStatus, setDupStatus] = useState<string>('Compare file contents by two-stage BLAKE2b hash');

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchRegex, setSearchRegex] = useState<boolean>(false);
  const [searchMinMb, setSearchMinMb] = useState<string>('0');

  // Snapshot state
  const [snapshot, setSnapshot] = useState<{
    rootPath: string;
    capturedAt: string;
    files: Map<string, number>;
  } | null>(null);
  const [diffReport, setDiffReport] = useState<SnapshotDiffReport | null>(null);

  // In-memory Export Modal
  const [exportKind, setExportKind] = useState<'csv' | 'json' | 'html' | null>(null);
  const [copiedExport, setCopiedExport] = useState<boolean>(false);

  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
    };
  }, []);

  const currentPreset = useMemo(
    () => DRIVE_PRESETS.find((p) => p.id === presetId) ?? DRIVE_PRESETS[0],
    [presetId]
  );

  const currentDir = useMemo(() => {
    return findNodeById(rootNode, currentDirId) ?? rootNode;
  }, [rootNode, currentDirId]);

  const selectedNode = useMemo(() => {
    return selectedId ? findNodeById(rootNode, selectedId) : null;
  }, [rootNode, selectedId]);

  const breadcrumbs = useMemo(
    () => getBreadcrumbChain(rootNode, currentDir),
    [rootNode, currentDir]
  );

  const sortedChildren = useMemo(() => {
    const kids = [...(currentDir.children ?? [])];
    kids.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          return sortDesc ? cmp : -cmp;
        case 'size':
        case 'pct':
          cmp = a.size - b.size;
          break;
        case 'allocated':
          cmp = a.allocated - b.allocated;
          break;
        case 'files':
          cmp = a.files - b.files;
          break;
        case 'mtime':
          cmp = a.mtime - b.mtime;
          break;
      }
      return sortDesc ? -cmp : cmp;
    });
    return kids;
  }, [currentDir, sortKey, sortDesc]);

  const treemapRects = useMemo(() => {
    const kids = (currentDir.children ?? []).filter((c) => c.size > 0);
    if (!kids.length || !currentDir.size) return [];
    const items = kids.map((node) => ({
      node,
      area: (node.size / currentDir.size) * TREEMAP_W * TREEMAP_H,
    }));
    return squarify(items, 0, 0, TREEMAP_W, TREEMAP_H);
  }, [currentDir]);

  const topFiles = useMemo(() => findTopFiles(rootNode, 200), [rootNode]);
  const extensionStats = useMemo(() => computeExtensionStats(rootNode), [rootNode]);

  const searchResult = useMemo(() => {
    const parsedMin = Number.parseFloat(searchMinMb);
    return searchNodes(rootNode, searchQuery, searchRegex, Number.isFinite(parsedMin) ? parsedMin : 0);
  }, [rootNode, searchQuery, searchRegex, searchMinMb]);

  const analysisMetrics = useMemo(() => {
    const all = walkNodes(rootNode);
    const cutoff = 1797768000 - 365 * 86400;
    const oldFiles = all.filter((n) => !n.isDir && n.mtime > 0 && n.mtime < cutoff);
    const emptyDirs = all.filter((n) => n.isDir && n.id !== rootNode.id && (!n.children || n.children.length === 0));
    const zeroByteFiles = all.filter((n) => !n.isDir && n.size === 0);
    const biggestDirs = all
      .filter((n) => n.isDir && n.id !== rootNode.id)
      .sort((a, b) => b.size - a.size)
      .slice(0, 6);
    return {
      oldFilesCount: oldFiles.length,
      oldFilesBytes: oldFiles.reduce((acc, f) => acc + f.size, 0),
      emptyDirsCount: emptyDirs.length,
      zeroByteCount: zeroByteFiles.length,
      biggestDirs,
    };
  }, [rootNode]);

  const runScan = (targetPresetId: string, useMutated: boolean, labelSuffix?: string) => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
    }
    const preset = DRIVE_PRESETS.find((p) => p.id === targetPresetId) ?? DRIVE_PRESETS[0];
    setScanning(true);
    setScanProgress(12);
    setSelectedId(null);
    setDupGroups(null);
    setDiffReport(null);
    setStatusMessage(`Scanning ${preset.path} with ${threads} threads (read-only)…`);

    let step = 1;
    scanTimerRef.current = window.setInterval(() => {
      step += 1;
      const pct = Math.min(96, step * 24);
      setScanProgress(pct);
      if (step >= 4) {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        const tree = preset.build(useMutated);
        setRootNode(tree);
        setCurrentDirId(tree.id);
        setMutatedState(useMutated);
        setScanProgress(100);
        setScanning(false);
        setStatusMessage(
          `Scan complete${labelSuffix ? ` (${labelSuffix})` : ''} · ${tree.files} files · ${tree.folders} folders · ${human(tree.size)} · 0 errors`
        );
      }
    }, 90);
  };

  const handleStopScan = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanning(false);
    setStatusMessage('Scan stopped · displaying previously indexed results');
  };

  const handleSelectPreset = (newId: string) => {
    setPresetId(newId);
    setSnapshot(null);
    setDiffReport(null);
    runScan(newId, false);
  };

  const handleZoomFolder = (node: FsNode) => {
    if (!node.isDir || scanning) return;
    setCurrentDirId(node.id);
    setSelectedId(node.id);
    setStatusMessage(`Zoomed into ${node.path} · ${human(node.size)}`);
  };

  const handleGoUp = () => {
    if (!currentDir.parentId || scanning) return;
    const parent = findNodeById(rootNode, currentDir.parentId);
    if (parent) {
      setCurrentDirId(parent.id);
      setSelectedId(parent.id);
      setStatusMessage(`Navigated up to ${parent.path}`);
    }
  };

  const handleGoRoot = () => {
    if (scanning) return;
    setCurrentDirId(rootNode.id);
    setSelectedId(null);
    setStatusMessage(`Returned to root ${rootNode.path}`);
  };

  const handleLocateNode = (node: FsNode) => {
    if (node.parentId) {
      setCurrentDirId(node.parentId);
    } else {
      setCurrentDirId(rootNode.id);
    }
    setSelectedId(node.id);
    setStatusMessage(`${node.path} · ${human(node.size)}`);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  const handleFindDuplicates = () => {
    const parsed = Number.parseFloat(dupMinMb);
    const minVal = Number.isFinite(parsed) && parsed > 0 ? parsed : 1.0;
    const groups = findDuplicateGroups(rootNode, minVal);
    const totalReclaimable = groups.reduce((acc, g) => acc + g.reclaimable, 0);
    setDupGroups(groups);
    if (currentPreset.isArchive) {
      setDupStatus('Archive entries (!/) are read-only virtual paths; scan a local folder for duplicate hashing');
    } else {
      setDupStatus(
        `${groups.length} duplicate groups confirmed via BLAKE2b · Reclaimable: ${human(totalReclaimable)}`
      );
    }
  };

  const handleSaveSnapshot = () => {
    const snap = captureSnapshot(rootNode, '2026-12-20 12:14:08');
    setSnapshot(snap);
    setDiffReport(null);
    setStatusMessage(`RAM snapshot captured · ${snap.files.size} files stored in memory · Click F5 Rescan to test diff`);
  };

  const handleRescanF5 = () => {
    runScan(presetId, !mutatedState, 'F5 rescan with simulated disk activity');
  };

  const handleCompareSnapshot = () => {
    if (!snapshot) {
      setStatusMessage('Create a RAM snapshot first before comparing.');
      return;
    }
    if (snapshot.rootPath !== rootNode.path) {
      setStatusMessage('Comparison requires a complete scan of the same target location.');
      return;
    }
    const report = compareSnapshots(snapshot, rootNode);
    setDiffReport(report);
    setActiveTab('analysis');
    setStatusMessage(
      `Diff ready · Added ${report.added} · Size changed ${report.changed} · Removed ${report.removed}`
    );
  };

  const handleClearSnapshot = () => {
    setSnapshot(null);
    setDiffReport(null);
    setStatusMessage('RAM snapshot cleared from memory.');
  };

  const exportText = useMemo(() => {
    if (!exportKind) return '';
    return formatReportPage(exportKind, walkNodes(rootNode));
  }, [exportKind, rootNode]);

  const handleCopyExport = async () => {
    if (!exportText) return;
    try {
      await navigator.clipboard.writeText(exportText);
    } catch {
      // Clipboard fallback
    }
    setCopiedExport(true);
    window.setTimeout(() => setCopiedExport(false), 1800);
  };

  const activeCaption = hoverNode
    ? `${human(hoverNode.size)} (${pctOfParent(hoverNode, currentDir).toFixed(1)}%)   |   ${hoverNode.name}`
    : selectedNode
    ? `${human(selectedNode.size)} (${pctOfParent(selectedNode, currentDir).toFixed(1)}%)   |   ${selectedNode.name}`
    : `${human(currentDir.size)}   |   ${currentDir.path}`;

  return (
    <section id="demo" className="scroll-mt-20 border-t border-[#262b36] py-16">
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-[#00d4ff]">Interactive visual preview</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef] sm:text-3xl">
            Try RamPamPam Live in Your Browser
          </h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#8b93a7]">
            Explore the exact layout, squarified treemap math, BLAKE2b duplicate finder, regex search, RAM snapshot diff, and in-memory export preview ported from{' '}
            <code className="font-mono text-xs text-[#e6e9ef]">RAM_226ca14a.py</code>.
          </p>
        </div>
        <p className="text-xs font-mono text-[#8b93a7]">
          Double-click folders to zoom · Click tiles to sync
        </p>
      </div>

      {/* Desktop Application Frame */}
      <div
        data-testid="rampampam-simulator"
        className="overflow-hidden rounded-lg border border-[#262b36] bg-[#0f1115]"
      >
        {/* Window Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262b36] bg-[#131720] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-semibold text-[#00d4ff] whitespace-nowrap shrink-0">RamPamPam</span>
            <span className="text-[#8b93a7] truncate">
              Read-only scanning · Session data stays in memory
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#8b93a7] tabular-nums whitespace-nowrap shrink-0">
            {rootNode.files} files · {rootNode.folders} folders · {human(rootNode.size)}
          </span>
        </div>

        {/* Row 1: Drive selector, Path & Scan */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#262b36] bg-[#0f1115] px-4 py-3">
          <label htmlFor="sim-drive-select" className="sr-only">
            Select drive or archive
          </label>
          <select
            id="sim-drive-select"
            value={presetId}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="w-full max-w-full rounded-md border border-[#262b36] bg-[#171a21] px-3 py-2 font-mono text-xs text-[#e6e9ef] sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
          >
            {DRIVE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <div className="min-w-[200px] flex-1 rounded-md border border-[#262b36] bg-[#171a21] px-3 py-2 font-mono text-xs text-[#e6e9ef] truncate">
            {currentDir.path}
          </div>

          <button
            type="button"
            onClick={() => runScan(presetId, mutatedState)}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0369a1] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0284c7] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scan</span>
          </button>

          <button
            type="button"
            onClick={handleStopScan}
            disabled={!scanning}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#1f2531] px-3 py-2 text-xs font-medium text-[#e6e9ef] transition-colors hover:bg-[#2a3244] disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
          >
            <Square className="h-3 w-3" aria-hidden="true" />
            <span>Stop</span>
          </button>
        </div>

        {/* Row 2: Scan options, Navigation, Export & RAM Snapshot toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262b36] bg-[#131720] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[#e6e9ef] cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={followLinks}
                onChange={(e) => setFollowLinks(e.target.checked)}
                className="accent-[#00d4ff]"
              />
              <span>Follow symlinks</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[#e6e9ef] cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={dedupHardlinks}
                onChange={(e) => setDedupHardlinks(e.target.checked)}
                className="accent-[#00d4ff]"
              />
              <span>Dedup hardlinks</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[#8b93a7] whitespace-nowrap shrink-0">
              <span>Threads</span>
              <input
                type="number"
                min={1}
                max={64}
                value={threads}
                onChange={(e) => setThreads(Math.max(1, Math.min(64, Number(e.target.value) || 1)))}
                className="w-14 rounded border border-[#262b36] bg-[#171a21] px-2 py-1 font-mono text-xs text-[#e6e9ef] tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleGoUp}
              disabled={!currentDir.parentId || scanning}
              className="inline-flex items-center gap-1 rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#e6e9ef] hover:bg-[#2a3244] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Up</span>
            </button>
            <button
              type="button"
              onClick={handleGoRoot}
              disabled={scanning}
              className="inline-flex items-center gap-1 rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#e6e9ef] hover:bg-[#2a3244] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Root</span>
            </button>

            <span className="mx-1 text-[#262b36]" aria-hidden="true">|</span>

            {(['csv', 'json', 'html'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setExportKind(kind)}
                className="rounded bg-[#1f2531] px-2.5 py-1.5 font-mono text-xs font-medium uppercase text-[#e6e9ef] hover:bg-[#2a3244] whitespace-nowrap shrink-0"
              >
                {kind}
              </button>
            ))}

            <span className="mx-1 text-[#262b36]" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#e6e9ef] hover:bg-[#2a3244] whitespace-nowrap shrink-0"
            >
              RAM snapshot
            </button>
            <button
              type="button"
              onClick={handleRescanF5}
              disabled={scanning}
              title="Simulate file changes and rescan (F5)"
              className="inline-flex items-center gap-1 rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#00d4ff] hover:bg-[#2a3244] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Rescan (F5)</span>
            </button>
            <button
              type="button"
              onClick={handleCompareSnapshot}
              disabled={!snapshot}
              className="rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#e6e9ef] hover:bg-[#2a3244] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Compare
            </button>
            <button
              type="button"
              onClick={handleClearSnapshot}
              disabled={!snapshot}
              className="rounded bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#8b93a7] hover:bg-[#2a3244] hover:text-[#e6e9ef] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Clear snapshot
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-[#171a21]" aria-hidden="true">
          <div
            className="h-full bg-[#00d4ff] transition-all duration-150"
            style={{ width: `${scanProgress}%`, opacity: scanning ? 1 : 0.35 }}
          />
        </div>

        {/* Breadcrumbs */}
        <nav
          aria-label="Folder breadcrumb trail"
          className="flex flex-wrap items-center gap-1 border-b border-[#262b36] bg-[#0f1115] px-4 py-2 text-xs"
        >
          {breadcrumbs.map((crumb, idx) => (
            <div key={crumb.id} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />}
              <button
                type="button"
                onClick={() => handleZoomFolder(crumb)}
                className={`rounded px-2 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                  crumb.id === currentDir.id
                    ? 'bg-[#12384a] text-[#00d4ff] font-semibold'
                    : 'bg-[#1f2531] text-[#e6e9ef] hover:bg-[#2a3244]'
                }`}
              >
                {crumb.name} ({human(crumb.size)})
              </button>
            </div>
          ))}
        </nav>

        {/* Main Split: Treeview + Squarified Treemap */}
        <div className="grid grid-cols-1 border-b border-[#262b36] lg:grid-cols-12">
          {/* Left: Folder Tree Table */}
          <div className="border-b border-[#262b36] bg-[#171a21] lg:col-span-5 lg:border-r lg:border-b-0">
            <div className="flex items-center justify-between border-b border-[#262b36] bg-[#131720] px-3 py-2 text-xs text-[#8b93a7]">
              <span className="font-mono tabular-nums">
                1–{sortedChildren.length} of {sortedChildren.length} entries
              </span>
              <span className="font-mono text-[11px]">Page 1 (200/page)</span>
            </div>

            <div className="max-h-[372px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[#1f2531] text-[#00d4ff]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">
                      <button type="button" onClick={() => handleSort('name')} className="hover:underline">
                        Name
                      </button>
                    </th>
                    <th className="px-2 py-2 text-right font-semibold">
                      <button type="button" onClick={() => handleSort('size')} className="hover:underline">
                        Size
                      </button>
                    </th>
                    <th className="px-2 py-2 text-right font-semibold">
                      <button type="button" onClick={() => handleSort('pct')} className="hover:underline">
                        % Parent
                      </button>
                    </th>
                    <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">
                      <button type="button" onClick={() => handleSort('files')} className="hover:underline">
                        Files
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202633]">
                  {sortedChildren.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-[#8b93a7]">
                        This folder is empty (0 files, 0 B).
                      </td>
                    </tr>
                  ) : (
                    sortedChildren.map((node) => {
                      const isSel = selectedId === node.id;
                      const pct = pctOfParent(node, currentDir);
                      return (
                        <tr
                          key={node.id}
                          onClick={() => {
                            setSelectedId(node.id);
                            setStatusMessage(`${node.path} · ${human(node.size)} · ${pct.toFixed(1)}% of parent`);
                          }}
                          onDoubleClick={() => {
                            if (node.isDir) handleZoomFolder(node);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#164e63] text-white' : 'hover:bg-[#1f2531]/80 text-[#e6e9ef]'
                          }`}
                        >
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(node.id);
                                setStatusMessage(`${node.path} · ${human(node.size)} · ${pct.toFixed(1)}% of parent`);
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                if (node.isDir) handleZoomFolder(node);
                              }}
                              className="flex w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-[#ffdf55]"
                            >
                              {node.isDir ? (
                                <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: colorFor(node) }} aria-hidden="true" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: colorFor(node) }} aria-hidden="true" />
                              )}
                              <span className="truncate font-medium">{node.name}</span>
                            </button>
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {human(node.size)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#8b93a7] whitespace-nowrap">
                            {pct.toFixed(1)}%
                          </td>
                          <td className="hidden px-2 py-2 text-right font-mono tabular-nums text-[#8b93a7] sm:table-cell">
                            {node.isDir ? node.files.toLocaleString('en-US') : '1'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Squarified Treemap */}
          <div className="flex flex-col bg-[#0f1115] lg:col-span-7">
            <div className="border-b border-[#262b36] bg-[#171a21] px-3 py-2 font-mono text-xs font-semibold text-[#00d4ff] truncate">
              {activeCaption}
            </div>
            <div className="flex-1 p-2" data-testid="treemap-surface">
              {treemapRects.length === 0 ? (
                <div className="flex h-[340px] items-center justify-center text-sm text-[#8b93a7]">
                  No non-zero items to map in this folder.
                </div>
              ) : (
                <svg
                  viewBox={`0 0 ${TREEMAP_W} ${TREEMAP_H}`}
                  className="h-[340px] w-full select-none"
                  role="img"
                  aria-label={`Squarified treemap of ${currentDir.name}`}
                >
                  {treemapRects.map((rect) => {
                    const isSel = selectedId === rect.node.id;
                    const baseCol = colorFor(rect.node);
                    const fillCol = rect.node.isDir ? shade(baseCol, 0.56) : baseCol;
                    const showLabel = rect.w > 78 && rect.h > 34;
                    const maxChars = Math.max(4, Math.floor((rect.w - 14) / 7));
                    const shortName =
                      rect.node.name.length > maxChars
                        ? `${rect.node.name.slice(0, maxChars - 1)}…`
                        : rect.node.name;

                    return (
                      <g
                        key={rect.node.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`${rect.node.name}, ${human(rect.node.size)}${rect.node.isDir ? ', double-click to zoom' : ''}`}
                        onMouseEnter={() => setHoverNode(rect.node)}
                        onMouseLeave={() => setHoverNode(null)}
                        onClick={() => {
                          setSelectedId(rect.node.id);
                          setStatusMessage(
                            `${rect.node.path} · ${human(rect.node.size)} · ${pctOfParent(rect.node, currentDir).toFixed(1)}% of parent`
                          );
                        }}
                        onDoubleClick={() => {
                          if (rect.node.isDir) handleZoomFolder(rect.node);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (rect.node.isDir && selectedId === rect.node.id) {
                              handleZoomFolder(rect.node);
                            } else {
                              setSelectedId(rect.node.id);
                            }
                          }
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        <rect
                          x={rect.x + 1}
                          y={rect.y + 1}
                          width={Math.max(1, rect.w - 2)}
                          height={Math.max(1, rect.h - 2)}
                          fill={fillCol}
                          stroke="#0f1115"
                          strokeWidth="1.5"
                        />
                        {showLabel && (
                          <>
                            <text
                              x={rect.x + 8}
                              y={rect.y + 19}
                              fill="#ffffff"
                              fontSize="11.5"
                              fontWeight="700"
                              style={{ pointerEvents: 'none' }}
                            >
                              {shortName}
                            </text>
                            <text
                              x={rect.x + 8}
                              y={rect.y + 34}
                              fill="#e6e9ef"
                              fontSize="10"
                              fontFamily="JetBrains Mono, monospace"
                              style={{ pointerEvents: 'none' }}
                            >
                              {human(rect.node.size)}
                            </text>
                          </>
                        )}
                        {isSel && (
                          <>
                            <rect
                              x={rect.x + 1.5}
                              y={rect.y + 1.5}
                              width={Math.max(1, rect.w - 3)}
                              height={Math.max(1, rect.h - 3)}
                              fill="none"
                              stroke="#07141d"
                              strokeWidth="5"
                            />
                            <rect
                              x={rect.x + 1.5}
                              y={rect.y + 1.5}
                              width={Math.max(1, rect.w - 3)}
                              height={Math.max(1, rect.h - 3)}
                              fill="none"
                              stroke="#ffdf55"
                              strokeWidth="2.5"
                            />
                          </>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Notebook Tabs */}
        <div className="bg-[#171a21]">
          <div
            role="tablist"
            aria-label="Analyzer detail tabs"
            className="flex flex-wrap items-center gap-1 border-b border-[#262b36] bg-[#0f1115] px-3 pt-2"
          >
            {(
              [
                ['top', 'Top 200 files'],
                ['extensions', 'Extensions'],
                ['duplicates', 'Duplicates'],
                ['search', 'Search'],
                ['analysis', 'Analysis / Diff'],
              ] as const
            ).map(([id, label]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`rounded-t-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d4ff] ${
                    active
                      ? 'bg-[#171a21] text-[#00d4ff] border-t border-x border-[#262b36]'
                      : 'bg-[#1f2531]/60 text-[#8b93a7] hover:text-[#e6e9ef]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="h-[240px] overflow-auto p-3 text-xs">
            {/* TAB 1: Top 200 files */}
            {activeTab === 'top' && (
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-[#1f2531] text-[#00d4ff]">
                  <tr>
                    <th className="px-3 py-1.5 font-semibold">Name</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Size</th>
                    <th className="px-3 py-1.5 font-semibold">Path</th>
                    <th className="hidden px-3 py-1.5 text-right font-semibold md:table-cell">Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202633]">
                  {topFiles.slice(0, 12).map((file) => (
                    <tr
                      key={file.id}
                      onClick={() => handleLocateNode(file)}
                      className={`cursor-pointer transition-colors ${
                        selectedId === file.id ? 'bg-[#164e63] text-white' : 'hover:bg-[#1f2531]/80 text-[#e6e9ef]'
                      }`}
                    >
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap">{file.name}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {human(file.size)}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[#8b93a7] truncate max-w-[380px]">
                        {file.path}
                      </td>
                      <td className="hidden px-3 py-1.5 text-right font-mono tabular-nums text-[#8b93a7] md:table-cell whitespace-nowrap">
                        {fmtDate(file.mtime)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* TAB 2: Extensions */}
            {activeTab === 'extensions' && (
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-[#1f2531] text-[#00d4ff]">
                  <tr>
                    <th className="px-3 py-1.5 font-semibold">Extension</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Total size</th>
                    <th className="px-3 py-1.5 text-right font-semibold">File count</th>
                    <th className="px-3 py-1.5 text-right font-semibold">% of total</th>
                    <th className="hidden px-3 py-1.5 font-semibold sm:table-cell">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202633]">
                  {extensionStats.map((st) => (
                    <tr key={st.ext} className="hover:bg-[#1f2531]/60">
                      <td className="px-3 py-1.5 font-mono font-semibold text-[#e6e9ef]">{st.ext}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">{human(st.size)}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[#8b93a7]">{st.count}</td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-[#8b93a7]">
                        {st.pct.toFixed(2)}%
                      </td>
                      <td className="hidden px-3 py-1.5 sm:table-cell w-44">
                        <div className="h-2 w-full rounded bg-[#0f1115]">
                          <div
                            className="h-2 rounded"
                            style={{ width: `${Math.max(2, st.pct)}%`, backgroundColor: st.color }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* TAB 3: Duplicates */}
            {activeTab === 'duplicates' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-[#e6e9ef]">
                    <span>Minimum size (MB):</span>
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={dupMinMb}
                      onChange={(e) => setDupMinMb(e.target.value)}
                      className="w-20 rounded border border-[#262b36] bg-[#0f1115] px-2 py-1 font-mono text-xs text-[#e6e9ef] tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleFindDuplicates}
                    className="rounded bg-[#0369a1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0284c7] whitespace-nowrap shrink-0"
                  >
                    Find duplicates
                  </button>
                  <span className="font-mono text-[#00d4ff]">{dupStatus}</span>
                </div>

                {dupGroups === null ? (
                  <p className="py-6 text-center text-[#8b93a7]">
                    Click <strong className="text-[#e6e9ef]">Find duplicates</strong> to run exact size grouping + partial 64 KB &amp; full 32-byte BLAKE2b verification.
                  </p>
                ) : dupGroups.length === 0 ? (
                  <p className="py-6 text-center text-[#8b93a7]">
                    No duplicate files found above {dupMinMb} MB.
                  </p>
                ) : (
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-[#1f2531] text-[#00d4ff]">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold">Duplicate Group</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Size × copies</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Reclaimable</th>
                        <th className="px-3 py-1.5 font-semibold">Primary Path</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202633]">
                      {dupGroups.map((g) => (
                        <tr
                          key={g.hash}
                          onClick={() => handleLocateNode(g.nodes[0])}
                          className="cursor-pointer hover:bg-[#1f2531]/80"
                        >
                          <td className="px-3 py-2 font-medium text-[#e6e9ef]">
                            {g.name} <span className="font-mono text-[#8b93a7]">×{g.nodes.length}</span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{human(g.unitSize)}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[#ffdf55]">
                            {human(g.reclaimable)}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#8b93a7] truncate max-w-[360px]">
                            {g.nodes[0].path}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 4: Search */}
            {activeTab === 'search' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter paths (e.g. .gguf or llama.*q8)…"
                      aria-label="Search file paths"
                      className="w-full rounded border border-[#262b36] bg-[#0f1115] py-1.5 pl-8 pr-3 font-mono text-xs text-[#e6e9ef] placeholder:text-[#8b93a7] focus-visible:outline-2 focus-visible:outline-[#00d4ff]"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[#e6e9ef] cursor-pointer whitespace-nowrap shrink-0">
                    <input
                      type="checkbox"
                      checked={searchRegex}
                      onChange={(e) => setSearchRegex(e.target.checked)}
                      className="accent-[#00d4ff]"
                    />
                    <span>Regex</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[#8b93a7] whitespace-nowrap shrink-0">
                    <span>&gt; MB:</span>
                    <input
                      type="number"
                      min="0"
                      value={searchMinMb}
                      onChange={(e) => setSearchMinMb(e.target.value)}
                      className="w-20 rounded border border-[#262b36] bg-[#0f1115] px-2 py-1 font-mono text-xs text-[#e6e9ef] tabular-nums"
                    />
                  </label>
                  <span className="font-mono text-[#8b93a7] tabular-nums">
                    {searchResult.hits.length} results
                  </span>
                </div>

                {searchResult.error ? (
                  <p role="alert" className="rounded border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-2 font-mono text-[#f87171]">
                    Invalid regex: {searchResult.error}
                  </p>
                ) : searchResult.hits.length === 0 ? (
                  <p className="py-6 text-center text-[#8b93a7]">
                    No files or folders matched your filter criteria.
                  </p>
                ) : (
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-[#1f2531] text-[#00d4ff]">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold">Name</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Size</th>
                        <th className="px-3 py-1.5 font-semibold">Path</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202633]">
                      {searchResult.hits.slice(0, 15).map((hit) => (
                        <tr
                          key={hit.id}
                          onClick={() => handleLocateNode(hit)}
                          className="cursor-pointer hover:bg-[#1f2531]/80"
                        >
                          <td className="px-3 py-1.5 font-medium text-[#e6e9ef] whitespace-nowrap">{hit.name}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {human(hit.size)}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-[#8b93a7] truncate max-w-[420px]">
                            {hit.path}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 5: Analysis / Diff */}
            {activeTab === 'analysis' && (
              <pre className="font-mono text-xs leading-relaxed text-[#e6e9ef] whitespace-pre-wrap">
                {diffReport
                  ? [
                      `RAM snapshot  ${diffReport.capturedAt}  •  ${diffReport.rootPath}`,
                      `Added ${diffReport.added}  •  Size changed ${diffReport.changed}  •  Removed ${diffReport.removed}`,
                      `Net change ${diffReport.netDelta >= 0 ? '+' : ''}${diffReport.netDelta.toLocaleString('en-US')} B (${diffReport.netDelta >= 0 ? '+' : '-'}${human(Math.abs(diffReport.netDelta))})`,
                      '',
                      'Top changes:',
                      ...(diffReport.topChanges.length === 0
                        ? ['  No file differences detected. Click Rescan (F5) to simulate disk changes, then Compare.']
                        : diffReport.topChanges.map(
                            (c) =>
                              `  ${c.tag.padEnd(10)} ${(c.delta >= 0 ? '+' : '') + c.delta.toLocaleString('en-US').padStart(16)} B   ${c.path}`
                          )),
                    ].join('\n')
                  : [
                      `REPORT ${rootNode.path}`,
                      `Total ${human(rootNode.size)} | ${rootNode.files} files | ${rootNode.folders} folders`,
                      '',
                      `Files unchanged for over a year: ${analysisMetrics.oldFilesCount}  (${human(analysisMetrics.oldFilesBytes)})`,
                      `Empty folders: ${analysisMetrics.emptyDirsCount}    Zero-byte files: ${analysisMetrics.zeroByteCount}`,
                      '',
                      'Largest folders:',
                      ...analysisMetrics.biggestDirs.map(
                        (d) => `  ${human(d.size).padStart(12)}   ${d.path}`
                      ),
                      '',
                      'Tip: Click "RAM snapshot", then "Rescan (F5)", then "Compare" to inspect an in-memory diff.',
                    ].join('\n')}
              </pre>
            )}
          </div>
        </div>

        {/* Status Bar */}
        <div className="border-t border-[#262b36] bg-[#131720] px-4 py-2 font-mono text-[11px] text-[#8b93a7] truncate">
          {statusMessage}
        </div>
      </div>

      {/* Read-Only In-Memory Export Modal */}
      {exportKind && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${exportKind.toUpperCase()} in-memory preview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#262b36] bg-[#171a21]">
            <div className="flex items-center justify-between border-b border-[#262b36] bg-[#131720] px-4 py-3">
              <div>
                <h3 className="font-mono text-sm font-semibold text-[#00d4ff]">
                  {exportKind.toUpperCase()} · in-memory preview · read-only
                </h3>
                <p className="text-xs text-[#8b93a7]">
                  Page 1 · No file written to disk
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyExport}
                  className="inline-flex items-center gap-1.5 rounded bg-[#1f2531] px-3 py-1.5 text-xs font-medium text-[#e6e9ef] hover:bg-[#2a3244]"
                >
                  {copiedExport ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
                      <span>Copy Preview</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setExportKind(null)}
                  aria-label="Close export preview"
                  className="rounded bg-[#1f2531] p-1.5 text-[#8b93a7] hover:bg-[#2a3244] hover:text-[#e6e9ef]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto bg-[#0b0d12] p-4 font-mono text-xs leading-relaxed text-[#e6e9ef]">
              <code>{exportText}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
