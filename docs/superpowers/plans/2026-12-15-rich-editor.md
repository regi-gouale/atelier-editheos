# Rich editor implementation plan

**Goal:** Deliver a separate, reproducible candidate on 06d471e8; no deployment.
**Architecture:** Keep canonical plain text for quotas and comment offsets. Add a validated version-1 JSON document alongside it, in the same idempotent mutation, revision and transaction. Preserve original historical text. Use Tiptap for editing; render only allowlisted nodes and marks.
**Stack:** Existing Next/React/D1, Tiptap community packages.
**Spec:** /IGG/issues/IGG-120#document-editeur-riche

## Constraints and review focus
No new rights, fees, rewards or production writes. Existing author/editor checks and quota stay authoritative. Native implementation under the existing execution authorization. Independent acceptance follows delivery.
Review: exact Unicode/whitespace migration; unsafe paste/links; delayed receipts with newer rich drafts; old clients overwriting formatting; text offsets and stale editorial reviews.

## Tasks
- [x] Domain model: src/domain/rich-document.ts; tests/rich-document.test.ts. Versioned allowlist validator, exact text projection, legacy import, safe links. Test hostile nodes, deep trees, lists/line breaks and emoji/whitespace before implementation.
- [x] Persistence: migrations/0015_rich_document.sql, src/server/manuscript.ts, src/server/editorial.ts; tests/manuscript.test.ts. Store rich JSON in commands/chapters/revisions atomically; reject mismatched text and stale plain clients on rich chapters. Keep v1 fingerprints for old retries. Test replay, conflict, format-only quota/history, old text preservation and rollback on failure against local D1.
- [x] Editor: app/compte/rich-editor.tsx, chapter-editor.tsx. All requested commands, logical selection, undo, safe paste, mobile tools and keyboard navigation. Extend existing recovery envelope with current/pending documents; never reset an editor on a save receipt. Add rich JSON export and safe read rendering.
- [x] Interface: shared pill controls; manuscript typography and concentration; reuse saved progress and static achievements (no untraceable celebrations).
- [ ] Browser evidence: real local APIs, rich formatting/paste, saved reload/reconnect, chapters, delayed HTTP and two tabs, exact text/rich export, review anchors, keyboard, 320/390/1440. Record physical/assistive test limits. Run full unit suite, build, typecheck, diff check; push isolated branch, attach report and candidate bundle.

Local verification completed: clean install, 75 unit/integration tests, build and types; real local browser and controlled-error scenarios. Candidate reference and delivery evidence are recorded on IGG-121.
