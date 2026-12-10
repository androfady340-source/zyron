import { createFileRoute } from "@tanstack/react-router";

import { ZyronLanding } from "@/components/zyron-landing";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ZYRON — Business Decision Platform" },
      { name: "description", content: "Model business scenarios, compare operating outcomes, and make clearer decisions with ZYRON." },
      { property: "og:title", content: "ZYRON — Business Decision Platform" },
      { property: "og:description", content: "Your business. Your numbers. Your decisions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ZyronLanding,
});
