# Retrieve

Find an exact slide, page, or table from past research, verify its meaning, and reuse approved data with its source attached.

## Working prototype

- Four connected screens: Sources, Search, Source preview, and Review/export.
- A clearly labeled synthetic collection works without an account. Demo review changes stay in local browser storage.
- Supabase email/password accounts, private file snapshots, document index, structured records, and immutable approval events. Row Level Security isolates each account.
- Browser parsing of native PowerPoint text, charts, tables, and images; PDF text and rendered pages; basic Excel/CSV tables. Optional local OCR reads image text. OCR cannot infer reliable chart values automatically.
- Keyword search with text, native chart color tags, file type and latest-version filters. Earlier indexed drafts remain searchable.
- Editable fields, required-value and duplicate checks, explicit approval, Excel and typed JSON exports with units, population, footnotes, version, file fingerprint and source location.
- Authenticated read-only GET /api/records and GET /api/records?id=UUID. Unapproved records return HTTP 409 with needs_review; missing/inaccessible records return 404.
- Microsoft OAuth PKCE and browser-operated folder synchronization are implemented behind configuration. No Microsoft app registration has been supplied yet, so the deployed UI shows setup required. The ChatGPT SharePoint connector does not authorize this website.

## Free pilot limits and current gaps

25 indexed versions per account, 25 MB per file, 250 MB of private snapshots per account, up to 100 slides/pages/sheets per version. Excel imports read the first 1,001 rows and 100 columns per sheet. Formula cells use their cached saved values; Retrieve does not recalculate formulas. All accounts also share Supabase's project-wide free capacity.

Synchronization requires the browser to stay open and Microsoft to remain signed in. It checks file ETags and imports changed files as new snapshots, optionally trying two historical versions. Removed source items are hidden from search; private retained snapshots remain in the library until deleted. Historical-version downloads may be restricted by school policy or browser CORS. Moves, cross-drive folders, inherited permissions and membership-change synchronization are not complete.

Semantic embeddings/RAG answers, vision-based chart interpretation, automatic PDF table extraction, mixed-PDF page grouping, and suggested/editable tags remain future work. PowerPoint previews reconstruct native content and can differ from the original layout. Verify the downloadable original before approving. This prototype is not the completed full MVP described in [docs/MVP.md](docs/MVP.md).

## Setup

Use Node.js 22.13+ (22.x recommended). Run npm install, copy .env.example to .env.local, supply the public Supabase URL and publishable key, then npm run dev. npm run build runs tests and creates the production build. No service-role key is used by the application. Generated worker files in public/vendor are copied during postinstall.

The hosted project uses the existing Supabase Retrieve project. For a new database, apply supabase/schema.sql, and apply supabase/hardening.sql if the project-created rls_auto_enable function exists. Set Supabase Auth's Site URL and allowed redirect URLs to the deployment origin. Email confirmation depends on the project's Auth email configuration and delivery limits.

To enable Microsoft, register a Single-page application in Microsoft Entra, add https://YOUR-HOST/auth/microsoft as its SPA redirect URI, request delegated User.Read and Files.Read.All, and set NEXT_PUBLIC_MICROSOFT_CLIENT_ID in the deployment environment. School administrator consent may be required. There is no client secret. Access tokens are kept in browser session storage and expire; reconnect to continue. The website never reuses ChatGPT connector credentials.

Deploy from Samanyu-E/Retrieve to the personal Vercel project retrieve. retrieve-v1 is a different project. This is a personal, noncommercial prototype using free services; no paid AI provider is configured. OCR downloads open-source engine/language assets, then processes document content in the browser.

## Verification

npm test covers older-draft retrieval, missing values, percentage ranges, duplicates, approval invalidation, source context, native chart extraction, CSV parsing, and Excel export contents/reimport. CI installs dependencies and runs the same production build as Vercel. Database isolation and approval/audit behavior are tested with rollback-only synthetic SQL fixtures.

Keep credentials, school/client documents, generated previews, and exports out of this public repository.

