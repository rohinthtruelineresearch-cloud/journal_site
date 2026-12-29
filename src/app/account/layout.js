// Page title and description for search results (the page itself is a client component)
export const metadata = {
  title: "My Account",
  description: "Your JAIEID account.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return children;
}
