# Categories and tags

Use `/admin/categories` to create categories and subcategories, choose icons, upload covers, change visibility and manage the featured homepage grid. Reorder siblings by dragging or with the arrow buttons. Use `/admin/tags` to manage tags. Explore shows filters for active tags in use. Inactive branches are hidden from public browsing.

Admin and Super Admin have full access by default. Editors can view, create and edit. The Laravel policies enforce these permissions. Linked records are protected from deletion. Category slugs and referenced tag slugs remain stable.

## Deployment

From the api directory, review pending migrations with `php artisan migrate:status`. Apply the four catalog migrations dated 2026-12-31. On a shared database run each operation once.

```sh
php artisan rbac:sync --dry-run --restrict-legacy-editor
php artisan rbac:sync --restrict-legacy-editor
php artisan catalog:import-taxonomy database/imports/taxonomy.json
php artisan catalog:import-taxonomy database/imports/taxonomy.json --apply
php artisan catalog:import-taxonomy database/imports/taxonomy.json
```

The optional restriction removes legacy category and tag delete grants from Editor. Review custom grants before applying. The initial import adds 6 categories, 12 tags and 9 prompt references. Repeating the preview should report zero new rows. The prompt content remains in the web catalog until Phase 4. The references link existing prompt slugs to categories and style tags.

## Storage

For local covers run `php artisan storage:link` and configure APP_URL for the Laravel server. The default public disk stores files on that machine. To share covers across computers configure the same object storage disk in Laravel on each machine and select it with CATALOG_IMAGE_DISK. Neon stores the image path.
