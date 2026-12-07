<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Landing globe is vanilla three.js in `src/components/zyron/globe.tsx`, lazy-loaded behind `<ClientOnly>` and kept inside the hero section, scrolling away with it (never faded or shrunk on scroll, per user); colors are read from CSS tokens at runtime so the palette stays in `src/styles.css`.
- GSAP + ScrollTrigger are dynamically imported inside effects and skipped under `prefers-reduced-motion`, keeping SSR clean and motion optional.
- Dashboard pages get only a light CSS page-in animation keyed on pathname in `ZyronShell`, to keep the workspace fast and usable.
- Workspace demo interaction state stays in `/workspace`; saved analysis history is persisted as per-user rows in the connected Supabase project.
- Landing preview charts live in `src/components/zyron-charts.tsx` and reuse the shared chart components and sample data, keeping imports resolvable and visual styling token-based.
- File analysis uses Papa Parse and simple-statistics locally; history stores computed results only, never uploaded files, original bytes, or raw preview rows. History access uses the existing browser Supabase client so database RLS remains authoritative, with no service-role key in the client.
- Data questions are explicitly labelled deterministic calculations until a secure authorized AI connection exists; unsupported intents must return a limitation rather than simulated AI output.
- Privileged platform actions belong in TanStack server functions; verify the signed-in user and database role before loading the service-role client so privileged credentials never enter the browser graph.
- Payment approval, subscription status, plan pricing, and usage enforcement are decided server-side; clients submit requests and display returned state, never assert privileged outcomes.
