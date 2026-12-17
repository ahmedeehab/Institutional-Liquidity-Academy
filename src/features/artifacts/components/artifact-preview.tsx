'use client';

/**
 * The live preview: the same HTML as the HTML export, drawn in a shadow root so its print styles stay apart from the
 * app's. Long documents preview their first chapters; the exports always carry everything.
 */

import { useEffect, useRef, useState } from 'react';
import type { ArtifactRender } from '@/engines/artifacts/settings';
import type { ArtifactDocument } from '@/engines/artifacts/types';
import { cn } from '@/lib/cn';

const PREVIEW_CHAPTERS = 12;

/** The document cut to its first chapters for the preview. */
function previewOf(document: ArtifactDocument): { document: ArtifactDocument; hidden: number } {
  const starts = document.sections.flatMap((section, index) => (section.level === 1 ? [index] : []));
  if (starts.length <= PREVIEW_CHAPTERS) return { document, hidden: 0 };
  const cut = starts[PREVIEW_CHAPTERS]!;
  return {
    document: { ...document, sections: document.sections.slice(0, cut) },
    hidden: starts.length - PREVIEW_CHAPTERS,
  };
}

export function ArtifactPreview({
  document,
  render,
  className,
}: {
  document: ArtifactDocument;
  render: ArtifactRender;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState<{ document: ArtifactDocument; hidden: number } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let alive = true;
    const preview = previewOf(document);
    void import('@/engines/artifacts/render/html').then(({ htmlParts }) => {
      if (!alive) return;
      const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
      const { css, body } = htmlParts(preview.document, render);
      const more =
        preview.hidden > 0
          ? `<p class="disclaimer"><strong>The preview stops here.</strong> ${preview.hidden} more chapter${preview.hidden === 1 ? ' is' : 's are'} in every export.</p>`
          : '';
      root.innerHTML = `<style>:host{display:block;contain:content}${css}</style><div class="ila-doc">${body}${more}</div>`;
      setRendered({ document, hidden: preview.hidden });
    });
    return () => {
      alive = false;
    };
  }, [document, render]);

  // Contents links scroll inside the preview instead of changing the page's address.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onClick = (event: MouseEvent) => {
      const target = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
      const hash = target?.getAttribute('href');
      if (!target || !hash?.startsWith('#')) return;
      event.preventDefault();
      host.shadowRoot?.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    host.addEventListener('click', onClick);
    return () => host.removeEventListener('click', onClick);
  }, []);

  const ready = rendered?.document === document;
  return (
    <div className={cn('relative overflow-hidden rounded-lg border bg-white text-[#1f2328] shadow-sm', className)}>
      {!ready ? (
        <p className="absolute inset-x-0 top-6 text-center text-sm text-muted-foreground" aria-live="polite">
          Drawing the preview…
        </p>
      ) : null}
      <div ref={hostRef} data-testid="artifact-preview" aria-label={`Preview of ${document.title}`} role="region" />
    </div>
  );
}
