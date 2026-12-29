// Schema.org structured data shared by every page (rendered in the root layout).
// The journal, its publisher and the website are linked by "@id", so search engines read
// them as one connected description instead of three unrelated ones.
import { journalInfo, contactInfo } from "@/data/journal";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.jaieid.com").replace(/\/+$/, "");
const JOURNAL_ID = `${SITE}/#journal`;
const PUBLISHER_ID = `${SITE}/#publisher`;
const WEBSITE_ID = `${SITE}/#website`;

// An ISSN is "1234-567X"; the placeholder "Under process" is left out
const hasIssn = /^\d{4}-\d{3}[\dX]$/.test(journalInfo.issn || "");

const DESCRIPTION =
  "Open access peer-reviewed journal publishing cutting-edge research in artificial intelligence, machine learning, and AI-driven innovation.";

// "<" escaped so no text can close the <script> tag
const toJson = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJson(data) }} />;
}

export function SiteSchema() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": PUBLISHER_ID,
            name: contactInfo.publisher,
            url: SITE,
            logo: { "@type": "ImageObject", url: `${SITE}/logo.png`, width: 512, height: 512 },
            contactPoint: {
              "@type": "ContactPoint",
              contactType: "editorial office",
              email: contactInfo.email,
              availableLanguage: "English",
            },
            address: { "@type": "PostalAddress", streetAddress: contactInfo.address, addressCountry: "IN" },
          },
          {
            "@type": "Periodical",
            "@id": JOURNAL_ID,
            name: journalInfo.title,
            alternateName: journalInfo.shortTitle,
            url: SITE,
            description: DESCRIPTION,
            inLanguage: "en",
            isAccessibleForFree: true,
            image: `${SITE}/logo.png`,
            ...(hasIssn && { issn: journalInfo.issn }),
            publisher: { "@id": PUBLISHER_ID },
            publishingPrinciples: `${SITE}/about#policies`,
            about: ["Artificial intelligence", "Machine learning", "Deep learning"],
          },
          {
            "@type": "WebSite",
            "@id": WEBSITE_ID,
            name: journalInfo.title,
            alternateName: journalInfo.shortTitle,
            url: SITE,
            inLanguage: "en",
            publisher: { "@id": PUBLISHER_ID },
            about: { "@id": JOURNAL_ID },
          },
        ],
      }}
    />
  );
}

// Breadcrumb trail, e.g. [{ name: "Home", url: "/" }, { name: "Archive", url: "/archive" }]
export function BreadcrumbSchema({ items }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: `${SITE}${item.url}`,
        })),
      }}
    />
  );
}

// Questions and answers, for pages that show them as visible text
export function FAQSchema({ faqs }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      }}
    />
  );
}
