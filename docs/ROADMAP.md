# 1stPrompts development roadmap

Phase 1 established the Next.js website and admin UI in `web/` and the Laravel API in `api/`.
All phases use MySQL Server for application data. Keep one login for staff and customers.

## Phase 2 — Authentication and admin panel

**Open requirement: use MySQL Server only.** MariaDB on port 3307 was a temporary
workaround after the original XAMPP instance crashed. The switch to MySQL is pending.

- [ ] Back up the temporary data and preserve the original database files. Review both sources before importing any records.
- [ ] Configure Laravel to connect to MySQL Server using the mysql driver and the 1stprompts database. Verify the server product with SELECT VERSION() and @@version_comment.
- [ ] Run migrations and seed roles. Verify account counts, permissions, login redirects, logout, dashboard and activity logs against MySQL. Run integration tests on a separate MySQL test database.
- [ ] Configure and test Google sign-in, verification emails and password reset delivery.
- [ ] Reconcile existing Supabase identities, favourites, copy history and subscription entitlements before live cutover.

See [Authentication](AUTHENTICATION.md) and [Admin panel](ADMIN-PANEL.md).

## Phase 3 — Categories and tags

- [ ] Inventory existing categories, tags, slugs and prompt references.
- [ ] Add MySQL tables, Laravel policies and APIs, and Next.js admin forms for creation, editing, ordering and visibility.
- [ ] Verify unique slugs, permission checks and safe handling of categories or tags still used by prompts.

## Phase 4 — Prompt management

- [ ] Map existing prompt fields, preview images, categories, tags, ratios and free or premium access.
- [ ] Add admin search, creation, editing, preview, draft and publishing controls.
- [ ] Verify unpublished prompts stay private and existing public links remain valid.

## Phase 5 — Dynamic customization builder

- [ ] Let admins define ordered fields per prompt, including text, images, colours, dates and dropdowns. Support defaults, required fields and validation.
- [ ] Bind fields to named template variables and version published templates. Reject unresolved variables.
- [ ] Preview two different prompt forms and verify edits leave earlier saved versions intact.

## Phase 6 — Website and API integration

- [ ] Connect Explore, search, filters and prompt detail pages to published Laravel data. Preserve existing routes and standard Copy Prompt.
- [ ] Render the personalization form from the selected template. Handle loading, empty and error states.
- [ ] Verify published edits appear on the website and premium content stays protected.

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
- [ ] Enforce free limits and premium access in Laravel across standard and personalized copies.
- [ ] Test renewals, cancellation, payment failures, duplicate notifications and copy retries without double charging.
