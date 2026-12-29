// Served at /sitemap.xml for https://www.jaieid.com. Rebuilt at most once an hour.
import { SITE_URL, getIssues, getPublishedArticles, articlePath, issuePath } from "@/lib/publicData";

export const revalidate = 3600;

const validDate = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

const newest = (dates) => dates.filter(Boolean).sort((a, b) => b - a)[0];

export default async function sitemap() {
  const [issues, articles] = await Promise.all([getIssues(), getPublishedArticles()]);

  const articleRoutes = (articles || []).map((article) => ({
    url: `${SITE_URL}${articlePath(article)}`,
    lastModified: validDate(article.updatedAt) || validDate(article.publishedDate),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const issueRoutes = (issues || []).map((issue) => ({
    // "&amp;": sitemap.xml is XML, and Next.js writes this value into it without escaping
    url: `${SITE_URL}${issuePath(issue.volume, issue.issue).replace("&", "&amp;")}`,
    lastModified: validDate(issue.updatedAt) || validDate(issue.publicationDate),
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  // Pages that list articles changed when the newest article or issue did
  const latestContent = newest([...articleRoutes, ...issueRoutes].map((r) => r.lastModified));

  // Pages whose text rarely changes carry no date: a date that is always "today" is ignored
  const staticRoutes = [
    { path: "", priority: 1, changeFrequency: "weekly", lastModified: latestContent },
    { path: "/current-issue", priority: 0.9, changeFrequency: "weekly", lastModified: latestContent },
    { path: "/archive", priority: 0.8, changeFrequency: "weekly", lastModified: latestContent },
    { path: "/about", priority: 0.6, changeFrequency: "monthly" },
    { path: "/guidelines", priority: 0.7, changeFrequency: "monthly" },
    { path: "/submit", priority: 0.7, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  ].map(({ path, ...rest }) => ({ url: `${SITE_URL}${path || "/"}`, ...rest }));

  return [...staticRoutes, ...issueRoutes, ...articleRoutes];
}
