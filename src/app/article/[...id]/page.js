
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { journalInfo } from "@/data/journal";
import { ArticleJsonLd, articleSeo, highwireMeta, authorSurname } from "@/components/ArticleSEO";
import { BreadcrumbSchema } from "@/components/SchemaOrg";

// Published articles change rarely: rebuild each page at most every 5 minutes (ISR).
// No pages are built ahead of time; each one is rendered on its first visit and then cached.
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

// Fetches the article once per request, shared by generateMetadata and the page
const getArticle = cache(async (idArray) => {
  try {
    const parts = (Array.isArray(idArray) ? idArray : [idArray]).map((p) => encodeURIComponent(String(p)));
    const apiPath = parts.length === 3
      ? `/api/articles/by-slug/${parts.join("/")}`
      : parts.length === 1 ? `/api/articles/${parts[0]}` : null;
    if (!apiPath) return null;

    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${apiPath}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const article = await res.json();
    // Only published articles have public pages
    return article && article.status === "published" ? article : null;
  } catch (error) {
    console.error("Error fetching article:", error);
    return null;
  }
});

export async function generateMetadata({ params }) {
  const { id } = await params;
  const article = await getArticle(id);

  if (!article) {
    return { title: "Article Not Found", robots: { index: false, follow: true } };
  }

  const seo = articleSeo(article);
  const description = String(article.abstract || "").replace(/\s+/g, " ").trim().slice(0, 300);

  return {
    title: article.title,
    description,
    keywords: seo.keywords,
    authors: seo.authorNames.map((name) => ({ name })),
    alternates: { canonical: seo.canonicalPath },
    openGraph: {
      title: article.title,
      description,
      type: "article",
      url: seo.canonicalPath,
      authors: seo.authorNames,
      ...(seo.pubDate && { publishedTime: seo.pubDate.toISOString() }),
      ...(seo.keywords.length && { tags: seo.keywords }),
      images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: article.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: ["/twitter-image.jpg"],
    },
    // Google Scholar (Highwire Press) tags
    other: highwireMeta(article),
  };
}

export default async function ArticlePage({ params }) {
  const { id } = await params;
  const article = await getArticle(id);

  // Real 404 status for unknown or unpublished articles (see src/app/not-found.js)
  if (!article) notFound();

  const seo = articleSeo(article);
  const dateStr = seo.pubDate
    ? seo.pubDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Date not available";
  const pdfLink = seo.pdfUrl || null;

  // "Surname, Surname. (2026). Title. JAIEID, Vol 1, Issue 1. https://doi.org/..."
  const citationAuthors = seo.authors.map(authorSurname).filter(Boolean);
  const citation = [
    citationAuthors.length ? `${citationAuthors.join(", ")}.` : "",
    `(${seo.year || "n.d."}).`,
    `${String(article.title || "").replace(/\.$/, "")}.`,
    `${journalInfo.shortTitle}${article.issue ? `, ${article.issue}` : ""}.`,
    seo.doi ? `https://doi.org/${seo.doi}` : "",
  ].filter(Boolean).join(" ");

  // Breadcrumb: Home / Volume 1, Issue 2 / Article title
  const issueHref = seo.volume && seo.issue
    ? `/current-issue?volume=${seo.volume}&issue=${seo.issue}`
    : "/archive";
  const issueLabel = seo.volume && seo.issue ? `Volume ${seo.volume}, Issue ${seo.issue}` : "Archive";
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: issueLabel, url: issueHref },
    { name: String(article.title || "Article"), url: seo.canonicalPath },
  ];

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 pt-10">
      <ArticleJsonLd article={article} />
      <div className="mx-auto max-w-[1000px] px-4 sm:px-6">
        {/* Breadcrumb */}
        <BreadcrumbSchema items={breadcrumbs} />
        <nav aria-label="Breadcrumb" className="mb-8 flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-emerald-700">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={issueHref} className="hover:text-emerald-700">
            {issueLabel}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="max-w-[200px] truncate text-slate-900">
            {article.title}
          </span>
        </nav>

        {/* Main Content Card */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/50">
          {/* Header Section */}
          <div className="border-b border-slate-100 bg-slate-50/50 px-8 py-10 md:px-12 md:py-14">
            <div className="mb-6 flex flex-wrap gap-3">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Original Article
              </span>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Open Access
              </span>
            </div>

            <h1 className="font-serif text-3xl font-bold leading-tight text-slate-900 md:text-4xl lg:text-5xl">
              {article.title}
            </h1>

            <div className="mt-8 space-y-4">
              {/* Authors */}
              <div className="flex flex-wrap gap-x-1 text-sm font-medium leading-relaxed text-slate-700 md:text-base">
                {Array.isArray(article.authors) ? (
                  article.authors.map((author, idx) => {
                    const name =
                      typeof author === "string"
                        ? author
                        : `${author.firstName} ${author.lastName}`;
                    return (
                      <span key={idx} className="group relative mr-1">
                        <span className="border-b border-dashed border-slate-400 decoration-slate-400 group-hover:border-emerald-500 group-hover:text-emerald-700">
                          {name}
                        </span>
                        {idx < article.authors.length - 1 && ","}
                      </span>
                    );
                  })
                ) : (
                  <span>{article.authors}</span>
                )}
              </div>

              {/* Minimal Metadata Row */}
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                <div className="flex items-center gap-2">
                   <span>Published: {dateStr}</span>
                </div>
                 {seo.doi && (
                    <>
                    <span className="h-1 w-1 rounded-full bg-slate-300"></span>
                    <div className="flex items-center gap-2">
                        <span>DOI:</span>
                        <a href={`https://doi.org/${seo.doi}`} className="text-emerald-700 hover:underline normal-case">
                        {seo.doi}
                        </a>
                    </div>
                    </>
                 )}
                 {article.issue && (
                     <>
                     <span className="h-1 w-1 rounded-full bg-slate-300"></span>
                     <span>{article.issue}</span>
                     </>
                 )}
              </div>
            </div>
          </div>

          <div className="grid gap-10 px-8 py-10 md:grid-cols-[1fr_260px] md:px-12">
            {/* Left Column: Abstract & Content */}
            <div className="space-y-10">
              <section>
                <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-slate-900">
                  Abstract
                </h2>
                <div className="rounded-2xl border-l-4 border-emerald-500 bg-slate-50 p-6 text-base leading-relaxed text-slate-700">
                  {article.abstract}
                </div>
              </section>

              {seo.keywords.length > 0 && (
                <section>
                  <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-slate-900">
                    Keywords
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {seo.keywords.map((k, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm"
                      >
                        {k}
                      </span>
                    ))}
                  </div>
                </section>
              )}
              
              {article.fullTextHtml && (
                <section id="full-text">
                  <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-slate-900">
                    Full Text
                  </h2>
                  {/* Sanitized by the API when the proof was approved */}
                  <div
                    className="paper-html rounded-2xl border border-slate-200 bg-white p-6 md:p-8"
                    dangerouslySetInnerHTML={{ __html: article.fullTextHtml }}
                  />
                </section>
              )}

               <div className="mt-8 rounded-xl bg-blue-50 p-6 text-sm text-blue-900 border border-blue-100">
                   <strong>How to Cite:</strong>
                   <p className="mt-2 font-mono text-xs select-all bg-white p-3 rounded border border-blue-100 break-words">
                       {citation}
                   </p>
               </div>
            </div>

            {/* Right Column: Actions & Details */}
            <div className="space-y-8">
              {/* PDF Download Widget */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="h-5 w-5"
                    >
                      <path d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0016.5 9h-1.875a1.875 1.875 0 01-1.875-1.875V5.25A3.75 3.75 0 009 1.5H5.625z" />
                      <path d="M12.971 1.816A5.23 5.23 0 0114.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 013.434 1.279 9.768 9.768 0 00-6.963-6.963z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-500">
                      Full Text
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      PDF Format
                    </div>
                  </div>
                </div>
                {pdfLink ? (
                  <a
                    href={pdfLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-emerald-600 hover:shadow-emerald-900/20"
                  >
                    <span>View / Download</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-4 w-4"
                    >
                      <path
                        fillRule="evenodd"
                        d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </a>
                ) : (
                  <button disabled className="w-full cursor-not-allowed rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-400">
                    PDF Not Available
                  </button>
                )}
              </div>

               {/* Journal Info Widget */}
               <div className="rounded-2xl border border-slate-100 bg-white p-5 text-center">
                   <h3 className="mb-1 text-sm font-bold text-slate-900">{journalInfo.shortTitle}</h3>
                   <div className="text-xs text-slate-500 mb-3">{journalInfo.issn}</div>
                   <Link href="/about" className="text-xs font-bold text-emerald-700 hover:underline">About the Journal</Link>
               </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
