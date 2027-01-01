# Prompt Management — Phase 4.1 Architecture

This document covers the PostgreSQL-compatible database schema, Eloquent models, versioning isolation, preview image storage design, RBAC permission matrix, and Phase 3 transition strategy for **1stPrompts**.

> Phase 4.1 implements the database architecture, enums, models, policies, factories, and tests only. Admin/public CRUD controllers, upload endpoints, dynamic form builder, variable replacement, and frontend UI belong to later phases.

## 1. Database Schema

All tables live in PostgreSQL (`DB_CONNECTION=pgsql`) and use Laravel migrations dated `2026_12_31_200000` through `2026_12_31_200400`.

### `prompts`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` PK | Auto-increment |
| `title` | `varchar(255)` | Required |
| `slug` | `varchar(255)` | Unique |
| `short_description` | `text` nullable | Card / listing summary |
| `description` | `text` nullable | Full editorial description |
| `category_id` | `bigint` nullable FK | References `categories.id` (`nullOnDelete`); supports roots and subcategories via existing hierarchy |
| `published_version_id` | `bigint` nullable | Added in `2026_12_31_200200`; composite FK `(published_version_id, id) -> prompt_versions(id, prompt_id)` on PostgreSQL |
| `draft_version_id` | `bigint` nullable | Added in `2026_12_31_200200`; composite FK `(draft_version_id, id) -> prompt_versions(id, prompt_id)` on PostgreSQL |
| `prompt_type` | `varchar(32)` | Default `standard`; CHECK `IN ('standard', 'customizable')` on PostgreSQL |
| `access_type` | `varchar(32)` | Default `free`; CHECK `IN ('free', 'premium')` on PostgreSQL |
| `status` | `varchar(32)` | Default `draft`; CHECK `IN ('draft', 'published', 'archived')` on PostgreSQL |
| `ai_model` | `varchar(100)` nullable | Extensible string for future models |
| `aspect_ratio` | `varchar(32)` nullable | Extensible string for future ratios |
| `language` | `varchar(20)` nullable | Default `en` |
| `difficulty_level` | `varchar(32)` nullable | Optional difficulty marker |
| `style` | `varchar(100)` nullable | Optional style label |
| `is_featured` | `boolean` | Default `false` |
| `is_trending` | `boolean` | Default `false` |
| `allow_customization` | `boolean` | Default `false` |
| `sort_order` | `integer` unsigned | Default `0` |
| `view_count` | `bigint` unsigned | Default `0`; non-negative CHECK on PostgreSQL |
| `copy_count` | `bigint` unsigned | Default `0`; non-negative CHECK on PostgreSQL |
| `favorite_count` | `bigint` unsigned | Default `0`; non-negative CHECK on PostgreSQL |
| `seo_title` | `varchar(255)` nullable | SEO metadata |
| `seo_description` | `text` nullable | SEO metadata |
| `published_at` | `timestamp` nullable | Enables scheduled publishing |
| `created_by` | `bigint` nullable FK | References `users.id` (`nullOnDelete`) |
| `updated_by` | `bigint` nullable FK | References `users.id` (`nullOnDelete`) |
| `created_at` / `updated_at` | `timestamp` | Laravel timestamps |
| `deleted_at` | `timestamp` nullable | Soft deletes |

### `prompt_versions`

Stores versioned snapshots of prompt templates and customization definitions.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` PK | Auto-increment |
| `prompt_id` | `bigint` FK | References `prompts.id` (`cascadeOnDelete`) |
| `version_number` | `integer` unsigned | Unique per `prompt_id`; CHECK `>= 1` on PostgreSQL |
| `template_content` | `text` | Hidden from default serialization |
| `negative_prompt` | `text` nullable | Hidden from default serialization |
| `customization_schema` | `jsonb` nullable | Ordered field definitions, hidden from default serialization |
| `settings` | `jsonb` nullable | Hidden from default serialization; extensible generation settings |
| `change_notes` | `text` nullable | Optional revision notes |
| `created_by` | `bigint` nullable FK | References `users.id` (`nullOnDelete`) |
| `created_at` / `updated_at` | `timestamp` | Laravel timestamps |

Key constraints:
- `prompt_versions_prompt_version_unique`: `UNIQUE (prompt_id, version_number)`
- `prompt_versions_id_prompt_unique`: `UNIQUE (id, prompt_id)` (supports composite FKs on `prompts`)

### `prompt_images`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` PK | Auto-increment |
| `prompt_id` | `bigint` FK | References `prompts.id` (`cascadeOnDelete`) |
| `disk` | `varchar(64)` | Default `local` (portable to `s3` / R2) |
| `path` | `varchar(255)` | Relative storage path (no hardcoded URLs) |
| `original_filename` | `varchar(255)` nullable | Original upload name |
| `mime_type` | `varchar(128)` nullable | MIME type |
| `file_size` | `bigint` unsigned nullable | Bytes |
| `width` / `height` | `integer` unsigned nullable | Dimensions in pixels |
| `alt_text` | `varchar(255)` nullable | Accessibility alt text |
| `is_primary` | `boolean` | Default `false` |
| `sort_order` | `integer` unsigned | Default `0` |
| `created_at` / `updated_at` | `timestamp` | Laravel timestamps |

Partial unique index:
```sql
CREATE UNIQUE INDEX prompt_images_one_primary_per_prompt
ON prompt_images (prompt_id) WHERE is_primary = true;
```

### `prompt_tag`

Many-to-many pivot between `prompts` and `tags`:
- `id`, `prompt_id` (FK `cascadeOnDelete`), `tag_id` (FK `cascadeOnDelete`), `created_at`, `updated_at`
- `UNIQUE (prompt_id, tag_id)` (`prompt_tag_unique`)
- Index on `tag_id`

## 2. Eloquent Relationships

- **`Prompt`**: `category()`, `tags()`, `images()`, `primaryImage()`, `versions()`, `publishedVersion()`, `draftVersion()`, `creator()`, `updater()`
- **`PromptVersion`**: `prompt()`, `creator()`
- **`PromptImage`**: `prompt()`
- **`Category`**: `prompts()` (in addition to existing `promptRefs()`)
- **`Tag`**: `prompts()` (in addition to existing `promptRefs()`)

### Backed Enums
- `App\Enums\PromptStatus`: `draft`, `published`, `archived`
- `App\Enums\PromptAccessType`: `free`, `premium`
- `App\Enums\PromptType`: `standard`, `customizable`

### Query Scopes on `Prompt`
- `published()`, `draft()`, `archived()`
- `featured()`, `trending()`
- `free()`, `premium()`
- `ordered()`
- `visibleToPublic()` — enforces: not soft deleted, `status = published`, non-null existing `publishedVersion`, `published_at <= now()`, and `category_id` belonging to an active category whose entire ancestor chain is active and not soft deleted (reusing `Category::filterVisible()`).

## 3. Versioning & Premium Content Protection

- `prompts.published_version_id` points to the live version; `prompts.draft_version_id` points to an in-progress draft version.
- Editing a draft version does not alter `publishedVersion`.
- Cross-prompt version assignment is blocked in two layers:
  1. `Prompt::booted()` `saving` guard throws `InvalidArgumentException` if a version does not belong to that prompt.
  2. PostgreSQL composite foreign keys `(published_version_id, id)` and `(draft_version_id, id)` referencing `prompt_versions(id, prompt_id)` enforce integrity even for raw SQL.
- `PromptVersion::$hidden` hides `template_content`, `negative_prompt`, `customization_schema`, and `settings` by default. Authorized endpoints must explicitly call `makeVisible(...)` after checking permissions or entitlements.

## 4. Permission Matrix

Integrated with existing Spatie roles/permissions (`api/config/rbac.php`) and `App\Policies\PromptPolicy`:

| Permission | Super Admin | Admin | Editor | User |
| --- | :---: | :---: | :---: | :---: |
| `prompts.view` | Yes | Yes | Yes | No |
| `prompts.create` | Yes | Yes | Yes | No |
| `prompts.edit` | Yes | Yes | Drafts only | No |
| `prompts.delete` | Yes | Yes | No | No |
| `prompts.restore` | Yes | Yes | No | No |
| `prompts.publish` | Yes | Yes | No | No |
| `prompts.archive` | Yes | Yes | No | No |
| `prompts.duplicate` | Yes | Yes | Yes | No |
| `prompts.reorder` | Yes | Yes | No | No |
| `prompts.manage-featured` | Yes | Yes | No | No |
| `prompts.manage-trending` | Yes | Yes | No | No |
| `prompts.manage-access` | Yes | Yes | No | No |
| `prompts.manage-images` | Yes | Yes | Drafts only | No |
| `prompts.view-versions` | Yes | Yes | Non-premium drafts (excluding published version) | No |
| `prompts.restore-versions` | Yes | Yes | No | No |

`prompts.update` is mapped to `prompts.edit` in `SyncRbacPermissions::LEGACY_MAP`.

## 5. Storage Architecture

Preview images store `disk` (default `local`) and relative `path` (e.g. `prompts/{uuid}.webp`) without hardcoded URLs. Future migration to S3 or Cloudflare R2 only requires configuring a filesystem disk and updating/migrating objects without schema changes.

## 6. Phase 3 Transition Strategy (`catalog_prompt_refs` & `catalog_prompt_tags`)

Phase 3 already tracks the 9 existing prompt references (`prm-001` through `prm-009`) in `catalog_prompt_refs` and `catalog_prompt_tags`.

During Phase 4.1:
- **Both tables remain untouched.** Existing 9 references are not deleted.
- Existing category and tag usage counts and delete protection continue working exactly as in Phase 3.
- `Category::prompts()` and `Tag::prompts()` are added alongside `promptRefs()` without replacing it.

Planned transition in **Phase 4.6** (actual data migration):
1. Import the 9 prompt records into `prompts`, `prompt_versions`, and `prompt_tag` using each record's existing `slug` so public URLs remain stable.
2. Reconcile counts between `catalog_prompt_refs` and `prompts` (and `catalog_prompt_tags` vs `prompt_tag`) inside an idempotent verification command.
3. Switch category/tag usage count queries and delete protection from `catalog_prompt_refs` to `prompts` atomically once all 9 records are verified.
4. Keep `catalog_prompt_refs` read-only for rollback safety until cutover is confirmed, then retire it in a dedicated cleanup migration.

## 7. Dynamic customization

Choose **Customizable Prompt** in the admin editor. Add ordered text, image, color, date, or dropdown fields. Each field has a label, a unique key, a required toggle, and an optional default. Use the key in the main or negative prompt as `{{business_name}}`. The editor lists unmatched placeholders and can render both templates with sample inputs.

The API accepts an ordered `customization_schema.fields` list on prompt creation and update. Keys start with a letter or underscore and use letters, digits, and underscores. Color defaults use six-digit hex, dates use `YYYY-MM-DD`, image defaults use HTTPS URLs, and dropdown defaults must match an option. Image files chosen in the admin preview stay local, with the filename substituted in the preview.

Publishing validates that all placeholders in both templates have matching fields. Changes are stored on the draft version and published together with the template. Earlier published versions retain their original schema. The customer-facing form and media upload integration follow the public catalog work.

## 8. Migration & Permission Sync Commands (For Later Execution)

Do **not** run these against Neon until you have taken a backup and verified `php artisan migrate:status`.

```sh
cd api
php artisan migrate:status
php artisan migrate
```

Permission synchronization (safe and idempotent):

```sh
cd api
php artisan rbac:sync --dry-run --restrict-legacy-editor-prompts
php artisan rbac:sync --restrict-legacy-editor-prompts
```

Omit `--restrict-legacy-editor-prompts` if you want to keep any legacy `prompts.delete` or `prompts.publish` grants that were manually assigned to `Editor`.

## 9. Phase 4.2 — Admin Prompt Management APIs

All admin prompt routes live under `/api/admin` and require `auth:sanctum`, `active`, `verified`, and `permission:admin.access` plus per-endpoint permissions and `PromptPolicy` checks.

Static routes (`/prompts/stats`, `/prompts/reorder`, `/prompts/bulk-action`) are registered before `/prompts/{prompt}`.

| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/admin/prompts/stats` | `prompts.view` | Aggregate prompt statistics (excludes trashed from active totals) |
| `GET` | `/api/admin/prompts` | `prompts.view` | Paginated search, filter, sort, and trash listing (no template content) |
| `POST` | `/api/admin/prompts` | `prompts.create` | Create draft prompt + initial version 1 |
| `POST` | `/api/admin/prompts/reorder` | `prompts.reorder` | Transactional `sort_order` update |
| `POST` | `/api/admin/prompts/bulk-action` | Per-prompt policy | Atomic bulk operations (max 100 IDs) |
| `GET` | `/api/admin/prompts/{prompt}` | `prompts.view` | Detail view (template content gated by authorization) |
| `PATCH` | `/api/admin/prompts/{prompt}` | `prompts.edit` | Partial update with draft isolation and mandatory `edit_token` |
| `DELETE` | `/api/admin/prompts/{prompt}` | `prompts.delete` | Soft delete (preserves versions, tags, images) |
| `POST` | `/api/admin/prompts/{prompt}/restore` | `prompts.restore` | Restore soft-deleted prompt safely as `draft` |
| `POST` | `/api/admin/prompts/{prompt}/duplicate` | `prompts.duplicate` | Duplicate as fresh `draft` with reset flags/counters |
| `POST` | `/api/admin/prompts/{prompt}/publish` | `prompts.publish` | Publish current draft (supports scheduled `published_at`) |
| `POST` | `/api/admin/prompts/{prompt}/unpublish` | `prompts.publish` | Move published prompt back to `draft` |
| `POST` | `/api/admin/prompts/{prompt}/archive` | `prompts.archive` | Archive draft or published prompt |
| `PATCH` | `/api/admin/prompts/{prompt}/featured` | `prompts.manage-featured` | Toggle `is_featured` |
| `PATCH` | `/api/admin/prompts/{prompt}/trending` | `prompts.manage-trending` | Toggle `is_trending` |
| `PATCH` | `/api/admin/prompts/{prompt}/access` | `prompts.manage-access` | Switch `free` / `premium` access |
| `GET` | `/api/admin/prompts/{prompt}/versions` | `prompts.view-versions` | Paginated version history |
| `GET` | `/api/admin/prompts/{prompt}/versions/{version}` | `prompts.view-versions` | Single version detail (scoped to prompt) |
| `POST` | `/api/admin/prompts/{prompt}/versions/{version}/restore` | `prompts.restore-versions` | Clone historical version into a new draft revision |

### Filtering, Sorting & Pagination (`GET /api/admin/prompts`)
- **Pagination**: `per_page` defaults to `20`, capped at `100`.
- **Search**: `search` matches `title`, `slug`, `short_description`, `category.name`, and `tags.name` with escaped LIKE wildcards (`ilike` on PostgreSQL, `like` on SQLite).
- **Filters**: `category_id` (includes direct subcategories), `subcategory_id`, `tag_ids[]`, `status`, `access_type`, `prompt_type`, `is_featured`, `is_trending`, `ai_model`, `aspect_ratio`, `language`, `created_by`, `date_from`, `date_to`, `trashed` (`except`/`with`/`only`).
- **Sorting**: `newest` (default), `oldest`, `title_asc`, `title_desc`, `most_viewed`, `most_copied`, `most_favorited`, `sort_order`, `recently_updated` (all with `id` tie-breaker).

### Concurrency & Versioning Workflow
- Send the latest detail response’s `edit_token` in the PATCH body or as a quoted `If-Match` header. Missing tokens return 422. On `409 STALE_RECORD`, reload and reconcile edits. The optional ISO `expected_updated_at` adds a time check. Use the new token after each save.
- Once published, editable metadata and tag assignments stay in `pending_changes` through unpublishing and archiving until the next publish. Access, ordering, featured and trending controls apply immediately. Customizable prompts require configured schema fields before publication.
- Use `POST /api/admin/prompts/{prompt}/unarchive` with `prompts.archive` to return an archived prompt to draft.
- Editing a published prompt updates or creates a separate `draft_version_id`; `published_version_id` is never mutated.
- Publishing locks the prompt row in a transaction, verifies an active category and ancestor chain, requires non-empty `template_content`, and rejects archived prompts (`409 INVALID_STATE_TRANSITION`).
- Restoring a historical version creates a brand-new `draft` revision without altering history or auto-publishing.

### Bulk Actions (`POST /api/admin/prompts/bulk-action`)
Supported `action` values (max `100` distinct IDs):
`publish`, `unpublish`, `archive`, `delete`, `restore`, `feature`, `unfeature`, `trend`, `untrend`, `set_access` (`access_type` required), `set_category` (`category_id` required).
Every prompt ID is authorized before any mutation runs, inside a single transaction.

### Error Status Codes
- `200` OK, `201` Created
- `401` Unauthenticated, `403` Forbidden, `404` Not Found
- `409` Conflict (`STALE_RECORD`, `INVALID_STATE_TRANSITION`)
- `422` Validation Error

### Deferred to Phase 4.4+
- Admin UI in `web/` and public catalog integration
- Migration of the 9 Phase 3 `catalog_prompt_refs` entries (Phase 4.6)
- Dynamic form builder, variable replacement, user media library, and brand profiles (Phases 5–8)

## 9.1 Phase 4.3 — Prompt Image Upload & Local Storage Management

Phase 4.3 implements protected admin APIs for uploading, replacing, reordering, and deleting prompt preview images, plus version-aware draft/published image isolation, physical duplication, publishing validation, authorized private previews, and a safe cleanup command. No frontend UI and no user media library are included.

### Storage directory structure

Only prompt image directories are created; the reserved user-upload tree is deferred to Phase 7 and no empty user directories are created.

```
storage/app/
├── public/
│   ├── categories/                         # Phase 3 covers (unchanged)
│   └── uploads/prompts/{prompt_id}/
│       ├── previews/{uuid}.webp            # published previews (~1600px max width)
│       └── thumbnails/{uuid}.webp          # published thumbnails (~400px max width)
└── private/
    └── uploads/prompts/{prompt_id}/
        ├── originals/{uuid}.{ext}          # private re-encoded originals (metadata stripped)
        └── drafts/
            ├── previews/{uuid}.webp        # unpublished draft previews
            └── thumbnails/{uuid}.webp      # unpublished draft thumbnails
```

PostgreSQL stores `disk` and relative `path` only — never absolute paths, client paths, or hardcoded URLs. Public preview/thumbnail URLs are generated from `APP_URL` via the public disk, while private (draft) preview and thumbnail URLs point to authorized admin endpoints. Disk names are server configuration (`PROMPT_IMAGE_DISK`, `PROMPT_PRIVATE_IMAGE_DISK`) and can later point at S3 or Cloudflare R2 without schema changes.

### Environment variables & PHP requirements

See `api/.env.example` for all defaults: `PROMPT_IMAGE_DISK=public`, `PROMPT_PRIVATE_IMAGE_DISK=local`, `PROMPT_IMAGE_MAX_SIZE_KB=5120`, `PROMPT_IMAGE_MAX_COUNT=10`, `PROMPT_IMAGE_MAX_WIDTH/HEIGHT=4096`, `PROMPT_IMAGE_MIN_WIDTH/HEIGHT=100`, `PROMPT_IMAGE_MAX_PIXELS=25000000`, `PROMPT_IMAGE_QUALITY=85`, `PROMPT_THUMBNAIL_WIDTH=400`, `PROMPT_PREVIEW_WIDTH=1600`, `PROMPT_IMAGE_FORMAT=webp`.

The project loads `api/dev/php/uploads.ini` for `php artisan serve` only. Restart the dev server after changing this file. Defaults allow 5 MiB per file, 64 MiB for the request and 20 PHP upload slots. Laravel enforces the 10-image limit per prompt. Configure production PHP and the reverse proxy separately.

Required PHP extensions: `gd` (or `imagick`), `exif`, `fileinfo`, `mbstring`, `pdo_pgsql`. `intervention/image` v3 is installed via Composer. PHP upload limits must allow the configured maximums: `upload_max_filesize`, `post_max_size` (at least `PROMPT_IMAGE_MAX_SIZE_KB` × `PROMPT_IMAGE_MAX_COUNT` for bulk uploads), and `max_file_uploads` ≥ `PROMPT_IMAGE_MAX_COUNT`.

Local development: ensure `php artisan storage:link` has created the `public/storage` symlink pointing at `storage/app/public`, set `APP_URL`, and ensure the web server user can write to `storage/app/public` and `storage/app/private`. Never link `storage/app/private` into the public directory.

### Image processing

`ImageProcessingService` validates the actual sniffed MIME type (`image/jpeg`, `image/png`, `image/webp` only), file size, header dimensions, and decoded pixel cap before expensive processing. Animated WebP/PNG, SVG, PHP, HTML, executables, corrupted images, and spoofed MIME types are rejected. Intervention Image v3 (GD driver) decodes, corrects EXIF orientation, and re-encodes the private original plus WebP preview and thumbnail variants, stripping metadata (including GPS) while preserving transparency and aspect ratio without upscaling.

### Additive migration (unapplied on Neon)

`2026_12_31_200500_add_prompt_image_storage_fields` adds additive metadata to `prompt_images` (`prompt_version_id`, `original_disk`, `original_path`, `thumbnail_disk`, `thumbnail_path`, `preview_width`, `preview_height`, `processing_status`, `visibility`) and replaces the single-primary partial index with one primary per `(prompt_id, COALESCE(prompt_version_id, 0), visibility)` group. Existing rows default to `visibility=draft`, `processing_status=ready`. Legacy prompts that were already published before Phase 4.3 are grandfathered when publishing without image edits. The Phase 4.1 migration is untouched. Apply deliberately after a Neon backup:

```sh
cd api
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_31_200500_add_prompt_image_storage_fields.php
```

### Admin image endpoints

All routes require `auth:sanctum`, `active`, `verified`, `permission:admin.access`, `permission:prompts.manage-images`, and `PromptPolicy::manageImages` (Editors only on editable drafts). `{image}` is always scoped to `{prompt}`. Static routes are registered before dynamic `{image}` routes.

| Method | Endpoint | Action |
| --- | --- | --- |
| `GET` | `/api/admin/prompts/{prompt}/images` | Active image set (draft if present, else published) |
| `POST` | `/api/admin/prompts/{prompt}/images` | Upload single image (`image`, `alt_text`, `is_primary`) → 201 |
| `POST` | `/api/admin/prompts/{prompt}/images/bulk` | Upload up to 10 images (`images[]`, `alt_texts[]`, `primary_index`) → 201 |
| `PATCH` | `/api/admin/prompts/{prompt}/images/{image}` | Update `alt_text` |
| `POST` | `/api/admin/prompts/{prompt}/images/{image}/replace` | Replace file (`image`, optional `alt_text`) |
| `POST` | `/api/admin/prompts/{prompt}/images/{image}/primary` | Set draft primary |
| `POST` | `/api/admin/prompts/{prompt}/images/reorder` | Reorder (`image_ids` listing all draft images) |
| `DELETE` | `/api/admin/prompts/{prompt}/images/{image}` | Delete draft image |
| `GET` | `/api/admin/prompts/{prompt}/images/{image}/preview` | Authorized private preview stream |
| `GET` | `/api/admin/prompts/{prompt}/images/{image}/thumbnail` | Authorized private thumbnail stream |

Example single upload (`multipart/form-data`):

```
POST /api/admin/prompts/4/images
image: poster.jpg
alt_text: Happy Uttarayan Festival Poster
is_primary: true
```

Response data contains only safe metadata: `id`, `prompt_id`, `url`, `thumbnail_url`, `alt_text`, `width`, `height`, `mime_type`, `file_size`, `is_primary`, `sort_order`, `visibility`, `preview_width`, `preview_height`, `original_filename`, and timestamps. Embedded in `AdminPromptResource` (`images`) and `AdminPromptListResource` (`primary_image`) with eager loading to avoid N+1 queries.

### Draft/published image isolation

Draft image edits (`visibility=draft`) never mutate published rows (`visibility=published`, tied to `prompt_version_id`). Editing images on a published prompt snapshots the live set into a separate draft set and, when needed, branches a new draft version mirroring metadata draft isolation. Publishing (`PromptService::publish` / bulk publish) promotes the draft set to the newly published version, copies immediately released previews onto the public preview disk, and keeps historical published rows intact. Draft files are never exposed through guessable permanent public URLs, and scheduled publishing does not expose unpublished preview files early. Scheduled assets remain private on disk. The catalog endpoint `GET /api/catalog/images/{image}/{preview|thumbnail}` checks the release time, category visibility and current published version on every request. No scheduler is required. Restoring a historical version recovers its associated published image references into a fresh draft set.

### Storage cleanup

`php artisan prompts:cleanup-images` is dry-run by default, reports candidate orphan files older than a safe minimum age (default 30 days, `--days`), never deletes files referenced by any `prompt_images` row (including soft-deleted prompts and historical versions), and only deletes when `--apply` is passed. Public category covers and other application files are untouched. Do not run `--apply` against real storage without reviewing the dry-run output.

### Activity logs

Image upload, bulk upload, replace, delete, primary change, reorder, and alt-text updates are logged under the `prompts` log with actor, prompt ID, image ID, and action metadata. Raw content, private paths, signed URLs, and credentials are never logged.

### Testing

`tests/Feature/PromptImageApiTest.php` covers valid JPG/PNG/WebP uploads, transparency, invalid/corrupt/oversized/undersized files, count limits, bulk uploads, primary management, reordering, replacement, alt-text updates, authorization/editor restrictions, cross-prompt rejection, draft/published and scheduled isolation, historical version restoration, duplicate independence, cleanup, missing files, soft delete/restore, activity logs, and category regression. Tests use `Storage::fake()` and real GD-generated image fixtures on an isolated database.

## 9.2 Phase 4.5 — Admin Prompt Editor UI

Review status and outstanding issues are tracked in the [Phase 4 handoff](PHASE-4-HANDOFF.md).

### Routes
- `/admin/prompts` — Phase 4.4 listing page (now includes **Create Prompt**, **Edit**, **Preview**, **Manage Images**, and **Version History** actions).
- `/admin/prompts/new` — Create new draft prompt workspace with local image staging before first save.
- `/admin/prompts/[id]/edit` — Full prompt editor with live card preview, image gallery, publishing/scheduling controls, SEO preview, and version history drawer (`?versions=1` auto-opens the drawer).

Nested routes keep the **Prompts** navigation item active via `web/app/admin/layout.tsx`.

### Key Workflows
- **Create + Image Upload Workflow**: On `/admin/prompts/new`, selecting images only stages local previews (`URL.createObjectURL`). Saving creates the draft prompt via `POST /api/admin/prompts`, stores the returned ID, uploads queued images via `POST /api/admin/prompts/{id}/images` with real `XMLHttpRequest` progress events (`multipart/form-data`, never setting `Content-Type` manually), refreshes prompt state, and navigates to `/admin/prompts/{id}/edit`. Failed image uploads preserve the created draft and expose per-image retry.
- **Draft Isolation & Concurrency**: Detail responses provide `edit_token`. Every `PATCH /api/admin/prompts/{id}` sends both `edit_token` and `If-Match`. HTTP `409 STALE_RECORD` preserves local form edits, displays a conflict banner, and offers safe reload.
- **Publishing & Scheduling**: Supports Save Draft, Publish Now, Schedule Publish (local date/time converted to ISO 8601 UTC with past-date validation), Unpublish, Archive, Return to Draft, Duplicate, Restore, and Move to Trash. Customizable drafts need a valid schema with every template variable bound before publishing.
- **Version History**: Drawer backed by `GET /versions`, `GET /versions/{version}`, and `POST /versions/{version}/restore` with inline line diff comparison and confirmation dialog.
- **Security & Permissions**: All action controls respect the signed-in account's `prompts.*` permissions. Premium template content is hidden if the backend omits it. Unsaved form data is never written to `localStorage` or `sessionStorage`.

### Remaining Phase 4.6 Work
- Migrate the 9 existing `catalog_prompt_refs` entries into `prompts`, `prompt_versions`, and `prompt_tag`.
- Reconcile category/tag counts and switch delete protection to `prompts`.

The migrations roll back in reverse order:
1. `prompt_tag`
2. `prompt_images`
3. `prompts.published_version_id` / `prompts.draft_version_id` (and composite FKs on PostgreSQL)
4. `prompt_versions`
5. `prompts`

Rolling back removes only the Phase 4.1 tables and columns. Existing Phase 2 auth tables and Phase 3 `categories`, `tags`, `catalog_prompt_refs`, and `catalog_prompt_tags` remain intact.


## Phase 4.4 — Admin prompt library

Open `/admin/prompts` with `prompts.view`. Search, filters, sorting and pagination run on the server. Category choices and tags come from the active catalog. The four totals cover the whole library. Published includes scheduled records. A draft primary image takes precedence over the current published preview.

Select a title or the row menu for the preview and available actions. Select records on one page for a bulk action. Changing the result page resets selection. The confirmation dialog offers actions applicable to the entire selection. Moving a prompt to Trash preserves its history. Restoring returns it to draft. Creation and editing are part of Phase 4.5.
