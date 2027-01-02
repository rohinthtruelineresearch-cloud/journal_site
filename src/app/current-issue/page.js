import Link from "next/link";
import { notFound } from "next/navigation";
import { journalInfo } from "@/data/journal";
import { pageMetadata } from "@/lib/seo";
import {
  getIssues,
  getPublishedArticles,
  articlesInIssue,
  articlePath,
  issuePath,
  authorDisplayName,
  fileUrl,
  formatMonthYear,
  jsonLd,
  SITE_URL,
} from "@/lib/publicData";

// /current-issue                     -> the latest issue
// /current-issue?volume=1&issue=2    -> that issue
// Rendered on the server so article titles, authors, abstracts and links are in the HTML.

const toNumber = (value) => {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : null;
};

async function loadIssue(searchParams) {
  const params = await searchParams;
  const asked = params?.volume !== undefined || params?.issue !== undefined;
  const volume = toNumber(params?.volume);
  const number = toNumber(params?.issue);

  // Bad or half-given numbers are not an issue page
  if (asked && (volume === null || number === null)) return { missing: true };

  const issues = await getIssues();
  if (issues === null) return { unavailable: true, volume, number };

  const index = asked
    ? issues.findIndex((i) => i.volume === volume && i.issue === number)
    : 0;
  const found = issues[index];
  if (!found) return asked ? { missing: true } : { empty: true };
  // A title that only repeats the numbers ("Volume 1, Issue 1") is not shown
  const issue = found.title === `Volume ${found.volume}, Issue ${found.issue}` ? { ...found, title: "" } : found;

  return {
    issue,
    isLatest: index === 0,
    asked,
    // issues are sorted newest first
    newer: index > 0 ? issues[index - 1] : null,
    older: index < issues.length - 1 ? issues[index + 1] : null,
  };
}

export async function generateMetadata({ searchParams }) {
  const data = await loadIssue(searchParams);
  if (data.missing) return { title: "Issue Not Found", robots: { index: false, follow: true } };
  if (!data.issue) {
    return pageMetadata({
      title: "Current Issue",
      description: `The latest issue of the ${journalInfo.title} (${journalInfo.shortTitle}).`,
      path: "/current-issue",
    });
  }

  const { issue, asked } = data;
  const label = `Volume ${issue.volume}, Issue ${issue.issue}`;
  const month = formatMonthYear(issue.publicationDate);
  const path = asked ? issuePath(issue.volume, issue.issue) : "/current-issue";
  const description = (issue.description ||
    `Peer-reviewed research articles published in ${label}${month ? ` (${month})` : ""} of the ${journalInfo.title}.`
  ).slice(0, 300);

  return pageMetadata({
    title: asked ? `${label}${issue.title ? `: ${issue.title}` : ""}` : `Current Issue: ${label}`,
    description,
    path,
  });
}

function IssueNav({ issue, label, direction }) {
  if (!issue) {
    return (
      <span className="rounded px-3 py-1.5 text-xs font-medium text-slate-400" aria-disabled="true">
        {label}
      </span>
    );
  }
  return (
    <Link
      href={issuePath(issue.volume, issue.issue)}
      rel={direction}
      className="rounded px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:shadow-sm"
    >
      {label}
    </Link>
  );
}

export default async function CurrentIssuePage({ searchParams }) {
  const data = await loadIssue(searchParams);
  if (data.missing) notFound();

  if (data.unavailable || data.empty) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-12 text-center">
        <h1 className="font-serif text-3xl font-bold text-slate-900">Current Issue</h1>
        <p className="text-slate-600">
          {data.unavailable
            ? "This issue could not be loaded. Please try again shortly."
            : "No issues have been published yet."}
        </p>
        <Link href="/archive" className="text-sm font-semibold text-emerald-700 hover:underline">
          Browse the archive
        </Link>
      </div>
    );
  }

  const { issue, isLatest, newer, older } = data;
  const articles = articlesInIssue(await getPublishedArticles(), issue.volume, issue.issue);
  const label = `Volume ${issue.volume}, Issue ${issue.issue}`;
  const year = new Date(issue.publicationDate).getUTCFullYear();
  const month = formatMonthYear(issue.publicationDate);
  const pageUrl = `${SITE_URL}${issuePath(issue.volume, issue.issue)}`;

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "PublicationIssue",
      "@id": pageUrl,
      url: pageUrl,
      issueNumber: String(issue.issue),
      ...(issue.title && { name: issue.title }),
      ...(issue.publicationDate && { datePublished: new Date(issue.publicationDate).toISOString().slice(0, 10) }),
      isPartOf: {
        "@type": "PublicationVolume",
        volumeNumber: String(issue.volume),
        isPartOf: { "@type": "Periodical", name: journalInfo.title, url: SITE_URL },
      },
      hasPart: articles.map((a) => ({
        "@type": "ScholarlyArticle",
        headline: String(a.title || "").slice(0, 110),
        url: `${SITE_URL}${articlePath(a)}`,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Archive", item: `${SITE_URL}/archive` },
        { "@type": "ListItem", position: 3, name: label, item: pageUrl },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-white pb-20 text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />

      <nav aria-label="Breadcrumb" className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
        <ol className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-2">
          <li><Link href="/" className="hover:text-teal-700 hover:underline">{journalInfo.shortTitle}</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/archive" className="hover:text-teal-700 hover:underline">Archive</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-slate-500">{label}</li>
        </ol>
      </nav>

      <div className="mx-auto max-w-[1200px] px-4 py-8">
        <div className="mb-4">
          <Link href="/archive" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-brand-teal">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Back to all issues
          </Link>
        </div>

        <div className="mb-8 flex flex-col gap-6 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="flex gap-6">
            <div className="hidden h-32 w-24 shrink-0 overflow-hidden rounded-sm border border-slate-100 shadow-md md:block">
              <img src="/journal-cover.jpg" alt={`${journalInfo.title} cover`} width={96} height={128} className="h-full w-full object-cover" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-bold text-slate-900 md:text-4xl">
                {label}{Number.isFinite(year) ? `, ${year}` : ""}
              </h1>
              {issue.title && <p className="text-lg font-medium text-slate-700">{issue.title}</p>}
              <p className="text-sm text-slate-500">
                {month}{isLatest ? " · Latest issue" : ""}
              </p>
              <p className="max-w-2xl text-sm text-slate-600">
                {issue.description || "This issue contains articles that are final and fully citable."}
              </p>
            </div>
          </div>

          <nav aria-label="Other issues" className="flex items-center gap-1 self-start rounded bg-slate-100 p-1 md:self-end">
            <IssueNav issue={older} label="Previous issue" direction="prev" />
            <div className="h-4 w-px bg-slate-300" aria-hidden="true" />
            <IssueNav issue={newer} label="Next issue" direction="next" />
          </nav>
        </div>

        {articles.length === 0 ? (
          <div className="rounded bg-slate-50 py-12 text-center italic text-slate-500">
            No articles found for this issue.
          </div>
        ) : (
          <div className="space-y-8">
            {articles.map((paper, idx) => {
              const href = articlePath(paper);
              const authors = (Array.isArray(paper.authors) ? paper.authors : [])
                .slice()
                .sort((a, b) => (a?.order || 0) - (b?.order || 0));
              const pdf = /^https?:\/\//i.test(fileUrl(paper.pdfUrl)) ? fileUrl(paper.pdfUrl) : "";
              const dateStr = formatMonthYear(paper.publishedDate);

              return (
                <article key={paper._id || idx} className="flex gap-4 border-b border-slate-100 pb-8 pl-4 last:border-0">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden="true" />
                      <span className="font-medium uppercase tracking-wide">Research article</span>
                      <span aria-hidden="true">•</span>
                      <span>Article {paper.articleNumber || idx + 1}</span>
                      {dateStr && (
                        <>
                          <span aria-hidden="true">•</span>
                          <time dateTime={new Date(paper.publishedDate).toISOString().slice(0, 10)}>{dateStr}</time>
                        </>
                      )}
                    </div>

                    <h2 className="font-serif text-lg font-medium text-brand-teal sm:text-xl">
                      <Link href={href} className="hover:underline">{paper.title}</Link>
                    </h2>

                    {authors.length > 0 && (
                      <p className="text-sm leading-relaxed text-slate-600">
                        {authors.map((author, i) => (
                          <span key={i}>
                            {authorDisplayName(author)}
                            {author?.isCorresponding && <sup className="font-bold text-emerald-700" title="Corresponding author">*</sup>}
                            {i < authors.length - 1 && ", "}
                          </span>
                        ))}
                      </p>
                    )}

                    <details className="group pt-2">
                      <summary className="flex w-fit cursor-pointer list-none items-center gap-4 text-xs font-medium text-slate-600 [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center gap-1 hover:text-brand-teal group-open:font-bold group-open:text-brand-teal">
                          Abstract
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3 transition-transform group-open:rotate-180" aria-hidden="true">
                            <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </span>
                      </summary>
                      <div className="animate-slide-down mt-4 border-l-4 border-brand-teal bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Abstract</h3>
                        {paper.abstract || "No abstract available for this article."}
                      </div>
                    </details>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold">
                      <Link href={href} className="text-slate-700 hover:text-brand-teal hover:underline">
                        View article
                      </Link>
                      {pdf && (
                        <>
                          <a href={pdf} target="_blank" rel="noopener noreferrer" className="text-slate-700 hover:text-brand-teal hover:underline">
                            View PDF
                          </a>
                          <a href={pdf} target="_blank" rel="noopener noreferrer" download className="text-brand-teal hover:underline">
                            Download PDF
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
