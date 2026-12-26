// Served at /manifest.webmanifest (installable site / home-screen icon)
export default function manifest() {
  return {
    name: "Journal of AI Enabled Innovation and Discovery",
    short_name: "JAIEID",
    description:
      "Open access, peer-reviewed journal for research in artificial intelligence, machine learning and AI-driven discovery.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#047857",
    lang: "en",
    categories: ["education", "science", "books"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
