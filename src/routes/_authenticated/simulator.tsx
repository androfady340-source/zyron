import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep retired routes from exposing the old customer billing and scenario experiences.
export const Route = createFileRoute("/_authenticated/simulator")({
  beforeLoad: () => { throw redirect({ to: "/dashboard", replace: true }); },
});
