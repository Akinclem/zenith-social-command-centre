# Draft Importer Implementation Plan

> For agentic workers: execute task by task using superpowers:executing-plans.

**Goal:** Import additional text and ordered carousel drafts for owner review without publication.
**Architecture:** Dedicated private append-only draft storage merged with existing Oracle read/update adapter; owner-only importer validates the whole package before writing, uploads bounded images or resolves existing asset IDs, and creates review records only. Card-based UI supports manual drafting and agent package imports.
**Tech Stack:** Existing Next.js/React, Netlify Functions/Blobs, Node test runner, sharp.
**Spec:** docs/superpowers/specs/2026-10-26-draft-importer-design.md

## Global Constraints
- Preserve existing drafts and all publishing queue records.
- Imported status is review; asset_ready false; proposed time never schedules.
- Owner session and same-origin writes; no new API keys or permissions.
- At most 20 items, 10 distinct slides each, 3.5 MB request.

## Review Focus
- Reimport after owner edits must skip without overwriting edits.
- Same import key with changed data must conflict visibly.
- Invalid/foreign media must fail before drafts are created.
- Concurrent saves must not overwrite each other.
- Imported calendar dates and previews must not imply publication.

### Task 1: Safe draft storage and validation
Files: server/imported-drafts.mjs, server/validation.mjs, server/oracle.mjs, tests/imported-drafts.test.mjs.
- [x] Write failing tests for duplicate keys, immutable identities, stale/concurrent revisions, review reset and ID validation.
- [x] Implement listImportedDrafts(store,owner), createImportedDraft(store,owner,document,importHash), updateImportedDraft(store,owner,document,revision).
- [x] Merge imported rows into readContent; route imported updates by ID. Preserve original Oracle update path.
- [x] Run node --test tests/imported-drafts.test.mjs tests/oracle.test.mjs.

### Task 2: Owner-only draft import endpoint
Files: server/draft-import.mjs, netlify/functions/draft-import.mjs, tests/draft-import.test.mjs.
- [x] Write failing tests for origins, limits, media ownership/order, forced review, duplicate retries, conflicts and absent publication writes.
- [x] Implement validate/prepare full pack before writes; bounded images and existing assets; deterministic item IDs. Return per-item created/skipped results; retry-safe partial failures.
- [x] Implement card-based importer and single new-draft form at /api/content/import. Proposed dates shown as planning only.
- [x] Run node --test tests/draft-import.test.mjs.

### Task 3: Editor, preview and publishing selection integration
Files: app/page.tsx, app/PostPreview.tsx, server/publishing-studio.mjs, public/publishing-studio.js, server/facebook-publishing.mjs, server/validation.mjs.
- [x] Add navigation actions and preserve optional ordered asset_ids through validation and editor saves.
- [x] Use explicit asset_ids for imported previews and selection, with topic-based fallback for existing drafts.
- [x] Extend ID validation in publication tickets and selection without weakening approval controls.
- [x] Add schema/example and agent handoff docs; run full tests, TypeScript and build.
- [ ] Review changes, commit to the verified private repository, deploy, verify live importer and draft-only canary with explicit no-queue evidence.

## Execution record

Tasks 1 and 2 complete. Tests cover all five review-focus conditions. Independent review found no blockers; manual form refresh duplicate protection added after a failing regression test. Task 3 implementation complete; deployment verification pending.
