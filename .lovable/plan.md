# ZYRON production-readiness implementation

## Goals
- Preserve ZYRON's existing sign-in, analysis history table and policies, visual identity, globe, and working analysis experience.
- Implement the uploaded analytics, owner-dashboard, subscription, manual-payment, security, and homepage requirements without fabricated data.
- Do not publish the app.

## Work
1. **Analytics:** Add evidence-based semantic classification, validated cross-worksheet relationships and joins, financial distinctions, and Arabic/English deterministic questions. Test with the available 5,000-row workbook; also test the specified 2,000-customer workbook if it is provided.
2. **Secure data and access:** Keep `public.analyses` unchanged. Add only the required plan, role, subscription, payment, settings, and audit structures through the approved Supabase workflow, with explicit grants and RLS. Protect sensitive reads and changes with authenticated server functions, owner-role checks, and atomic quota/payment operations. Never trust client-supplied roles, prices, user IDs, or payment/subscription statuses.
3. **Customer workflows:** Add paginated analysis history with saving status, reopening, and confirmed deletion; plan selection, account limits, trials, and pending-only manual payment requests; preserve uploaded files and raw rows locally.
4. **Owner dashboard:** Add server-authorized metrics and controls for users, workspaces, plans, subscriptions, trials, and payments, including audit records and explicit approval/rejection. Keep the designated owner assignment out of public signup.
5. **Authentication and homepage:** Preserve email/password sessions, update signup behavior for immediate access when Supabase email confirmation is disabled, and apply the requested navigation and sign-in/analyst button changes.
6. **Verification:** Run focused analysis and access-control tests, the available workbook checks, project checks, and responsive browser checks. Report anything requiring an existing account, owner provisioning, a second user, or Supabase dashboard configuration as unverified/manual.

## Technical details
- Use the existing TanStack Start server-function and Supabase client patterns; load privileged access only inside an authorized server handler.
- Keep `analyses` reads/inserts/deletes under its existing per-user RLS. Use authenticated server-side checks for plans, quotas, payments, and owner actions.
- The live database has no account for the designated Platform Owner email yet. Do not invent its UUID; provide trusted provisioning steps after the account exists.
- Email-confirmation settings are managed in Supabase Auth configuration; if they cannot be changed through the connected project tools, document the exact manual setting rather than claiming it was changed.