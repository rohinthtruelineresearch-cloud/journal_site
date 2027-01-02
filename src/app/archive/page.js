import Link from "next/link";
import { journalInfo } from "@/data/journal";
import { pageMetadata } from "@/lib/seo";
import { getIssues, issuePath, formatMonthYear, jsonLd, SITE_URL } from "@/lib/publicData";

// Rendered on the server and rebuilt at most every 5 minutes, so every issue link is in the HTML
export const revalidate = 300;

export const metadata = pageMetadata({
  title: "Archive: All Volumes and Issues",
  description: `Browse every published volume and issue of the ${journalInfo.title} (${journalInfo.shortTitle}), an open access, peer-reviewed AI research journal.`,
  path: "/archive",
});

export default async function ArchivePage() {
  const issues = await getIssues();

  // Group issues by volume, newest volume first
  const volumes = [];
  for (const issue of issues || []) {
    let group = volumes.find((v) => v.volume === issue.volume);
    if (!group) volumes.push((group = { volume: issue.volume, issues: [] }));
    group.issues.push(issue);
  }

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Archive", item: `${SITE_URL}/archive` },
    ],
  };

  return (
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs) }} />

      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          List of issues from {journalInfo.title}
        </h1>
        <p className="mt-2 text-slate-600">Browse the list of issues and latest articles.</p>
      </div>

      <div className="rounded-sm border border-slate-200">
        <div className="border-b border-slate-100 bg-slate-50/50 p-4">
          <Link href="/current-issue" className="text-sm font-bold text-blue-900 hover:underline">
            Latest articles
          </Link>
        </div>

        {issues === null ? (
          <p className="p-6 text-sm text-slate-600">The archive could not be loaded. Please try again shortly.</p>
        ) : volumes.length === 0 ? (
          <p className="p-6 text-sm text-slate-600">No issues have been published yet.</p>
        ) : (
          volumes.map((group, index) => {
            const year = new Date(group.issues[0].publicationDate).getUTCFullYear();
            return (
              // <details> opens and closes without JavaScript, and its links are always in the HTML
              <details key={group.volume} open={index === 0} className="group border-b border-slate-200 last:border-0">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-4 text-left transition hover:bg-slate-50 group-open:bg-blue-50/30 [&::-webkit-details-marker]:hidden">
                  <h2 className="text-sm font-bold text-blue-900">
                    Volume {group.volume}{Number.isFinite(year) ? ` (${year})` : ""}
                  </h2>
                  <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-sm leading-none text-white">
                    <span className="group-open:hidden">+</span>
                    <span className="hidden group-open:inline">&minus;</span>
                  </span>
                </summary>
                <ul className="bg-white">
                  {group.issues.map((issue) => (
                    <li key={issue._id || `${issue.volume}-${issue.issue}`} className="border-t border-slate-100 px-4 py-3 pl-8">
                      <Link href={issuePath(issue.volume, issue.issue)} className="group/link flex flex-wrap items-center gap-3">
                        <span className="text-sm font-bold text-blue-900 group-hover/link:underline">
                          Volume {issue.volume}, Issue {issue.issue}
                          {issue.title && issue.title !== `Volume ${issue.volume}, Issue ${issue.issue}` ? `: ${issue.title}` : ""}
                        </span>
                        <span className="text-xs text-slate-300" aria-hidden="true">|</span>
                        <span className="text-sm text-slate-900">{formatMonthYear(issue.publicationDate)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })
        )}
      </div>
    </div>
  );
}
