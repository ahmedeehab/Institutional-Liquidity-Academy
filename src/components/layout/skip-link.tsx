/** First focusable element: jumps keyboard and screen-reader users past the navigation. */
export function SkipLink({ target = 'main-content' }: { target?: string }) {
  return (
    <a
      href={`#${target}`}
      className="fixed top-2 left-2 z-[100] -translate-y-20 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow transition-transform focus:translate-y-0 focus-visible:outline-none"
    >
      Skip to content
    </a>
  );
}
