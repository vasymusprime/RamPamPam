import { useState } from 'react';
import { Check, Copy, Download, Film } from 'lucide-react';

interface AnimatedGifFigureProps {
  src: string;
  githubPath: string;
  alt: string;
  caption: string;
  priority?: boolean;
}

export function AnimatedGifFigure({
  src,
  githubPath,
  alt,
  caption,
  priority = false,
}: AnimatedGifFigureProps) {
  const [failed, setFailed] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const markdownSnippet = `![${alt}](${githubPath})`;

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(markdownSnippet);
    } catch {
      // Fallback for non-secure contexts
    }
    setCopiedEmbed(true);
    window.setTimeout(() => setCopiedEmbed(false), 1800);
  };

  return (
    <figure className="overflow-hidden rounded-lg border border-[#262b36] bg-[#131720]">
      <div className="relative aspect-video w-full bg-[#0b0d12]">
        {!failed ? (
          <img
            src={src}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center">
            <Film className="h-10 w-10 text-[#00d4ff]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#e6e9ef]">{caption}</p>
            <p className="font-mono text-xs text-[#8b93a7]">{githubPath}</p>
          </div>
        )}
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262b36] bg-[#171a21] px-4 py-3 text-xs">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-[#e6e9ef]">{caption}</p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[#8b93a7]">{githubPath}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyEmbed}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#1f2531] px-3 py-1.5 font-medium text-[#e6e9ef] transition-colors hover:bg-[#2a3244] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff] whitespace-nowrap shrink-0"
          >
            {copiedEmbed ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#22c55e]" aria-hidden="true" />
                <span>Embed Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
                <span>Copy Markdown</span>
              </>
            )}
          </button>
          <a
            href={src}
            download={githubPath.split('/').pop()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#262b36] bg-[#1f2531] px-3 py-1.5 font-medium text-[#e6e9ef] transition-colors hover:bg-[#2a3244] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d4ff] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#8b93a7]" aria-hidden="true" />
            <span>GIF</span>
          </a>
        </div>
      </figcaption>
    </figure>
  );
}
