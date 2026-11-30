# Retrieve

Find information in past documents, verify it against the original, and reuse approved text, dates, and numbers with the source attached. Retrieve is a general document workspace for legal, accounting, consulting, research, and other document-based teams.

## Working prototype

- Four connected screens: Sources, Search, Source preview, and Review/export.
- A clearly labeled synthetic collection works without an account. Demo review changes stay in local browser storage.
- Supabase email/password accounts, private file snapshots, document index, structured records, and immutable approval events. Row Level Security isolates each account.
- Browser parsing of Word DOCX body paragraphs/tables and native PowerPoint text, charts, tables, and images; PDF text and rendered pages; basic Excel/CSV tables. Optional local OCR reads image text. OCR cannot infer reliable chart values automatically.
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

## Optional AI field suggestions

The review screen offers **Suggest context fields with AI**. Cloudflare Workers AI receives only the selected section text, applicable source context and selected native rows. The user can opt to include up to 6,000 characters of locally recognized OCR text. Previews, image bytes, vectors, other documents and source URLs are not sent. Section titles are included and may contain a filename when the original has no readable heading. The source is capped at 10,000 characters, with a visible warning when truncated.

Suggestions appear in a preview with exact source quotes. New general reviews suggest a description, scope, notes, and reusable typed fields (text, number, date). Text and date values must appear verbatim in the cited source. Numeric values must be explicitly printed, never estimated or calculated; number formatting commas are removed, and any suggested unit must be printed in the same quote. This is source extraction, not legal or accounting advice. Invalid citations are omitted. AI drafts and copied source context are labelled separately. Applying suggestions fills only empty context fields and appends new fields with review flags; it never replaces existing values. Save and approval remain explicit. Older numeric reviews keep their original suggestion format until explicitly converted.

### Free setup and staged activation

1. Create a Cloudflare account on the **Workers Free** plan. Do not enable Workers Paid or a paid fallback.
2. In Workers AI, choose **Use REST API**, then create a token restricted to your account with Workers AI Read and Edit permissions. Copy the Account ID.
3. Run `supabase/ai-suggestions.sql` after the base schema. It adds private daily counters and a narrowly scoped authenticated reservation function. The deployed Retrieve database has this supplemental setup applied.
4. Add server-only Production variables in Vercel: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `RETRIEVE_AI_MODE=sample`, then redeploy. Never use a NEXT_PUBLIC_ prefix for credentials.
5. Sign in, select **View demo**, open a sample source, check the Cloudflare processing permission, then request suggestions. `sample` mode rejects private sources on the server even if a caller bypasses the UI.
6. Run `node scripts/check-ai-samples.mjs` with Cloudflare credentials in the local environment for synthetic live evaluation. Alternatively, set server-only `RETRIEVE_AI_SAMPLE_CHECK=1` for one Vercel deployment to run these same checks during the build, then remove that flag. A failed check stops that deployment and leaves the current production website running. These six fixed diagnostic requests are separate from the interactive database quota and still consume Cloudflare free compute. It tests explicit context, missing context, instruction injection and existing PPTX/PDF/XLSX demo sections without logging prompts or answers. Also inspect representative nonconfidential samples and verify descriptions, missing fields and quotes against the originals.
7. Only after successful live sample checks and confirmation that external processing is allowed for the documents, set `RETRIEVE_AI_MODE=enabled` and redeploy. `off` (the default) disables all AI requests. Removing credentials also disables them.

Model: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, fixed server-side. The smaller 8B model failed the synthetic grounding checks. The 70B model consumes more free compute per request; account compute limits can therefore stop requests before the interactive request-count caps. Direct Workers AI REST requests, no AI Gateway logging/caching, no provider tools or paid model routing, no request-content application logs, no automatic retries. There is a 40-second provider timeout and a 1,000-token output limit.

The pilot reserves at most **10 requests per confirmed user and 100 total per UTC day** using an atomic database counter across server instances. Failed/cancelled requests may count. Cloudflare's separate free compute allocation is shared across the Cloudflare account and can stop requests earlier; these request limits do not guarantee a fixed number of neurons. Keep the Cloudflare account on Workers Free for the provider-side spending boundary. Manual editing continues when a limit is reached. Quota counters contain no document content and are pruned after seven days.

Cloudflare still receives selected content. Its no-training and standard inference retention commitments have legal/security exceptions; review the [Workers AI data policy](https://developers.cloudflare.com/workers-ai/platform/data-usage/). This is not local-only document processing. This implementation does not interpret image pixels, infer unstated legal obligations, calculate accounting results, or estimate numeric chart values.

Automated tests use synthetic, mocked provider responses. Passing them verifies access, citation validation, merge behavior and UI flow, **not live model accuracy**. A live evaluation is still required before private-document AI is activated.


## General document review

New reviews use optional Scope / applicability and Notes / exceptions instead of requiring a research population. Fields can contain text (including clauses and names), numbers (amounts and metrics), or ISO dates (YYYY-MM-DD). Units and scope are optional. Every field still has a source location and verification flag; edits reset approval. General JSON uses `retrieve.record.v2` and fields `field`, `value`, `value_type`, `unit`, and `scope`. The API collection envelope is v2 when any returned record uses v2; consumers must inspect each record schema. Existing saved records and approval snapshots are preserved and export as v1. Use **Use general fields** on an older review to convert its working copy; this resets verification and requires saving and approving again.

Excel preserves numeric cells, literal text/ISO dates, declared value types, context and source provenance. Text beginning with formula characters stays literal. JSON and Excel exports remain approval-only.

DOCX import reads visible body text and basic tables, joins split runs, excludes deleted text, and includes referenced footnotes/endnotes. Locations identify body paragraph ranges or table numbers, not invented page numbers. It is a native text/table preview, not a Word renderer or redline viewer. Headers/footers, comments, complex fields, exact layout, and embedded image search in Word are not supported. Verify the original before reuse. Expanded main XML is capped at 8 MB, note XML at 2 MB each; 100 sections and 250,000 body text characters per document. Manual files stay capped at 25 MB and OneDrive files at 4 MB.

Existing deployments apply `supabase/general-records.sql`; fresh installs use the updated `supabase/schema.sql`. `supabase/test-general-records.sql` tests typed approvals, invalid dates/values, legacy requirements, audit events, approval invalidation and cross-account visibility inside a rolled-back transaction. `tests/general.test.mjs` and browser tests cover typed/manual/AI review and compatibility. Set `RETRIEVE_AI_SAMPLE_CHECK=general` for one deployment to run three synthetic legal/accounting/project checks against Workers AI, then set it to 0. These requests consume free inference allowance separately from interactive quotas.

This broadens the prototype workflow. It does not add firm-specific compliance certification, team administration, retention/legal-hold policies, or professional advice. Test representative nonconfidential documents before using sensitive client material.
