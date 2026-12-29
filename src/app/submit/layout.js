// Page title and description for search results (the page itself is a client component)
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Submit Your Manuscript",
  description: "Submit your artificial intelligence or machine learning research to JAIEID: open access, double-blind peer review, DOI assignment and decisions within 10-14 days.",
  path: "/submit",
});

export default function Layout({ children }) {
  return children;
}
