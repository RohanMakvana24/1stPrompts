import type { Category } from './types';

/**
 * Category icon names accepted by the API (mirrors
 * `api/config/catalog.php` and the `Category['icon']` union in types.ts).
 */
export const CATEGORY_ICONS = [
  'home',
  'shirt',
  'scissors',
  'utensils',
  'utensils-crossed',
  'smartphone',
  'gem',
  'building',
  'building-2',
  'flame',
  'clock',
  'star',
  'grid',
  'store',
  'briefcase',
  'party-popper',
  'plane',
  'megaphone',
  'sparkles',
  'graduation-cap',
  'stethoscope',
  'dumbbell',
  'croissant',
  'luggage',
  'share-2',
  'leaf',
  'heart',
  'music',
  'camera',
  'gift',
  'book',
  'car',
  'bike',
  'palette',
  'film',
  'coffee',
  'globe',
  'zap',
  'shield',
  'rocket',
  'tag',
  'folder',
  'layers',
  'map-pin',
  'wallet',
  'bed',
  'pill',
  'baby',
  'paw-print',
  'mountain',
  'waves',
  'anchor',
  'ticket',
  'wrench',
  'hammer',
  'key',
  'calculator',
  'ruler',
  'gamepad-2',
  'flower-2',
  'watch',
  'laptop',
] as const satisfies readonly Category['icon'][];

/** Shape returned by `GET /api/categories`. */
export interface PublicCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  is_featured: boolean;
  sort_order: number;
  prompt_count: number;
  prompt_tags?: Record<string, string[]>;
  parent: { id: number; name: string; slug: string } | null;
}

export function isCategoryIcon(value: unknown): value is Category['icon'] {
  return (
    typeof value === 'string' &&
    (CATEGORY_ICONS as readonly string[]).includes(value)
  );
}

/** Map a public API category into the site-wide Category shape. */
export function mapApiCategory(row: PublicCategory): Category {
  return {
    id: String(row.id),
    name: row.name,
    slug: row.slug,
    icon: isCategoryIcon(row.icon) ? row.icon : 'grid',
    description: row.description ?? '',
    prompt_count: row.prompt_count ?? 0,
    sort_order: row.sort_order ?? 0,
    is_active: true,
    is_featured: row.is_featured,
    image_url: row.image_url,
    prompt_tags: row.prompt_tags,
  };
}

/** Row returned by the admin list endpoints (`GET /api/admin/categories`). */
export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  image_path: string | null;
  is_featured: boolean;
  sort_order: number;
  prompt_count: number;
  parent: { id: number; name: string; slug: string } | null;
  parent_id: number | null;
  is_active: boolean;
  children_count: number;
  trashed: boolean;
  created_by: number | null;
  updated_by: number | null;
  creator: string | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
}

export interface CategoryStats {
  total: number;
  active: number;
  featured: number;
  subcategories: number;
}

export interface AdminCategoryListResponse {
  success: boolean;
  data: AdminCategory[];
  stats: CategoryStats;
  meta?: { current_page: number; last_page: number; total: number };
}

/** Node returned by the category tree endpoints. */
export interface CategoryTreeNode {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image_path: string | null;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  prompt_count: number;
  children: CategoryTreeNode[];
}

/** Row returned by the admin tag list (`GET /api/admin/tags`). */
export interface AdminTag {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  usage_count: number;
  is_active: boolean;
  trashed: boolean;
  creator: string | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
}

export interface TagStats {
  total: number;
  active: number;
  used: number;
}

export interface AdminTagListResponse {
  success: boolean;
  data: AdminTag[];
  stats: TagStats;
  meta?: { current_page: number; last_page: number; total: number };
}

/** Shape returned by `GET /api/tags`. */
export interface PublicTag {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  usage_count: number;
}

export function taxonomySlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');
}
