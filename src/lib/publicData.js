// Public journal data for server components (archive, issue pages, sitemap).
// Fetched on the server so the issue and article links are in the HTML that search
// engines read, instead of appearing only after the page's JavaScript runs.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.jaieid.com").replace(/\/+$/, "");
// The live API keeps its original host name
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "https://api.jaeid.trueline.dpdns.org").replace(/\/+$/, "");

// Pages using this data are rebuilt at most every 5 minutes
export const REVALIDATE_SECONDS = 300;

async function getJson(path) {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) return null;
    return await res.json();
  } catch (error) {
    console.error(`Could not load ${path}:`, error.message);
    return null;
  }
}

// Published issues, newest first. null means the API could not be reached.
export async function getIssues() {
  const data = await getJson("/api/issues");
  if (!Array.isArray(data)) return null;
  return data
    .filter((i) => Number.isFinite(Number(i.volume)) && Number.isFinite(Number(i.issue)))
    .sort((a, b) => b.volume - a.volume || b.issue - a.issue);
}

// Published articles (public fields only). null means the API could not be reached.
export async function getPublishedArticles() {
  const data = await getJson("/api/articles");
  if (!Array.isArray(data)) return null;
  return data.filter((a) => a.status === "published");
}

// Articles store their issue as text, e.g. "Vol 1, Issue 2"
export function articleIssueNumbers(article) {
  const volume = article?.issue?.match(/Vol\s*(\d+)/i)?.[1];
  const issue = article?.issue?.match(/Issue\s*(\d+)/i)?.[1];
  return volume && issue ? { volume: Number(volume), issue: Number(issue) } : null;
}

export function articlePath(article) {
  const nums = articleIssueNumbers(article);
  return article.articleNumber && nums
    ? `/article/volume${nums.volume}/issue${nums.issue}/article${article.articleNumber}`
    : `/article/${article._id}`;
}

export const issuePath = (volume, issue) => `/current-issue?volume=${volume}&issue=${issue}`;

export function articlesInIssue(articles, volume, issue) {
  return (articles || [])
    .filter((a) => {
      const nums = articleIssueNumbers(a);
      return nums && nums.volume === Number(volume) && nums.issue === Number(issue);
    })
    .sort((a, b) => (Number(a.articleNumber) || 0) - (Number(b.articleNumber) || 0));
}

export const authorDisplayName = (a) =>
  typeof a === "string" ? a.trim() : [a?.firstName, a?.lastName].filter(Boolean).join(" ").trim();

export function fileUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function formatMonthYear(date) {
  const d = date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

// JSON for a <script type="application/ld+json">, with "<" escaped so text can't close the tag
export const jsonLd = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
