# ZYRON — Intelligence Beyond Data

Premium business intelligence and data analytics SaaS built with React, TanStack Start, TypeScript, Supabase, and Vercel-compatible Nitro output.

## Current capabilities

- Email/password authentication and private user accounts.
- CSV, JSON, and XLSX file analysis in the browser.
- Data quality checks, column profiling, trends, comparisons, cross-sheet analysis, and saved reports.
- Subscription plans, usage limits, trial management, and manual payment requests.
- Private payment receipt storage with owner-only review access.
- Platform owner controls for plans, subscriptions, payment review, and audit history.
- Opt-in AI analyst endpoint. AI responses require an OpenAI API key configured as a Supabase Edge Function secret; deterministic local analysis remains available without it.

## Stack

- React 19 + TypeScript
- TanStack Start / Router
- Vite + Nitro (Vercel preset)
- Supabase Auth, Postgres, RLS, Storage, and Edge Functions
- Vitest

## Local development

```sh
bun install
bun run dev
```

## Verification

```sh
bun run test
bun run typecheck
bun run build
```

## Deploy to Vercel

1. Import `androfady340-source/zyron` into Vercel.
2. Keep the framework preset on TanStack Start (or let Vercel detect it).
3. Use `bun install` as the install command and `bun run build` as the build command.
4. Deploy a Preview first, then configure the production domain and deploy Production when ready.
5. In Supabase Auth URL Configuration, add the Vercel preview/production URLs to the allowed redirect URLs. Set the Site URL to the production domain after it exists.
6. Keep Supabase service-role keys out of browser code. The client currently uses the project's publishable key, which is intended for public clients and protected by RLS.

## Enable the AI analyst

Set `OPENAI_API_KEY` in Supabase Dashboard → Edge Functions → Secrets. Optionally set `OPENAI_MODEL` (defaults to `gpt-4.1-mini`). Never add the provider key to Vite variables or commit it to GitHub. The deployed `zyron-ai-analyst` function requires a valid signed-in user JWT.

Until that secret is configured, the UI falls back to supported deterministic calculations and reports that AI is unavailable.

## Payment receipts

The `payment-receipts` bucket is private. It accepts JPEG, PNG, WEBP, and PDF receipts up to 5 MB. Users can upload and view only their own receipts; platform owners can generate short-lived signed links to review receipts.

## Security notes

- Keep RLS enabled on all exposed tables.
- Never expose service-role or provider secrets in frontend bundles.
- Manual payment approval activates subscriptions only after owner review.
- AI sharing is opt-in and sends analysis summaries plus a small sample, not the original file.
