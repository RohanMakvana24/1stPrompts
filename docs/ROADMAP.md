# 1stPrompts development roadmap

Phase 1 established the Next.js website and admin UI in `web/` and the Laravel API in `api/`.
All phases use Neon PostgreSQL (`DB_CONNECTION=pgsql`) for application data.
Keep one login for staff and customers. See the [January 1 handoff](HANDOFF-2027-01-01.md) for the latest verification and next steps.

## Phase 2 — Authentication and admin panel

PostgreSQL is the selected database. Preserve the current connection and data.
Phase 1 authentication is implemented in the existing Sanctum, Next.js and
Spatie setup. See [Authentication](AUTHENTICATION.md) for the full flow.

- [x] Phase 1 authentication: registration, mandatory email verification with
automatic login, resend cooldown, login rules, password recovery, branded
Laravel Blade email templates, Brevo SMTP configuration and activity logging.
- [x] Verified the email verification migration on shared Neon (batch 2).
- [ ] Provide Brevo SMTP credentials (`MAIL_USERNAME`, `MAIL_PASSWORD`,
`MAIL_FROM_ADDRESS`) and verify real email delivery.
- [x] Implement Phase 2 Google OAuth: customer signup/login, secure account
linking, recent authentication, profile connected accounts, set password,
disconnect protection, admin provider visibility/filtering, migration and
mocked automated tests. See [Google OAuth setup](GOOGLE-OAUTH-SETUP.md).
- [x] Verified the Google OAuth migration on shared Neon (batch 3).
- [ ] Verify real Google OAuth sign-in and account linking in the browser.
- [ ] Reconcile existing Supabase identities, favourites, copy history and subscription entitlements before live cutover.

See [Authentication](AUTHENTICATION.md) and [Admin panel](ADMIN-PANEL.md).

## Phase 3 — Categories and tags

- [x] Inventory existing categories, tags, slugs and prompt references.
- [x] Add PostgreSQL tables, Laravel policies and APIs, and Next.js admin forms for creation, editing, ordering and visibility.
- [x] Verify unique slugs, permission checks and safe handling of categories or tags still used by prompts.

## Phase 4 — Prompt management

- [x] Phase 4.1: PostgreSQL-compatible schema (`prompts`, `prompt_versions`, `prompt_images`, `prompt_tag`), enums, Eloquent models, version isolation, partial unique primary image index, `PromptPolicy`, RBAC permission sync, factories, isolated tests, and documentation. See [Prompt management](PROMPT-MANAGEMENT.md).
- [x] Phase 4.1 migrations applied to the shared Neon database.
- [x] Phase 4.2: Admin prompt REST APIs, FormRequest validation, API Resources, `PromptService`, `PromptSlugService`, optimistic concurrency, draft/published version isolation, publishing workflow, bulk actions, reordering, stats, activity logging, and feature tests.
- [x] Synced prompt permissions on Neon and verified Editor cannot publish or delete.
- [x] Phase 4.3: Prompt preview image upload/replace/reorder/delete/primary APIs, local public + private storage layout, `ImageProcessingService`/`MediaStorageService`/`PromptImageService`, version-aware draft/published image isolation, publishing validation, physical image duplication on duplicate, authorized private previews, additive migration, `prompts:cleanup-images`, activity logs, and isolated tests. See [Prompt management](PROMPT-MANAGEMENT.md).
- [x] Applied the Phase 4.3 additive migration (`2026_12_31_200500_add_prompt_image_storage_fields`) to Neon in batch 6.
- [x] Phase 4.4 — Admin prompt list and grid, search, filters, pagination, previews, trash and bulk actions.
- [ ] Phase 4.5 — [Editor QA and open fixes](PHASE-4-HANDOFF.md). Implemented UI for Admin prompt create/edit workspace (`/admin/prompts/new`, `/admin/prompts/[id]/edit`), preview image gallery & uploader with real XHR progress, live desktop/mobile card preview, publishing/scheduling controls, SEO preview, version history drawer with diff & restore, `edit_token` optimistic concurrency, and unsaved changes protection.
- [x] Verify the public API excludes drafts, archived, scheduled and trashed prompts. The current salon detail URL passed browser verification.
- [x] Phase 4.6 importer, legacy ID mapping and configurable taxonomy cutover implemented. See [Phase 4 handoff](PHASE-4-HANDOFF.md#phase-46--migrate-the-nine-existing-prompts).
- [x] Imported and reconciled all nine legacy prompts and covers. The nine records were later moved to Trash at the owner's request.
- [ ] Reconcile category and tag counts against the current catalog, then enable the managed taxonomy setting on the target deployment.

## Phase 5 — Dynamic customization builder

- [x] Let admins define ordered fields per prompt, including text, images, colours, dates and dropdowns. Support defaults, required fields and validation.
- [x] Bind fields to named template variables and version published templates. Reject unresolved variables.
- [x] Add an admin preview for different prompt forms. API regression coverage verifies that editing a draft leaves earlier published versions intact.

## Phase 6 — Website and API integration

- [x] Connect Homepage, Explore, search, filters and prompt detail pages to published Laravel data. Preserve existing routes and standard Copy Prompt.
- [x] Render customer personalization fields from the published version and preview salon text or a selected logo on the cover.
- [x] Serve published edits through the catalog and enforce premium template access on Laravel.
- [x] Store account favorites and copy history in Laravel. Validate personalization values and the published version when recording a copy. Free accounts have two copies per IST calendar day.

## Phase 7 — My Media and brand profile

- [ ] Add private uploads, thumbnails, brand name, default logo, colours and CTA.
- [ ] Support inline uploads, reusable media selection, ordered photos and deletion.
- [ ] Verify ownership across two accounts and reuse one logo across two offers.

## Phase 8 — Personalized prompt generation

- [ ] Render preview and final text in Laravel. Support Gujarati and English, optional sections, saved drafts and exact offer text.
- [ ] Offer consent-based temporary links and numbered attachments. Handle expired links, clipboard failures and duplicate copy attempts.
- [ ] Test a pizza promotion end to end on desktop and mobile. The release ends at Copy Prompt. See the [media plan](BRAND-MEDIA-PLAN.md).

## Phase 9 — Subscriptions and payments

- [ ] Add plan management, checkout, verified payment notifications, transactions and subscription history.
- [x] Enforce free limits and premium access in Laravel across standard and personalized copies (implemented in Phase 6).
- [ ] Test renewals, cancellation, payment failures, duplicate notifications and copy retries without double charging.
