import { createFileRoute, redirect } from "@tanstack/react-router";

// Kept so old links still work; everything now happens on the single analysis page.
export const Route = createFileRoute("/_authenticated/dashboard")({
  beforeLoad: () => {
    throw redirect({ to: "/workspace", replace: true });
  },
});
