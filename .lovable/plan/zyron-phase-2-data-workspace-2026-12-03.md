# ZYRON Phase 2: Data Workspace

## Build
- Turn `/workspace` into a complete, responsive data-management experience consistent with ZYRON’s existing shell and tokens.
- Add session-only analysis projects with create, rename, organize, and clear sample-data labeling.
- Add an accessible drag-and-drop intake for Excel, CSV, PDF, and JSON files, displaying format, size, and honest local/demo statuses; offer Google Sheets and SQL as unconnected demo setup choices.
- Add working workspace views for source inventory, sample data preview, schema and quality inspection, multi-source merge validation/conflict detection, and demo sync/connection health.
- Make search, filters, tabs, dialogs, file selection, and key local actions usable, including empty, success, and error states.

## Technical approach
- Keep the implementation in the existing TanStack `/workspace` screen and reuse the current ZyronShell, shadcn controls, Lucide icons, design tokens, and labeled sample rows.
- Use client-side React state only. Uploaded file metadata and project edits remain temporary in the current page session; do not upload, persist, parse external sources, connect services, or enable Lovable Cloud.
- Add/adjust focused interaction tests and verify the workspace on desktop and mobile.

## Out of scope
- Changes to the landing page, 3D globe, its animations, dashboard, analyst, reports, or sign-in.
- Real external connections, permanent file storage, backend services, or unrelated features.
