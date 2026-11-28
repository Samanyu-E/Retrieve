# Retrieve MVP specification

## Customer and job

The first customer is a boutique market research agency running recurring studies and reusing material across client deliverables. The daily user is an analyst or consultant preparing a report or presentation.

The core job is: "I remember what was on that slide. Help me find the right version and reuse the data with its original context."

## Source connections

- Microsoft 365 is the initial connected source: SharePoint and OneDrive.
- Manual uploads are also included.
- Dropbox is outside the current scope.
- Import files and available historical versions from selected locations.
- Track new files, edits, renames, moves, and deletions.
- Expose synchronization progress, failures, and retry status.
- Retrieve must obtain its own Microsoft authorization for ongoing synchronization. A connector authorized in a development chat does not automatically authorize the deployed application.

## Document understanding

- Support PowerPoint decks, PDF reports, readable scans, and basic Excel tables.
- Prefer native text, cells, and chart data where available.
- Use OCR or vision for scans and embedded images when supported within the free processing budget.
- Suggest client, project, document type, and date tags.
- For mixed PDFs, suggest page ranges for user confirmation.
- Attach each searchable section to its document version, exact location, and relevant surrounding context.

## Search and preview

- Combine keyword and semantic retrieval; evaluate visual descriptions or image matching for remembered chart appearance.
- Return slides, pages, charts, and tables with previews, filenames, versions, and source references.
- Include available older drafts rather than limiting search to final versions.
- Preserve a path from the result to the exact version and section used as evidence.

## Extraction and review

- Extract typed fields including category, value, unit, population, and applicable date range.
- Keep headings, footnotes, source locations, and extraction evidence with the values.
- Flag unclear values, missing required fields, potential duplicates, and source-checkable inconsistencies.
- Let a person correct and approve records beside the original.
- Associate approval with the exact extraction and document version; do not automatically approve a replacement version.
- Represent unresolved data explicitly as missing or needs review.

## Reuse

- Export approved data to Excel and schema-based JSON, including provenance and context.
- Provide an authenticated, read-only API for authorized agents.
- Fetch saved approved records directly rather than regenerating their values with an LLM.
- Allow consuming workflows to detect missing required values and pause or route them for human review.

## RAG

Retrieve uses retrieval to locate relevant source sections. When a model consumes those sections to generate an explanation or structured extraction, that step uses retrieval-augmented generation. Retrieval alone does not require a generated answer. Human approval remains separate from model output.

## Access boundary for the initial pilot

Detailed mirroring of individual source permissions, inherited permissions, and group membership changes is deferred. Initial connected content must be authorized for every member of its Retrieve workspace. Authentication, workspace isolation, private storage, and source connection authorization remain part of the MVP.

## Budget and operational limits

- Additional service spending must remain at $0.
- Do not start paid subscriptions, paid trials, or automatic upgrades.
- Use a small pilot collection and enforce limits on uploads, retained previews, versions, and AI processing.
- Pause affected work when a free allowance is exhausted and show an actionable status.
- Some initial processing may require an open browser; reliable high-volume unattended processing is a future capacity upgrade.
- Faithful PowerPoint rendering and image-only chart extraction require early feasibility tests.
- Preserve enough version-specific evidence to verify approved records; a source link alone is not a permanent snapshot.

## Proposed implementation stages

1. Establish the application shell and data model.
2. Complete one real upload-to-approved-export flow.
3. Evaluate and improve exact-section retrieval.
4. Add Microsoft 365 synchronization through the same ingestion pipeline.
5. Complete document formats, review behavior, exports, and the agent API.
6. Verify the deployed user journey and pilot acceptance criteria.

## Acceptance criteria

- Put the correct item in the top three results on at least four of five initial pilot searches, including a visual description and an item found only in an older draft.
- Measure time to find the right source and produce reusable data against the analyst's existing process.
- Verify extracted values, units, populations, and source versions against manually checked answers.
- Have an agent populate a report from approved JSON, then verify missing-required-value handling.
- Complete the journey: describe a chart from memory, find and verify its exact version, and export data another person or agent can use with its original context.

## Synthetic demo record

This example is fictional and must not be presented as a retrieved customer finding.

| Category | Value | Unit | Population | Source | Status |
| --- | ---: | --- | --- | --- | --- |
| Parking difficulty | 42 | Percent | Weekend shoppers only | Downtown Shopping Study / Draft 2 / Slide 14 | Approved |
