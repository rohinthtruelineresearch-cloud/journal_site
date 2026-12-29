// Page title and description for search results (the page itself is a client component)
export const metadata = {
  title: "Editorial Dashboard",
  description: "JAIEID editorial dashboard.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return children;
}
