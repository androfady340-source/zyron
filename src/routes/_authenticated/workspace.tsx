import { createFileRoute, redirect } from "@tanstack/react-router";

// Preserve old bookmarks while keeping ZYRON focused on the business simulator.
export const Route = createFileRoute("/_authenticated/workspace")({
  beforeLoad: () => { throw redirect({ to: "/simulator", replace: true }); },
});
