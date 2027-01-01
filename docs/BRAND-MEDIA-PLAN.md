 # 1stPrompt | My Media and personalized prompts

**Phase 8 is implemented.** Open `/prompts/pizza-offer` and choose Customize. Verified customers can pick My Media images or upload inline. The poster mockup illustrates layout. The Laravel preview and copy endpoints render prompt text. No external image generator runs here.

## Current implementation

- After applying migrations, run `php artisan catalog:install-pizza <admin-email>` from `api` on a new environment with the active restaurant category. This creates the Pizza Offer template once. It uses the existing publication and image services.
- Pizza Offer supports English and Gujarati instructions, one logo and up to three photos. It keeps the supplied offer and CTA in their original language. Lines wrapped in `[[...]]` are omitted if any referenced field is blank. Translations are stored on the template version and apply only while the source matches. Supply a matching translation when editing the source.
- Preview with `POST /api/personalizations/{id}/preview`. List and save named drafts using GET and POST at `/api/personalizations/{id}/drafts`. Each user can keep 30 drafts per prompt. Supply the revision when updating or deleting a draft.
- Copy uses the existing catalog copy endpoint. A UUID identifies one attempt, including retries and refreshing expired links while the same inputs remain open. History stores numbered attachment text and media IDs only. Preview and draft saves do not count against the daily limit.
- Attachment mode is the default. The logo-only pizza poster uses “Copy prompt with links”. With consent, Laravel issues separate 15-minute links for selected media and the poster. Anyone with a link can read that image until expiry. The endpoint rechecks ownership or publication on each request. Deleting the media or clearing the grant cache invalidates the link.

Set `PUBLIC_MEDIA_URL` in `api/.env` to an HTTPS origin pointing at the Laravel API. It defaults to `APP_URL`. Localhost URLs only work locally. Temporary tunnel addresses change after restarting the tunnel. Update this setting and clear the config cache before copying again. For a dedicated media domain, forward only GET and HEAD for `/media/[a-f0-9]{48}.webp` to Laravel. Disable access logging for that path and bypass CDN caching. Use a persistent shared Laravel cache across API workers. Keep B2 private. The token hash and image reference are cached, while copy history excludes active links. External tool URL ingestion depends on the tool. Use numbered downloads when needed.

With [Backblaze B2 or Cloudflare R2 uploads](R2.md) enabled, Laravel uses the private media prefix. In local mode Laravel stores private WebP downloads and thumbnails under `api/storage/app/customer-media`. Back up this directory with the database and keep all API instances on the same persistent volume. The Neon database holds metadata only. Uploads accept PNG, JPEG and WebP up to 2 MB and 4096 × 4096 pixels, with 50 items per account. Deleting a default logo clears its reference.

`GET /api/media` returns the ordered library and brand together. `PUT /api/media/order` takes the complete ordered list of IDs. Image fields with `logo` in their key use logos. Other image fields use photos. Brand defaults populate `brand_name`, `business_name`, `salon_name`, `cta`, `call_to_action`, `brand_color`, `primary_color` and `secondary_color` when present.

## Original design and release notes

The following plan records the original proposal. The implementation details above take precedence.

### Product goal

A pizza shop owner uploads their logo once, picks a pizza photo and enters today's offer. They copy **one complete prompt** with the correct asset references, brand details, artwork instructions and exact post text. The next promotion can reuse the same media.

The first release ends at Copy Prompt. The user pastes the prompt into their chosen image tool to generate the post. Generating or publishing posts inside 1stPrompt would be a separate decision.

## Customer journey

1. **My Media** — Open the account menu, sign in and upload a transparent logo. Set it as the default logo. Save a business name, optional brand colours and preferred call to action.
2. **Choose a design** — Open a prompt from Explore and select **Personalize** on its detail page. Keep the current standard Copy Prompt option available.
3. **Choose images** — Show the default logo and its thumbnail. Allow replacing or removing it for just this post. Pick product photos from My Media or upload directly here. Inline uploads also appear in My Media. Choose a main photo and optionally reorder supporting photos.
4. **Fill in the offer** — Enter the product, offer, language, optional dates, contact details and call to action. Preselect the template's aspect ratio. For missing optional fields omit the corresponding instructions. Flag missing required fields before copying.
5. **Review** — Show the selected thumbnails, exact advertising text and one combined prompt preview. Use readable asset labels in preview. Changing a selection updates the preview and leaves the original template intact.
6. **Copy Prompt** — Laravel resolves the selected media and returns one final text block. Include the actual temporary image URLs for link-capable tools. Confirm clipboard success and show when the links expire. If clipboard access fails, offer manual selection of the same text.
7. **Reuse** — Reopen a saved configuration, change the offer and copy again with fresh links. Replacing the default logo affects future selections. Flag missing assets in older configurations before copying.

## Example of the single copied prompt

Illustrative input for a fictional shop. The URLs below are examples. In production Laravel inserts fresh links to the selected files.

```text
Create one finished 1080 × 1350 Instagram feed graphic for Pizza Corner.

Use the original shop logo from https://media.example.com/r/demo-logo
Use the actual Margherita pizza photo from https://media.example.com/r/demo-pizza
If the files are attached, use attachment 1 as the logo and attachment 2 as the pizza.

Place the logo at the top left with clear space. Preserve its colours, lettering
and proportions. Feature the pizza prominently on the lower half against a warm
cream background. Use tomato red for the headline and deep green for the CTA.
Keep the food visible and the text legible at phone size.

Use exactly this visible copy in addition to the logo:
Headline — Buy 1 Get 1 Free
Product — Margherita Pizza
CTA — Order on WhatsApp

Keep URLs out of the artwork. Do not invent prices, contact details or dates.
If either asset is inaccessible, ask for the missing file before generating.
Return one finished graphic.
```

## Image delivery and privacy

- Keep originals in private cloud object storage. My Media is each user's view of their own records. Laravel stores object keys and ownership, generates thumbnails and controls access.
- Ask before sharing assets via temporary links. Explain that anyone holding a link can read that selected image until expiry. Proposed lifetime is 30 minutes. Issue links only at final copy and use separate, opaque, revocable tokens per asset. Store token hashes and expiration times.
- For an external image tool to read a link, it must support fetching that image without a 1stPrompt login. A pasted URL alone cannot guarantee image ingestion or exact logo reproduction. Verify each intended tool with real uploads before claiming support.
- **Attachment mode** — For tools that require file uploads or users who prefer private attachments, offer downloads in the order shown. Generate one prompt referring to the numbered attachments and omit URLs. The customer attaches the files alongside that prompt.
- Deleting media immediately disables future reads through our links and queues cleanup of originals and thumbnails. Copies already downloaded by third parties are outside that control. Exclude live tokens and signed URLs from history, logs and analytics.

## Laravel implementation plan

### Boundaries

- Keep existing Next.js pages and components. Add My Media, a reusable media picker and the personalization panel. All storage credentials, validation, authorization, prompt rendering and copy accounting stay in Laravel.
- Start by mapping the existing signed-in identity to a stable Laravel user. Validate the current session server-side. Use a Laravel policy for each brand, media item and draft. Never accept a client-supplied owner ID.
- Use a private S3-compatible disk through Laravel Storage. The provider is open. Start with Laravel handling uploads and queue thumbnail generation and cleanup. Show upload progress, processing, ready and failed states.
- Suggested starting limits are one logo and up to three photos per post, PNG/JPEG/WebP, 10 MB per image. Validate decoded format, dimensions and total storage allowance. Preserve logo transparency, normalize photo orientation and remove location metadata. Clean up partial uploads and allow retries.

### Records

| Record | Main fields |
| --- | --- |
| Brand profile | owner, display name, palette, default logo media ID, default CTA |
| Media asset | owner, role, private object and thumbnail keys, MIME type, dimensions, bytes, status, deletion time |
| Template version | catalog prompt ID, version, allowed fields, required asset roles, layout instructions |
| Personalized draft | owner, brand, template version, input values, ratio, language, ordered media IDs and roles |
| Media grant | asset ID, token hash, expiry, revocation time |
| Copy event | owner, draft version, idempotency key, usage result, timestamp |

### Proposed Laravel endpoints

| Method and path | Responsibility |
| --- | --- |
| GET / PUT /api/brand | Read and update brand defaults |
| GET / POST /api/media | List owned media by role or upload a file |
| DELETE /api/media/{id} | Revoke access, clear default references and queue deletion |
| GET /api/media/{id}/download | Download an owned file for attachment mode |
| POST /api/personalizations/preview | Validate inputs and return rendered preview with asset labels |
| POST /api/personalizations | Save a draft with ordered media references |
| GET / PATCH /api/personalizations/{id} | Reopen or update an owned draft |
| POST /api/personalizations/{id}/copy | Authorize, check entitlement, issue grants and return final prompt and expiry |
| GET /r/{token} | Validate an active grant and stream only the selected image |

### Rendering and usage rules

- Start with a structured pizza promotion template. Bind named fields to approved slots instead of appending brand text to a template that already advertises a different business. Keep user-entered text separate from layout instructions. Validate lengths, preserve Gujarati and English text and reject unresolved placeholders.
- Preview and copy share one Laravel renderer. The server reloads the template and verifies ownership, readiness and role of every asset. Require the reviewed draft version and reject stale selections.
- Preserve current free-copy and premium rules. Integrate the existing entitlement and usage source before enabling personalized copy. Avoid charging both Laravel and the existing copy handler for one action. Uploads and previews are free.
- Use one idempotency key per copy attempt. Record usage once on successful issuance. Retry a failed clipboard write with the same result. Refresh expired links for an unchanged, authorized copy without another charge. Store media references so history can reconstruct the text with fresh links.

## Delivery order

1. **Proof of concept** — Test a real logo and food photo with the intended image tools. Record URL support, attachment requirements and logo fidelity. Choose the supported default mode.
2. **Laravel media library** — Connect identity, private storage and upload validation. Build My Media, default logo selection, downloads and deletion.
3. **Personalization** — Add the detail-page panel, pizza template, inline uploads, preview and draft editing.
4. **Final copy** — Integrate entitlements, temporary links, attachment mode, clipboard recovery and history. Expand to other categories after the pizza flow passes.

## Release checks

- Upload one logo once and reuse it across two offers. A new product photo uploaded on the detail page appears in My Media after refresh.
- A second account cannot list, preview, select, download or delete the first account's private media. Expired and revoked links fail.
- Verify the combined prompt has exactly the selected files, correct roles, exact offer, correct ratio and no sample URLs or unresolved fields.
- Test logo-free posts, missing photos, rejected uploads, interrupted uploads, stale drafts, invalid links, clipboard denial, double clicks, free limits and premium access.
- Complete both delivery modes on mobile and desktop. Review the generated test graphic for the real product, logo accuracy and exact offer before marking a tool supported.
