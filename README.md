# Retrieve

Retrieve helps market research teams find exact information in past documents, verify it against the original, and reuse approved data in Excel or an AI workflow.

**Find → Verify → Reuse**

## Project status

This repository contains the initial project documentation. The application, backend, and deployment have not been implemented yet.

## Planned MVP

- Connect Microsoft 365 sources (SharePoint and OneDrive), with manual uploads as well.
- Import accessible files and available historical versions; track additions, edits, moves, renames, and deletions.
- Support PowerPoint, PDFs, readable scans, and basic Excel tables.
- Search for an exact slide, page, chart, or table using keywords, filters, or a remembered description.
- Preview the matching source with its filename, version, location, and surrounding context.
- Extract structured values while preserving units, populations, headings, and footnotes.
- Review, correct, and approve extracted records beside the original evidence.
- Export approved records to Excel and schema-based JSON, and expose a read-only authenticated agent API.

## Four screens

1. **Sources** — Connect Microsoft 365 or upload files and review indexing status.
2. **Search** — Describe what you remember, apply filters, and inspect matching results.
3. **Source preview** — Open the exact slide or page and select a chart or table.
4. **Review and export** — Resolve flags, approve values, and export reusable data.

## Budget and architecture

The initial prototype has a **$0 additional service cost** constraint. The proposed foundation is a hosted web application, Supabase Free, open-source document processing, and optional AI within free allowances. Provider setup and deployment authorization remain pending.

Free allowances limit document volume and processing throughput. Large-scale unattended processing is a future capacity upgrade. Detailed source permission synchronization is deferred; workspace isolation and private data storage remain required.

See [the MVP specification](docs/MVP.md) for scope, acceptance criteria, and implementation stages.

## Development

Application setup and run commands will be documented when the application is scaffolded. There are currently no dependencies to install or application commands to run.

## Data handling

Do not commit credentials, source documents, exported customer data, or generated document previews. Use synthetic fixtures for public examples and private storage for authorized test documents.
