import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { PLATFORM_INSTALLS, PlatformInstall } from '../data/docsData';
import { AnimatedGifFigure } from './AnimatedGifFigure';

export function VisualInstallSection() {
  const [platform, setPlatform] = useState<PlatformInstall['id']>('windows');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const active = PLATFORM_INSTALLS.find((p) => p.id === platform) ?? PLATFORM_INSTALLS[0];

  const handleCopy = async (key: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      // Clipboard fallback
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  return (
    <section id="install" className="scroll-mt-20 border-t border-[#262b36] py-16">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-[#00d4ff]">Zero third-party dependencies</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef] sm:text-3xl">
            Visual Installation Guide
          </h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#8b93a7]">
            RamPamPam runs directly on Python 3 using only the standard library. Select your operating system to copy the setup commands and watch the startup safeguard sequence.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Operating system installation instructions"
          className="inline-flex items-center gap-1 rounded-lg border border-[#262b36] bg-[#171a21] p-1 self-start md:self-auto"
        >
          {PLATFORM_INSTALLS.map((item) => {
            const isActive = item.id === platform;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setPlatform(item.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff] ${
                  isActive
                    ? 'bg-[#0369a1] text-white'
                    : 'text-[#8b93a7] hover:bg-[#1f2531] hover:text-[#e6e9ef]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: OS Steps */}
        <div className="space-y-5 lg:col-span-6">
          <div className="text-xs text-[#8b93a7]">
            <span className="font-semibold text-[#e6e9ef]">Requirements</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{active.requirements}</span>
          </div>

          <div className="space-y-4">
            {active.steps.map((step, idx) => {
              const key = `${active.id}-${idx}`;
              const isCopied = copiedKey === key;
              return (
                <div
                  key={key}
                  className="rounded-lg border border-[#262b36] bg-[#171a21] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#e6e9ef]">{step.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#8b93a7]">{step.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(key, step.command)}
                      aria-label={`Copy command for ${step.title}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#1f2531] px-2.5 py-1.5 text-xs font-medium text-[#e6e9ef] transition-colors hover:bg-[#2a3244] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff]"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center gap-2 overflow-x-auto rounded-md border border-[#262b36] bg-[#0b0d12] px-3 py-2.5">
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-[#00d4ff]" aria-hidden="true" />
                    <code className="font-mono text-xs text-[#e6e9ef] whitespace-nowrap">
                      {step.command}
                    </code>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="rounded-lg border border-[#262b36] bg-[#131720] px-4 py-3 text-xs leading-relaxed text-[#8b93a7]">
            <span className="font-semibold text-[#e6e9ef]">Platform note: </span>
            {active.note}
          </p>
        </div>

        {/* Right: Animated Visual Install GIF */}
        <div className="lg:col-span-6">
          <AnimatedGifFigure
            src="/docs/media/install-walkthrough.gif"
            githubPath="docs/media/install-walkthrough.gif"
            alt="Animated RamPamPam visual installation tutorial showing git clone, python3 launch, read-only audit hook activation, and GUI launch"
            caption="Visual Setup & Zero-Trace Boot Sequence (Real Looping GIF)"
          />
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#262b36] bg-[#171a21] p-3.5">
              <p className="font-mono text-xs font-semibold text-[#22c55e]">0 pip packages</p>
              <p className="mt-1 text-xs text-[#8b93a7]">Pure Python standard library &amp; Tkinter</p>
            </div>
            <div className="rounded-lg border border-[#262b36] bg-[#171a21] p-3.5">
              <p className="font-mono text-xs font-semibold text-[#00d4ff]">23 ops blocked</p>
              <p className="mt-1 text-xs text-[#8b93a7]">sys.addaudithook prevents disk writes</p>
            </div>
            <div className="rounded-lg border border-[#262b36] bg-[#171a21] p-3.5">
              <p className="font-mono text-xs font-semibold text-[#a855f7]">venv auto-fix</p>
              <p className="mt-1 text-xs text-[#8b93a7]">_fix_tcl_env resolves Tcl/Tk libraries</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
