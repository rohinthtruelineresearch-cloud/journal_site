// Page title and description for search results (the page itself is a client component)
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Contact the Editorial Office",
  description: "Contact the editorial office of the Journal of AI Enabled Innovation and Discovery (JAIEID) about submissions, peer review, publication and partnerships.",
  path: "/contact",
});

export default function Layout({ children }) {
  return children;
}
