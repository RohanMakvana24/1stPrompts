import type {
  AdminUserRecord,
  Category,
  CopyHistoryEntry,
  CopyPromptRpcResponse,
  Prompt,
  PromptAspectRatio,
  PromptOverlayVariant,
} from './types';

function inferIcon(slug: string): Category['icon'] {
  const s = slug.toLowerCase();
  if (s === 'all' || s === 'home') return 'home';
  if (s.includes('fashion') || s.includes('cloth') || s.includes('retail'))
    return 'shirt';
  if (s.includes('salon') || s.includes('beauty') || s.includes('spa'))
    return 'scissors';
  if (s.includes('restaurant') || s.includes('food') || s.includes('cafe'))
    return 'utensils';
  if (s.includes('electronic') || s.includes('tech') || s.includes('gadget'))
    return 'smartphone';
  if (s.includes('jewel') || s.includes('gold')) return 'gem';
  if (s.includes('real-estate') || s.includes('property')) return 'building';
  if (s.includes('trending')) return 'flame';
  if (s.includes('latest')) return 'clock';
  if (s.includes('premium')) return 'star';
  return 'grid';
}

export function mapCategoryRow(row: Record<string, unknown>): Category {
  const slug = String(row.slug ?? 'general');
  const rawIcon = row.icon ? String(row.icon).toLowerCase() : '';
  const validIcons: Category['icon'][] = [
    'home',
    'shirt',
    'scissors',
    'utensils',
    'smartphone',
    'gem',
    'building',
    'flame',
    'clock',
    'star',
    'grid',
  ];
  const icon: Category['icon'] = validIcons.includes(rawIcon as Category['icon'])
    ? (rawIcon as Category['icon'])
    : inferIcon(slug);

  return {
    id: String(row.id ?? slug),
    name: String(row.name ?? slug),
    slug,
    icon,
    description: String(row.description ?? ''),
    prompt_count: Number(row.prompt_count ?? 0),
    sort_order: Number(row.sort_order ?? 99),
  };
}

export function mapPromptRow(row: Record<string, unknown>): Prompt {
  const joined = row.categories as Record<string, unknown> | null | undefined;
  const categoryName = String(joined?.name ?? row.category ?? 'General');
  const categorySlug = String(joined?.slug ?? row.category_slug ?? 'general');
  const aspectRaw = String(row.aspect_ratio ?? '1:1');
  const aspectRatio: PromptAspectRatio = (
    ['1:1', '4:5', '16:9', '9:16'].includes(aspectRaw) ? aspectRaw : '1:1'
  ) as PromptAspectRatio;

  const overlayRaw = String(row.overlay_variant ?? 'custom-photo');
  const validOverlays: PromptOverlayVariant[] = [
    'fashion-sale',
    'beauty-salon',
    'burger-promo',
    'earbuds-tech',
    'editorial-trench',
    'restaurant-flatlay',
    'jewellery-luxe',
    'custom-photo',
  ];

  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? 'Untitled Prompt'),
    slug: String(row.slug ?? row.id ?? ''),
    category: categoryName,
    category_id: row.category_id
      ? String(row.category_id)
      : joined?.id
        ? String(joined.id)
        : null,
    category_slug: categorySlug,
    style: String(row.style ?? 'Minimalist'),
    aspect_ratio: aspectRatio,
    is_premium: Boolean(row.is_premium),
    is_trending: Boolean(row.is_trending),
    copy_count: Number(row.copy_count ?? 0),
    ai_model: typeof row.ai_model === 'string' ? row.ai_model.trim() : undefined,
    creator_name: typeof row.creator_name === 'string' ? row.creator_name.trim() : undefined,
    creator_avatar_url: typeof row.creator_avatar_url === 'string' ? row.creator_avatar_url : undefined,
    image_url: String(row.image_url ?? ''),
    description: row.description ? String(row.description) : undefined,
    prompt_text: String(row.prompt_text ?? ''),
    frame_bg: String(row.frame_bg ?? '#F4F4F5'),
    overlay_variant: validOverlays.includes(overlayRaw as PromptOverlayVariant)
      ? (overlayRaw as PromptOverlayVariant)
      : 'custom-photo',
    overlay_eyebrow: String(row.overlay_eyebrow ?? categoryName.toUpperCase()),
    overlay_headline: String(row.overlay_headline ?? row.title ?? ''),
    overlay_subline: String(row.overlay_subline ?? row.style ?? ''),
    overlay_cta: String(row.overlay_cta ?? 'SHOP NOW'),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapCopyLogRow(row: Record<string, unknown>): CopyHistoryEntry {
  const joined = row.prompts as Record<string, unknown> | null | undefined;
  const cat = joined?.categories as Record<string, unknown> | null | undefined;
  const aspectRaw = String(joined?.aspect_ratio ?? '1:1');
  const aspectRatio: PromptAspectRatio = (
    ['1:1', '4:5', '16:9', '9:16'].includes(aspectRaw) ? aspectRaw : '1:1'
  ) as PromptAspectRatio;

  return {
    id: String(row.id ?? `log-${Date.now()}`),
    promptId: String(row.prompt_id ?? joined?.id ?? ''),
    promptSlug: String(joined?.slug ?? ''),
    promptTitle: String(joined?.title ?? 'Prompt'),
    category: String(cat?.name ?? joined?.category ?? 'General'),
    aspectRatio,
    copiedAt: String(row.copied_at ?? new Date().toISOString()),
    promptText: String(joined?.prompt_text ?? ''),
    source: 'library',
  };
}

export function mapProfileToAdminUser(
  row: Record<string, unknown>
): AdminUserRecord {
  const planRaw = String(row.plan ?? 'free').toLowerCase();
  const roleRaw = String(row.role ?? 'user').toLowerCase();
  return {
    id: String(row.id ?? ''),
    name: String(row.full_name || row.email || 'User'),
    email: String(row.email ?? ''),
    business: roleRaw === 'admin' ? 'Admin' : 'Member',
    role: roleRaw === 'admin' ? 'admin' : 'user',
    plan: planRaw === 'pro' ? 'pro' : 'free',
    copiesCount: Number(row.copies_count ?? 0),
    joinedAt: row.created_at
      ? String(row.created_at).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
  };
}

function parseOptionalNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function normalizeRpcCopyResult(raw: unknown): CopyPromptRpcResponse {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object') {
    return { success: false, error: 'UNKNOWN_ERROR' };
  }
  const obj = item as Record<string, unknown>;
  const code = String(obj.error ?? obj.code ?? '').toUpperCase();
  const remaining = parseOptionalNumber(
    obj.remaining_copies ?? obj.remaining ?? obj.copies_remaining
  );
  const copyCount = parseOptionalNumber(obj.copy_count);

  return {
    success: Boolean(obj.success),
    error: code || undefined,
    code: code || undefined,
    message: obj.message ? String(obj.message) : undefined,
    prompt_text: obj.prompt_text ? String(obj.prompt_text) : undefined,
    remaining_copies: remaining,
    copy_count: copyCount ?? undefined,
  };
}
