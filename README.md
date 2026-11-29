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
- Google Drive selected-file import uses Google Identity Services and Google Picker with the per-file drive.file scope. Google Docs, Sheets, and Slides are exported to PDF, XLSX, and PPTX snapshots. Tokens stay only in the open page. Refresh checks saved selected files for changed versions; whole-Drive indexing and historical Google revisions are not enabled. The source card stays in setup mode until Google credentials are configured.

## Free pilot limits and current gaps

25 indexed versions per account, 25 MB per file, 250 MB of private snapshots per account, up to 100 slides/pages/sheets per version. Excel imports read the first 1,001 rows and 100 columns per sheet. Formula cells use their cached saved values; Retrieve does not recalculate formulas. All accounts also share Supabase's project-wide free capacity.

Synchronization requires the browser to stay open and Microsoft to remain signed in. It checks file ETags and imports changed files as new snapshots, optionally trying two historical versions. Removed source items are hidden from search; private retained snapshots remain in the library until deleted. Historical-version downloads may be restricted by school policy or browser CORS. Moves, cross-drive folders, inherited permissions and membership-change synchronization are not complete.

Semantic embeddings/RAG answers, vision-based chart interpretation, automatic PDF table extraction, mixed-PDF page grouping, and suggested/editable tags remain future work. PowerPoint previews reconstruct native content and can differ from the original layout. Verify the downloadable original before approving. This prototype is not the completed full MVP described in [docs/MVP.md](docs/MVP.md).

## Setup

Use Node.js 22.13+ (22.x recommended). Run npm install, copy .env.example to .env.local, supply the public Supabase URL and publishable key, then npm run dev. npm run build runs tests and creates the production build. No service-role key is used by the application. Generated worker files in public/vendor are copied during postinstall.

The hosted project uses the existing Supabase Retrieve project. For a new database, apply supabase/schema.sql, and apply supabase/hardening.sql if the project-created rls_auto_enable function exists. Set Supabase Auth's Site URL and allowed redirect URLs to the deployment origin. Email confirmation depends on the project's Auth email configuration and delivery limits.

To enable Microsoft, register a Single-page application in Microsoft Entra, add https://YOUR-HOST/auth/microsoft as its SPA redirect URI, request delegated User.Read and Files.Read.All, and set NEXT_PUBLIC_MICROSOFT_CLIENT_ID in the deployment environment. School administrator consent may be required. There is no client secret. Access tokens are kept in browser session storage and expire; reconnect to continue. The website never reuses ChatGPT connector credentials.

To enable Google Drive with a personal Google account:

1. Create a Google Cloud project (for example Retrieve) at https://console.cloud.google.com/. Keep it on the no-charge Standard Tier; no billing account is needed for this pilot.
2. Enable Google Drive API and Google Picker API in that same project.
3. Configure Google Auth Platform branding with the app name Retrieve and your support/contact email. Choose External audience, keep the app in Testing for the pilot, and add your Gmail address as a test user. Declare only https://www.googleapis.com/auth/drive.file in Data Access. This scope permits managing explicitly selected files; Retrieve's connector itself only makes read requests.
4. Create an OAuth client of type Web application. Set Authorized JavaScript origins to https://retrieve-samanyu-e.vercel.app and https://retrieve-sigma.vercel.app. There is no OAuth redirect URI or client secret needed for this browser token flow.
5. Create a browser API key. Restrict it to the HTTP referrers https://retrieve-samanyu-e.vercel.app/* and https://retrieve-sigma.vercel.app/*, and restrict its API access to Google Picker API. Use the OAuth client, API key, and project number from the same Cloud project.
6. In the personal Vercel project retrieve, configure NEXT_PUBLIC_GOOGLE_CLIENT_ID, NEXT_PUBLIC_GOOGLE_API_KEY, and NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER for Production, then redeploy. These browser configuration values are public; never put a Google client secret or an access token in NEXT_PUBLIC variables or the repository.
7. Sign in to Retrieve, open Sources, choose files with Google Picker, and approve the Google consent prompt. Choosing files imports private snapshots into Retrieve. Refresh selected files checks only those selected IDs while the page is open; reconnect when the short-lived token expires. In Testing, Google authorization may need renewing. Workspace administrator policies can still block managed Google accounts, so a personal Gmail account is the initial pilot target.

Setup references: [Google Picker sample](https://developers.google.com/workspace/drive/picker/guides/sample), [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), and [Standard Tier pricing](https://developers.google.com/workspace/guides/quota-pricing).

Deploy from Samanyu-E/Retrieve to the personal Vercel project retrieve. retrieve-v1 is a different project. This is a personal, noncommercial prototype using free services; no paid AI provider is configured. OCR downloads open-source engine/language assets, then processes document content in the browser.

## Verification

npm test covers older-draft retrieval, missing values, percentage ranges, duplicates, approval invalidation, source context, native chart extraction, CSV parsing, and Excel export contents/reimport. CI installs dependencies and runs the same production build as Vercel. Database isolation and approval/audit behavior are tested with rollback-only synthetic SQL fixtures.

Keep credentials, school/client documents, generated previews, and exports out of this public repository.

# OneDrive through Composio

Retrieve can connect personal OneDrive accounts using Composio-managed Microsoft OAuth. This connector uses deterministic API calls; an AI model and MCP transport are not required for file import.

Set these **server-only** environment variables on the existing personal Vercel project `retrieve`, then redeploy:

- `COMPOSIO_API_KEY`: a project API key with **Connected accounts → Read and write** and **Proxy execute (Legacy) → Write only**. Other permissions are not needed by this connector. Key permissions cannot be edited after creation.
- `COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID`: the `ac_...` ID of your **OneDrive**, OAuth 2.0, Composio Managed auth configuration in the same Composio project.
- `RETRIEVE_APP_URL`: canonical site URL, default `https://retrieve-samanyu-e.vercel.app`. Preview sign-ins return to this canonical site.

Never use a `NEXT_PUBLIC_` prefix for Composio credentials, put them in GitHub, or paste them into chat. The app displays a setup-pending state until the two required variables exist. Existing Supabase publishable configuration remains unchanged.

In Retrieve, sign in, open **Sources → Connect OneDrive**, authorize your personal Microsoft account, and select files. This creates a connection owned by `retrieve:<verified Supabase user UUID>`; a Composio Playground connection under another user ID cannot be attached by pasting its ID. A working connection is reused when you open the picker again. Account ownership, toolkit, auth config, active status, and private sharing model are checked server-side before every file operation.

Selected files import into the existing browser parsers and private Supabase snapshot/index/review workflow. **Refresh selected files** skips indexed versions and imports changed files with the source link, stable file identity, eTag, and modified time. It does not backfill older OneDrive versions, automatically discover new files, or continuously sync. School accounts remain subject to administrator consent. Word documents are not supported by Retrieve's parsers yet.

The first OneDrive connector caps files at **4 MB**, below Vercel's 4.5 MB response limit. Manual uploads retain their 25 MB cap. Downloads use provider-issued links, never client-supplied URLs; the Composio key is sent only to Composio. Missing download URLs use the binary proxy fallback proven in the standalone diagnostic. Byte count and eTag are checked again before data reaches the browser. Shared shortcuts are excluded from this first picker.

No new database tables or permissions are needed. OneDrive selections use existing owner-isolated `source_connections` rows with provider `microsoft` and `cursor.transport = "composio"`. Removing a document from Retrieve does not delete it from OneDrive. Previously imported snapshots remain private in Retrieve even if upstream access changes; full permission mirroring is outside this pilot.


## Search match percentages

Search result badges show text-query coverage and, when Image search is enabled, raw image/text cosine similarity as separate percentages. Text coverage counts each distinct normalized query word once, ignores stop words, and gives prefix matches one-quarter credit. Empty queries have no percentage. Image percentages exclude color/location ranking bonuses and are not calibrated probabilities of correctness. Combined hits keep both scores; no top-result normalization is applied.

## Visual description search (free, browser-local)

Import documents, open Sources, and click **Index images for visual search**. Then turn on the **Image search** switch in Search and describe what you remember. Existing imports can be indexed without reimporting; newly imported files need the same indexing step. Image search starts off. Turning it on adds visual matches alongside text results; turning it off stops visual query processing. No paid model API or new account is required.

The visual worker runs pinned Transformers.js 3.8.1 and quantized `Xenova/clip-vit-base-patch32`, revision `6b7c523703ae26e39be4b03774966f8571c7f523`. It downloads approximately 175 MB of runtime and model files from jsDelivr/Hugging Face on first use; browser caching may avoid later downloads. WASM runs on a single thread in a Web Worker. Document images and search descriptions are processed locally, not uploaded to an inference provider. The resulting image embeddings are saved in the existing private section payloads under Supabase RLS. No database migration is needed, and the existing 384-dimensional database column is not reused for these 512-dimensional vectors.

Individual PowerPoint images are embedded separately so small assets are not lost in the full slide. New PPTX imports preserve asset position; previously imported assets may lack this position metadata. Up to 12 embedded images plus the approximate full-slide preview are analyzed per slide. PDF pages and standalone images include quadrant crops to help with smaller details. XLSX/CSV tables have no visual image index. Image vectors carry the model version, asset reference, approximate position, and sampled dominant colors. Results open the exact indexed slide/page, selecting the matching asset where available. Visual similarity is not a calibrated confidence or proof of identity; unfamiliar logos, small symbols, and detailed spatial descriptions can be missed. Recognition does not approve any extracted numeric values.

The runtime smoke test uses a public Hugging Face tiger photograph and checks that its real browser embedding matches a tiger description more closely than an unrelated car description. Separate parser/ranking tests verify a small embedded logo's slide location, model/version filtering, and missing text clues. This validates the mechanism, not real-world logo recall across a customer collection.

Model and runtime sources: https://huggingface.co/Xenova/clip-vit-base-patch32 (MIT) and https://huggingface.co/docs/transformers.js/v3.8.1/api/models .
