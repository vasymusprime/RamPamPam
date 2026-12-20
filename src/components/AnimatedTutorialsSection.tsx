import { ANIMATED_TUTORIALS } from '../data/docsData';
import { AnimatedGifFigure } from './AnimatedGifFigure';

export function AnimatedTutorialsSection() {
  // Hero displays rampampam-hero-demo.gif and VisualInstallSection displays install-walkthrough.gif;
  // showcase the two deep-dive workflow GIFs here so every animation on the page is unique.
  const workflowTutorials = ANIMATED_TUTORIALS.filter(
    (t) => t.id !== 'visual-install' && t.id !== 'scan-treemap'
  );

  return (
    <section id="tutorials" className="scroll-mt-20 border-t border-[#262b36] py-16">
      <div className="mb-10 max-w-2xl">
        <p className="text-sm font-medium text-[#00d4ff]">Animated README media assets</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#e6e9ef] sm:text-3xl">
          How RamPamPam Works — Animated Walkthroughs
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[#8b93a7]">
          Every animation below is a real, self-contained looping GIF stored under{' '}
          <code className="font-mono text-xs text-[#e6e9ef]">docs/media/</code> and embedded directly in{' '}
          <code className="font-mono text-xs text-[#e6e9ef]">README.md</code> for native GitHub rendering.
        </p>
      </div>

      <div className="space-y-14">
        {workflowTutorials.map((tut, idx) => {
          const mediaFirst = idx % 2 === 1;
          return (
            <article
              key={tut.id}
              className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center"
            >
              <div className={`space-y-5 lg:col-span-5 ${mediaFirst ? 'lg:order-2' : ''}`}>
                <div className="text-xs font-mono text-[#8b93a7]">
                  <span>Tutorial {tut.number}</span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span>Looping GIF</span>
                </div>
                <h3 className="text-xl font-bold tracking-tight text-[#e6e9ef]">
                  {tut.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#8b93a7]">{tut.summary}</p>

                <dl className="divide-y divide-[#262b36] border-y border-[#262b36]">
                  {tut.highlights.map((h) => (
                    <div key={h.label} className="py-3">
                      <dt className="text-xs font-semibold text-[#e6e9ef]">{h.label}</dt>
                      <dd className="mt-1 text-xs leading-relaxed text-[#8b93a7]">{h.detail}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className={`lg:col-span-7 ${mediaFirst ? 'lg:order-1' : ''}`}>
                <AnimatedGifFigure
                  src={tut.gifSrc}
                  githubPath={tut.githubPath}
                  alt={tut.alt}
                  caption={`${tut.number}. ${tut.title}`}
                />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
