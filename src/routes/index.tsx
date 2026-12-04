import { createFileRoute } from "@tanstack/react-router";

import { ZyronLanding } from "@/components/zyron-landing";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ZYRON — Intelligence Beyond Data" },
      { name: "description", content: "Explore ZYRON’s premium business intelligence workspace, with clearly labeled sample dashboards and analytics." },
      { property: "og:title", content: "ZYRON — Intelligence Beyond Data" },
      { property: "og:description", content: "A clearer view of your business, from scattered signals to decisions you can stand behind." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ZyronLanding,
});