# ZYRON project foundation

- [x] Replace the starter page with a premium ZYRON product experience.
- [x] Build responsive product navigation, app shell, dashboard, data workspace, AI analyst, and reports views with labeled demonstration data.
- [x] Add profile-aware sign-in and registration screens; keep account creation inactive until the dedicated backend is connected.
- [x] Validate key screens, route metadata, and preview signals.

## Phase 2: Data Workspace

- [x] Build a complete responsive data workspace with session-only project management, local file intake, previews, schema/quality inspection, merge validation, and demo sync health.
- [x] Verify workspace interactions, responsive layout, and labeled sample-only/no-persistence behavior.

## Next steps

- [ ] Save each analysis to the signed-in account so past reports can be reopened; the workspace tables and per-account workspace already exist.
- [x] Remove only the internal Dashboard, AI analyst, and Reports navigation links that bounce back to analysis, and internal demo labels; preserve the homepage, rotating globe, and “Every signal, one orbit” sections unchanged.
- [ ] Publish the current experience to a shareable link.

## Phase 4: AI Analyst

- [x] Extend file analysis with unusual values, statistics, trends, correlations, and evidence-based explanations.
- [x] Add explicitly labelled local data questions to the existing workspace without redesigning it or modifying source files.
- [x] Verify real CSV, Excel, and JSON uploads, charts, questions, unchanged bytes, malformed JSON, and mobile layout in an isolated browser test; signed-in `/workspace` remains unverified because no session can be minted.
- [ ] Generative AI chat is blocked on a secure backend and an authorized AI provider; paid services were not enabled or called.

## Phase 5: Analysis engine accuracy

- [ ] Improve semantic validation, duplicate detection, binary outlier handling, Excel multi-sheet analysis, business comparisons, and trend aggregation.
- [ ] Verify the completed fixes against `zyron_business_analysis_test.xlsx` and report only measured results.
