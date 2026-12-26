import Link from "next/link";

export const metadata = {
  title: "Page Not Found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-4 text-center animate-fade-in">
      <p className="text-sm font-bold uppercase tracking-widest text-emerald-700">404</p>
      <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
      <p className="text-slate-600">
        The page or article you are looking for does not exist or is not published yet.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/current-issue"
          className="rounded-full bg-slate-900 px-6 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Browse the current issue
        </Link>
        <Link
          href="/archive"
          className="rounded-full border border-slate-300 px-6 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          Archive
        </Link>
      </div>
    </div>
  );
}
