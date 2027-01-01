# Phase 4 handoff — editor fixes and catalog migration

The [editor](PROMPT-MANAGEMENT.md#92-phase-45--admin-prompt-editor-ui) is implemented. Phase 4.5 still needs the fixes below. Phase 4.6 is planned. This document records work to do and does not run a migration.

## Phase 4.5 review

### Current verification

- The five backend regression tests passed with 97 assertions on disposable SQLite.
- Browser QA loaded 64 category options and 72 tags across multiple pages. A clean run of the visibility suite passed all 19 checks, including rollback and preservation of pending files.
- The partial upload browser run retained the draft and the failed file. It later showed a duplicate image and different gallery IDs after publication. The editor now blocks publication while failed files remain and guards against duplicate retry clicks. Repeat the full gallery and retry flow with fresh fixtures before sign-off.
- The QA login returned an intermittent 419. The login form now waits for session initialization and requests a fresh CSRF cookie before submitting. Verify first-attempt login on a fresh browser session.

Run these checks with a test admin, disposable PostgreSQL and separate media storage. The review used an isolated database. No customer or shared Neon records were changed.

### 1. Category and tag selectors fail to load — confirmed, blocking

Open `/admin/prompts/new`. Both admin taxonomy requests return 422. In `web/components/admin/prompts/PromptEditor.tsx`, the requests use `per_page=100`. Laravel's `ListCategoriesRequest` and `ListTagsRequest` accept 10, 15, 25 or 50.

Use 50 and follow the pagination metadata, or implement paginated search. Preserve selected values across pages and expose retry for each failed request. Verify both selectors with more than 50 items, including subcategories and an existing inactive assignment. Save and reopen the draft.

### 2. Visibility controls discard unsaved edits — confirmed, data loss

Edit a title without saving, then select Premium. The title returns to its saved value. `PromptPublishingPanel.tsx` calls `handleQuickToggle`, which calls `applyDetail` and resets the entire form and dirty baseline.

Merge only the successfully changed visibility field and the fresh token into the saved baseline. Keep unrelated edits, local files and dirty state. Revert the toggle on failure. Test Free/Premium, Featured and Trending with unsaved title and template changes, including a failed request. Check in-app navigation and browser close warnings.

### 3. Upload followed by Save returns 409 — confirmed, blocking

On a published prompt upload another image, edit the title and save. The upload succeeds but creating the draft snapshot changes the version pointer. The editor only updates its images and submits the older `edit_token`.

Refresh the affected draft state after image operations. Compare the server state with the previous baseline before adopting a new token so another admin's text edits cannot be silently overwritten. Preserve local input. Test the single-editor sequence and a genuine two-tab conflict. Only the second case should produce `409 STALE_RECORD`.

### 4. Gallery can mix historical, live and draft images — code review risk

`AdminPromptResource` returns the full images relation. `PromptEditor.applyDetail` assigns it directly to the gallery. Use the effective collection from the authorized images endpoint, or return the same collection in the detail resource. Refresh after each mutation in `PromptImageManager.tsx`. Avoid appending to a stale array during multiple uploads.

Publish two versions with distinct covers. Reopen, reorder, replace, delete and restore an earlier version. Verify only the editable set appears, exactly one primary is selected when nonempty, and the live cover remains unchanged until publishing.

### 5. Failed uploads can lose retry state — code review risk

Fail the second image upload on a new prompt. The failure branch in `saveDraft` navigates to the edit route while failed File objects belong to the current component. Keep the created ID and failed files in memory until retry or explicit discard. Do not store private content in browser storage. Verify one draft, no duplicate upload of successful files, and no publish after partial failure.

### Review evidence and sign-off

Production build and targeted ESLint passed. The create page had no horizontal overflow at 320, 375, 390, 768, 1024, 1280 and 1440 px. After changing only the test browser's taxonomy requests to 50, draft creation, two uploads, editing and publishing worked. The repository still sends 100. Retest without interception. Check schedule, image replacement, version restore, mobile and dark mode, and Editor restrictions before closing Phase 4.5.

## Phase 4.6 — migrate the nine existing prompts

The importer and nullable mapping migration are implemented. Applying the import and verifying the published catalog are separate rollout steps. Editor QA can continue independently.

From the repo root, export a private manifest to a new file. From `api/`, run the read-only preflight.

```text
node web/scripts/export-legacy-prompts.mjs /private/path/legacy-prompts.json
php artisan catalog:import-prompts /private/path/legacy-prompts.json
```

Before applying, back up the target database and both configured media disks. Run the following from `api/` on the designated media host. Use an existing authorized admin.

```text
php artisan migrate
php artisan catalog:import-prompts /private/path/legacy-prompts.json --apply --actor=admin@example.test
php artisan catalog:import-prompts /private/path/legacy-prompts.json
```

The final preflight should report nine `unchanged` rows. The importer resolves stable legacy IDs through `catalog_prompt_refs.prompt_id`, checks original slugs and taxonomy, and preserves mapped prompts and later admin edits on repeat runs. Legacy overlay and frame metadata are stored in the published version settings. The original legacy IDs and slugs remain available for saved items and history. Existing references are retained.

Leave `CATALOG_USE_MANAGED_PROMPTS` disabled until the Phase 6 public listing/detail cutover is ready. Enabling it switches taxonomy counts, tag membership and deletion checks to the managed prompts. Coordinate the public frontend and verify all nine URLs and premium protection before enabling it. Disable the flag to return taxonomy reads to legacy references.

### Rollout and reconciliation checklist

1. **Inventory and preflight.** Compare `web/lib/data.ts` records `prm-001` through `prm-009` against `api/database/imports/taxonomy.json`, `catalog_prompt_refs`, `catalog_prompt_tags` and existing prompts. Resolve by stable legacy ID and exact slug. Check duplicate or occupied slugs, category and tag availability, links from saves/history, missing files and unmapped fields. Report conflicts before writing.
2. **Build a private manifest.** Export the nine records from TypeScript into an input outside public directories. Keep template text out of logs and public API metadata. Map title, slug, description, style, ratio, language if available, premium access, trending flag, timestamps and initial copy counts. Map `prompt_text` to version content. Preserve overlay and frame settings for existing cards. Use existing category IDs and tag links. Preserve missing-value decisions in the report.
3. **Add an idempotent Artisan importer.** Default to dry run. Require explicit apply mode and an authorized actor. Use a unique legacy ID mapping to the prompt ID, adding an additive migration only if needed. Never match by title. For existing mappings report unchanged or conflicting data. Preserve later admin edits and counters. Reject unrelated slug collisions. Never print raw premium content.
4. **Import through existing services.** Create drafts and initial versions. Resolve only approved files under `web/public/images`. Nine prompts share six source images. Give each independent managed assets through the Phase 4.3 service, one primary preview and a thumbnail. Validate and publish eligible records with the existing workflow. Keep incomplete records private and report them. Roll back failed database writes and remove only files created by that attempt.
5. **Reconcile and switch reads.** Verify nine mappings, original URLs, tag memberships, covers, copy counts and premium access. Ensure saves and history resolve through the mapping. Switch category/tag usage and deletion guards together to `prompts` and `prompt_tag`. Avoid double counting the same legacy reference and prompt. Keep the legacy tables read-only for rollback. Coordinate public listing and detail integration with Phase 6. Never expose premium templates through a static client bundle after cutover.
6. **Test before rollout.** Use disposable PostgreSQL and fake disks. Run preview, apply, preview and repeat apply. Expect zero additional rows, versions, counters or assets on repeat. Test a slug conflict, missing cover, interrupted import, manual edit and rollback. Check all nine links as guest, free user and authorized premium user. Run backend tests, Pint, TypeScript, ESLint and the production build.
7. **Deploy once.** Back up Neon and both media disks together. Run the reviewed dry run against the intended database, resolve conflicts and apply once from the designated media host. Reconcile before switching reads. If checks fail, revert reads to legacy references and restore only affected mappings/assets from the backup. Preserve unrelated admin work. Retire legacy tables in a later reviewed migration.

Record the actual command names, counts, unresolved conflicts and verification results in [Prompt management](PROMPT-MANAGEMENT.md) before updating the [roadmap](ROADMAP.md).
