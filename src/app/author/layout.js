// Page title and description for search results (the page itself is a client component)
export const metadata = {
  title: "Author Dashboard",
  description: "Track your JAIEID submissions.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return children;
}
