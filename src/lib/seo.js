// Metadata for a public page: title, description, canonical address and share previews.
// Next.js replaces (does not merge) the layout's openGraph/twitter objects when a page sets
// its own, so the share image and site name are repeated here for every page.
const SHARE_IMAGE = { url: "/og-image.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Journal of AI Enabled Innovation and Discovery (JAIEID)" };

export function pageMetadata({ title, description, path }) {
  const shareTitle = `${title} | JAIEID`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: "JAIEID",
      url: path,
      title: shareTitle,
      description,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: [{ url: "/twitter-image.jpg", width: 1200, height: 630, alt: SHARE_IMAGE.alt }],
    },
  };
}
