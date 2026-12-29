// Search-engine and Google Scholar data for a published article (server components only).
//
//   articleSeo(article)       -> { canonicalPath, pdfUrl, doi, authors, ... } shared values
//   highwireMeta(article)     -> Highwire Press "citation_*" tags for generateMetadata().other
//   <ArticleJsonLd article /> -> Schema.org ScholarlyArticle JSON-LD
import { journalInfo } from "@/data/journal";

const SITE_URL = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://www.jaieid.com").replace(/\/+$/, "");
const API_URL = () => (process.env.NEXT_PUBLIC_API_URL || "https://api.jaeid.trueline.dpdns.org").replace(/\/+$/, "");

// A DOI is "10.<registrant>/<suffix>"; anything else is not linked to doi.org
export const isValidDoi = (doi) => typeof doi === "string" && /^10\.\d{4,9}\/\S+$/.test(doi.trim());

const authorName = (a) => (typeof a === "string" ? a.trim() : [a?.firstName, a?.lastName].filter(Boolean).join(" ").trim());

// Surname for citations: the stored last name, otherwise the last word of the full name
export const authorSurname = (a) => {
  if (typeof a === "string") {
    const parts = a.trim().split(/\s+/);
    return parts[parts.length - 1] || "";
  }
  return (a?.lastName || authorName(a).split(/\s+/).pop() || "").trim();
};

const absoluteFileUrl = (url) => {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL()}${url.startsWith("/") ? "" : "/"}${url}`;
};

export function articleSeo(article) {
  const volume = article.issue?.match(/Vol\s*(\d+)/i)?.[1] || null;
  const issue = article.issue?.match(/Issue\s*(\d+)/i)?.[1] || null;
  const canonicalPath = article.articleNumber && volume && issue
    ? `/article/volume${volume}/issue${issue}/article${article.articleNumber}`
    : `/article/${article._id}`;
  const pubDate = article.publishedDate ? new Date(article.publishedDate) : null;
  const validDate = pubDate && !Number.isNaN(pubDate.getTime()) ? pubDate : null;
  const authors = (Array.isArray(article.authors) ? article.authors : [])
    .slice()
    .sort((a, b) => (a?.order || 0) - (b?.order || 0))
    .filter((a) => authorName(a));
  return {
    volume,
    issue,
    canonicalPath,
    canonicalUrl: `${SITE_URL()}${canonicalPath}`,
    pdfUrl: absoluteFileUrl(article.pdfUrl),
    doi: isValidDoi(article.doi) ? article.doi.trim() : null,
    pubDate: validDate,
    year: validDate ? validDate.getFullYear() : null,
    authors,
    authorNames: authors.map(authorName),
    keywords: (article.keywords || []).map((k) => String(k).trim()).filter(Boolean),
  };
}

// Highwire Press tags (read by Google Scholar). Arrays become one tag per value.
export function highwireMeta(article) {
  const seo = articleSeo(article);
  const tags = {
    citation_title: article.title,
    citation_author: seo.authorNames,
    citation_journal_title: journalInfo.title,
    citation_journal_abbrev: journalInfo.shortTitle,
    citation_publisher: "Trueline Publisher",
    citation_language: "en",
    citation_abstract_html_url: seo.canonicalUrl,
  };
  if (seo.pubDate) {
    // Google Scholar expects YYYY/MM/DD
    const d = seo.pubDate;
    tags.citation_publication_date = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  if (seo.volume) tags.citation_volume = seo.volume;
  if (seo.issue) tags.citation_issue = seo.issue;
  if (article.articleNumber) tags.citation_firstpage = String(article.articleNumber);
  if (seo.pdfUrl) tags.citation_pdf_url = seo.pdfUrl;
  if (seo.doi) tags.citation_doi = seo.doi;
  if (seo.keywords.length) tags.citation_keywords = seo.keywords.join("; ");
  if (/^\d{4}-\d{3}[\dX]$/.test(journalInfo.issn)) tags.citation_issn = journalInfo.issn;
  return tags;
}

export function scholarlyArticleJsonLd(article) {
  const seo = articleSeo(article);
  const site = SITE_URL();
  return {
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    "@id": seo.canonicalUrl,
    url: seo.canonicalUrl,
    mainEntityOfPage: seo.canonicalUrl,
    headline: String(article.title || "").slice(0, 110),
    name: article.title,
    abstract: article.abstract,
    description: String(article.abstract || "").slice(0, 300),
    inLanguage: "en",
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    ...(seo.pubDate && { datePublished: seo.pubDate.toISOString() }),
    ...(article.updatedAt && { dateModified: new Date(article.updatedAt).toISOString() }),
    author: seo.authors.map((a) => ({
      "@type": "Person",
      name: authorName(a),
      ...(typeof a === "object" && a.institution && { affiliation: { "@type": "Organization", name: a.institution } }),
      ...(typeof a === "object" && a.orcid && { sameAs: `https://orcid.org/${a.orcid}` }),
    })),
    ...(seo.keywords.length && { keywords: seo.keywords.join(", ") }),
    ...(seo.doi && {
      identifier: { "@type": "PropertyValue", propertyID: "DOI", value: seo.doi },
      sameAs: `https://doi.org/${seo.doi}`,
    }),
    ...(seo.pdfUrl && {
      encoding: { "@type": "MediaObject", encodingFormat: "application/pdf", contentUrl: seo.pdfUrl },
    }),
    publisher: {
      "@type": "Organization",
      "@id": `${site}/#publisher`,
      name: "Trueline Publisher",
      logo: { "@type": "ImageObject", url: `${site}/logo.png`, width: 512, height: 512 },
    },
    image: `${site}/og-image.jpg`,
    isPartOf: {
      "@type": "PublicationIssue",
      ...(seo.volume && seo.issue && { "@id": `${site}/current-issue?volume=${seo.volume}&issue=${seo.issue}` }),
      ...(seo.issue && { issueNumber: seo.issue }),
      isPartOf: {
        "@type": ["PublicationVolume", "Periodical"],
        name: journalInfo.title,
        alternateName: journalInfo.shortTitle,
        ...(seo.volume && { volumeNumber: seo.volume }),
        url: site,
      },
    },
  };
}

// JSON inside <script> must not be able to close the tag
const safeJson = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

export function ArticleJsonLd({ article }) {
  if (!article) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJson(scholarlyArticleJsonLd(article)) }}
    />
  );
}
