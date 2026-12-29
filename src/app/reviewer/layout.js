// Page title and description for search results (the page itself is a client component)
export const metadata = {
  title: "Reviewer Dashboard",
  description: "Your JAIEID review assignments.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return children;
}
