import { useState } from 'react';
import { Check, Copy, Download, FileCode2, ShieldCheck } from 'lucide-react';
import readmeMarkdown from '../README.md?raw';
import { AnimatedGifFigure } from './components/AnimatedGifFigure';
import { AnimatedTutorialsSection } from './components/AnimatedTutorialsSection';
import { InteractiveSimulator } from './components/InteractiveSimulator';
import { RawReadmeViewer } from './components/RawReadmeViewer';
import { VisualInstallSection } from './components/VisualInstallSection';
import { BLOCKED_AUDIT_EVENTS, KEYBOARD_SHORTCUTS } from './data/docsData';
import { CATEGORY_LEGEND } from './utils/analyzer';

type ViewMode = 'visual' | 'markdown' | 'simulator';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('visual');
  const [copiedReadme, setCopiedReadme] = useState(false);

  const handleDownloadReadme = () => {
    const blob = new Blob([readmeMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'README.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyReadme = async () => {
    try {
      await navigator.clipboard.writeText(readmeMarkdown);
    } catch {
      // Clipboard fallback
    }
    setCopiedReadme(true);
    window.setTimeout(() => setCopiedReadme(false), 1800);
  };

  const navigateToSection = (sectionId: string) => {
    if (sectionId === 'demo' && viewMode === 'simulator') return;
    if (viewMode !== 'visual') {
      setViewMode('visual');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0f1115] text-[#e6e9ef]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#262b36] bg-[#0f1115]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              navigateToSection('overview');
            }}
            className="text-lg font-extrabold tracking-tight text-[#00d4ff] whitespace-nowrap shrink-0"
          >
            RamPamPam
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary documentation navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8b93a7]"
          >
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection('overview');
              }}
              className="hover:text-[#e6e9ef] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#install"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection('install');
              }}
              className="hover:text-[#e6e9ef] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Install
            </a>
            <a
              href="#tutorials"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection('tutorials');
              }}
              className="hover:text-[#e6e9ef] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tutorials
            </a>
            <a
              href="#demo"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection('demo');
              }}
              className="hover:text-[#e6e9ef] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Live Demo
            </a>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDownloadReadme}
              className="inline-flex items-center gap-2 rounded-md bg-[#0369a1] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0284c7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download README.md</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-6">
        {/* Document Mode Toolbar (Below header, per Top Bar Contract) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262b36] py-4">
          <div
            role="tablist"
            aria-label="Documentation view mode"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#262b36] bg-[#171a21] p-1"
          >
            {(
              [
                ['visual', 'Visual README'],
                ['markdown', 'Raw README.md'],
                ['simulator', 'Live Simulator'],
              ] as const
            ).map(([mode, label]) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setViewMode(mode)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-2 focus-visible:outline-[#00d4ff] ${
                    active
                      ? 'bg-[#1f2531] text-[#00d4ff]'
                      : 'text-[#8b93a7] hover:text-[#e6e9ef]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyReadme}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#171a21] px-3.5 py-1.5 text-xs font-medium text-[#e6e9ef] transition-colors hover:bg-[#1f2531] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d4ff]"
            >
              {copiedReadme ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
                  <span>Copied README.md</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
                  <span>Copy README.md</span>
                </>
              )}
            </button>
            <a
              href="/assets/aistudio/RAM_226ca14a.py"
              download="RAM_226ca14a.py"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#171a21] px-3.5 py-1.5 text-xs font-medium text-[#e6e9ef] transition-colors hover:bg-[#1f2531] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d4ff]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#00d4ff]" aria-hidden="true" />
              <span>RAM_226ca14a.py</span>
            </a>
          </div>
        </div>

        {/* MODE 2: Raw GitHub Markdown Source */}
        {viewMode === 'markdown' && (
          <RawReadmeViewer
            markdown={readmeMarkdown}
            onDownloadReadme={handleDownloadReadme}
          />
        )}

        {/* MODE 3: Focused Interactive Simulator */}
        {viewMode === 'simulator' && <InteractiveSimulator />}

        {/* MODE 1: Full Visual GitHub README */}
        {viewMode === 'visual' && (
          <>
            {/* Hero Section */}
            <section id="overview" className="scroll-mt-20 py-14">
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
                <div className="space-y-5 lg:col-span-5">
                  <div className="text-xs font-mono text-[#8b93a7]">
                    <span>Python 3.9+</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>Standard Library Only</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>Read-Only Audit Hook</span>
                  </div>

                  <h1 className="text-3xl font-extrabold tracking-tight text-[#e6e9ef] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                    Read-only disk space analysis that stays in memory.
                  </h1>

                  <p className="text-[15px] leading-relaxed text-[#8b93a7]">
                    RamPamPam is a single-file Python &amp; Tkinter disk analyzer with multi-threaded scanning, direct ZIP/TAR archive inspection, interactive squarified treemaps, two-stage BLAKE2b duplicate detection, and RAM snapshot diffs — with zero external dependencies and zero bytecode written to disk.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => navigateToSection('demo')}
                      className="rounded-md bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0284c7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
                    >
                      Try Live Simulator
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('markdown')}
                      className="rounded-md border border-[#262b36] bg-[#171a21] px-5 py-2.5 text-sm font-semibold text-[#e6e9ef] transition-colors hover:bg-[#1f2531] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
                    >
                      Inspect Raw README.md
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <AnimatedGifFigure
                    src="/docs/media/rampampam-hero-demo.gif"
                    githubPath="docs/media/rampampam-hero-demo.gif"
                    alt="RamPamPam animated walkthrough showing multi-threaded scanning, squarified treemap, synced row highlight, and double-click folder zoom"
                    caption="Hero README Animation — Scan, Squarified Treemap, Sync & Drill-Down"
                    priority
                  />
                </div>
              </div>

              {/* 4-column Architectural Specs Row (Full width below hero split) */}
              <div className="mt-12 grid grid-cols-2 gap-4 border-t border-[#262b36] pt-8 md:grid-cols-4">
                <div>
                  <p className="font-mono text-2xl font-bold text-[#e6e9ef] tabular-nums">1–64</p>
                  <p className="mt-1 text-xs text-[#8b93a7]">Configurable os.scandir worker threads</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-bold text-[#e6e9ef] tabular-nums">23</p>
                  <p className="mt-1 text-xs text-[#8b93a7]">Write, exec &amp; registry hooks blocked in Python</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-bold text-[#e6e9ef] tabular-nums">200</p>
                  <p className="mt-1 text-xs text-[#8b93a7]">Entries per page in tree, search &amp; exports</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-bold text-[#e6e9ef] tabular-nums">0 B</p>
                  <p className="mt-1 text-xs text-[#8b93a7]">Bytecode, cache or snapshot files written</p>
                </div>
              </div>
            </section>

            {/* Visual Installation Guide */}
            <VisualInstallSection />

            {/* Animated Workflow Tutorials */}
            <AnimatedTutorialsSection />

            {/* Interactive Live RamPamPam Workspace */}
            <InteractiveSimulator />

            {/* Extension Color Legend & Read-Only Security Reference */}
            <section className="border-t border-[#262b36] py-16">
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
                {/* Extension Palette */}
                <div className="lg:col-span-7">
                  <p className="text-sm font-medium text-[#00d4ff]">Treemap color system</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef]">
                    Extension Color Legend
                  </h2>
                  <p className="mt-2 text-sm text-[#8b93a7]">
                    Files are deterministically color-coded by media, model weight, archive, code, and system categories straight from{' '}
                    <code className="font-mono text-xs text-[#e6e9ef]">EXT_COLORS</code>.
                  </p>

                  <div className="mt-6 overflow-x-auto rounded-lg border border-[#262b36] bg-[#171a21]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-[#1f2531] text-[#00d4ff]">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Category</th>
                          <th className="px-4 py-2.5 font-semibold">Color</th>
                          <th className="px-4 py-2.5 font-semibold">Mapped Extensions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#262b36]">
                        {CATEGORY_LEGEND.map((cat) => (
                          <tr key={cat.label}>
                            <td className="px-4 py-2.5 font-semibold text-[#e6e9ef] whitespace-nowrap">
                              {cat.label}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[#8b93a7] whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="inline-block h-3 w-3 rounded-xs shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                  aria-hidden="true"
                                />
                                {cat.color}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-[#8b93a7]">
                              {cat.extensions.join(' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Security Architecture */}
                <div className="lg:col-span-5">
                  <p className="text-sm font-medium text-[#00d4ff]">Defense in depth</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef]">
                    Read-Only Security Guard
                  </h2>
                  <p className="mt-2 text-sm text-[#8b93a7]">
                    Registered via <code className="font-mono text-xs text-[#e6e9ef]">sys.addaudithook(read_only)</code> before any I/O or GUI modules initialize.
                  </p>

                  <div className="mt-6 rounded-lg border border-[#262b36] bg-[#171a21] p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#e6e9ef]">
                      <ShieldCheck className="h-4 w-4 text-[#22c55e]" aria-hidden="true" />
                      <span>Blocked Python Audit Events</span>
                    </div>
                    <ul className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-[11px] text-[#8b93a7] sm:grid-cols-2 lg:grid-cols-1">
                      {BLOCKED_AUDIT_EVENTS.map((ev) => (
                        <li key={ev} className="truncate">
                          {ev}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 border-t border-[#262b36] pt-3 text-xs leading-relaxed text-[#8b93a7]">
                      Optional Windows 10+ <strong className="text-[#e6e9ef]">Move to Recycle Bin…</strong> verifies <code className="font-mono text-[11px]">os.lstat</code> before and after confirmation and calls <code className="font-mono text-[11px]">IFileOperation</code> with <code className="font-mono text-[11px]">FOFX_RECYCLEONDELETE</code> (zero permanent-delete fallback).
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Keyboard Shortcuts Table */}
            <section className="border-t border-[#262b36] py-16">
              <div className="mb-6">
                <p className="text-sm font-medium text-[#00d4ff]">Power-user controls</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef]">
                  Keyboard Shortcuts &amp; Context Actions
                </h2>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#262b36] bg-[#171a21]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#1f2531] text-[#00d4ff]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Input</th>
                      <th className="px-4 py-2.5 font-semibold">Context</th>
                      <th className="px-4 py-2.5 font-semibold">Behavior</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262b36]">
                    {KEYBOARD_SHORTCUTS.map((sc) => (
                      <tr key={sc.key}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <kbd className="rounded border border-[#262b36] bg-[#0f1115] px-2 py-1 font-mono text-[11px] font-semibold text-[#e6e9ef]">
                            {sc.key}
                          </kbd>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#8b93a7] whitespace-nowrap">
                          {sc.scope}
                        </td>
                        <td className="px-4 py-3 text-[#e6e9ef]">{sc.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="mt-12 border-t border-[#262b36] bg-[#0f1115]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-[#8b93a7]">
          <p>
            <strong className="text-[#e6e9ef]">RamPamPam</strong> · Read-only Python Disk Space Analyzer Documentation &amp; Visual Guide
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setViewMode('markdown')}
              className="hover:text-[#e6e9ef] transition-colors"
            >
              Raw README.md
            </button>
            <button
              type="button"
              onClick={handleDownloadReadme}
              className="hover:text-[#e6e9ef] transition-colors"
            >
              Download README.md
            </button>
            <a
              href="/assets/aistudio/RAM_226ca14a.py"
              download="RAM_226ca14a.py"
              className="hover:text-[#e6e9ef] transition-colors"
            >
              Download Python Script
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
