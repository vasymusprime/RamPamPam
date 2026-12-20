import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Film } from 'lucide-react';
import { ANIMATED_TUTORIALS } from '../data/docsData';

interface RawReadmeViewerProps {
  markdown: string;
  onDownloadReadme: () => void;
}

export function RawReadmeViewer({ markdown, onDownloadReadme }: RawReadmeViewerProps) {
  const [copied, setCopied] = useState(false);

  const lineCount = markdown.split('\n').length;
  const byteSize = new Blob([markdown]).size;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
    } catch {
      // Clipboard fallback
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="py-10" aria-label="Raw GitHub README.md source">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#e6e9ef]">
            GitHub README.md Source
          </h2>
          <p className="mt-1 text-xs text-[#8b93a7] font-mono tabular-nums">
            README.md · {lineCount} lines · {(byteSize / 1024).toFixed(1)} KB · 4 embedded GIF assets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-md border border-[#262b36] bg-[#1f2531] px-4 py-2 text-xs font-semibold text-[#e6e9ef] transition-colors hover:bg-[#2a3244] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#22c55e]" aria-hidden="true" />
                <span>Copied README.md</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[#8b93a7]" aria-hidden="true" />
                <span>Copy Markdown</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDownloadReadme}
            className="inline-flex items-center gap-2 rounded-md bg-[#0369a1] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0284c7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download README.md</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Markdown Source Box */}
        <div className="overflow-hidden rounded-lg border border-[#262b36] bg-[#131720] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#262b36] bg-[#171a21] px-4 py-2.5 text-xs text-[#8b93a7]">
            <span className="inline-flex items-center gap-2 font-mono text-[#e6e9ef]">
              <FileText className="h-3.5 w-3.5 text-[#00d4ff]" aria-hidden="true" />
              README.md
            </span>
            <span className="font-mono">GitHub-Flavored Markdown</span>
          </div>
          <pre className="max-h-[680px] overflow-auto p-4 font-mono text-xs leading-relaxed text-[#e6e9ef]">
            <code>{markdown}</code>
          </pre>
        </div>

        {/* Repository Bundle Checklist */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-[#262b36] bg-[#171a21] p-5">
            <h3 className="text-sm font-semibold text-[#e6e9ef]">Repository Asset Tree</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#8b93a7]">
              Commit these files with the exact folder layout so every animated tutorial GIF renders automatically on GitHub.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-md border border-[#262b36] bg-[#0b0d12] p-3 font-mono text-[11px] leading-relaxed text-[#e6e9ef]">
{`RamPamPam/
├── README.md
├── RAM_226ca14a.py
└── docs/
    └── media/
        ├── rampampam-hero-demo.gif
        ├── install-walkthrough.gif
        ├── treemap-duplicates-tutorial.gif
        └── ram-snapshot-diff.gif`}
            </pre>
          </div>

          <div className="rounded-lg border border-[#262b36] bg-[#171a21] p-5">
            <h3 className="text-sm font-semibold text-[#e6e9ef]">Download Individual Assets</h3>
            <ul className="mt-3 divide-y divide-[#262b36]">
              <li className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 truncate font-mono text-[#e6e9ef]">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#00d4ff]" aria-hidden="true" />
                  RAM_226ca14a.py
                </span>
                <a
                  href="/assets/aistudio/RAM_226ca14a.py"
                  download="RAM_226ca14a.py"
                  className="font-medium text-[#00d4ff] hover:underline whitespace-nowrap shrink-0"
                >
                  Download
                </a>
              </li>
              {ANIMATED_TUTORIALS.map((tut) => (
                <li key={tut.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 truncate font-mono text-[#e6e9ef]">
                    <Film className="h-3.5 w-3.5 shrink-0 text-[#a855f7]" aria-hidden="true" />
                    {tut.githubPath.split('/').pop()}
                  </span>
                  <a
                    href={tut.gifSrc}
                    download={tut.githubPath.split('/').pop()}
                    className="font-medium text-[#00d4ff] hover:underline whitespace-nowrap shrink-0"
                  >
                    Download
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}
