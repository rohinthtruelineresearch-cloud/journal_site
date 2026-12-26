// Shown instantly while a page loads. Server-rendered HTML and CSS only (no JavaScript),
// so it appears even before the page's scripts arrive. Styles: .jaieid-loader-dot in globals.css.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <div className="flex items-center gap-2" aria-hidden="true">
          <span className="jaieid-loader-dot" />
          <span className="jaieid-loader-dot" />
          <span className="jaieid-loader-dot" />
        </div>
        <p className="max-w-xs text-balance text-sm font-semibold leading-snug text-emerald-700 sm:max-w-md">
          Journal of AI Enabled Innovation and Discovery
        </p>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}
