export type PromptAspectRatio = '1:1' | '4:5' | '16:9' | '9:16';

export type PromptOverlayVariant =
  | 'fashion-sale'
  | 'beauty-salon'
  | 'burger-promo'
  | 'earbuds-tech'
  | 'editorial-trench'
  | 'restaurant-flatlay'
  | 'jewellery-luxe'
  | 'custom-photo';

export type PlanTier = 'free' | 'pro';
export type UserRole = 'user' | 'admin';

/**
 * Supabase-compatible `public.categories` row schema.
 *
 * The icon union mirrors the server-side allowlist in
 * `api/config/catalog.php`; keep both (and the icon maps in
 * `components/CategoryBar.tsx`) in sync.
 */
export interface Category {
  id: string;
  name: string;
  slug: string;
  icon:
    | 'home'
    | 'shirt'
    | 'scissors'
    | 'utensils'
    | 'utensils-crossed'
    | 'smartphone'
    | 'gem'
    | 'building'
    | 'building-2'
    | 'flame'
    | 'clock'
    | 'star'
    | 'grid'
    | 'store'
    | 'briefcase'
    | 'party-popper'
    | 'plane'
    | 'megaphone'
    | 'sparkles'
    | 'graduation-cap'
    | 'stethoscope'
    | 'dumbbell'
    | 'croissant'
    | 'luggage'
    | 'share-2'
    | 'leaf'
    | 'heart'
    | 'music'
    | 'camera'
    | 'gift'
    | 'book'
    | 'car'
    | 'bike'
    | 'palette'
    | 'film'
    | 'coffee'
    | 'globe'
    | 'zap'
    | 'shield'
    | 'rocket'
    | 'tag'
    | 'folder'
    | 'layers'
    | 'map-pin'
    | 'wallet'
    | 'bed'
    | 'pill'
    | 'baby'
    | 'paw-print'
    | 'mountain'
    | 'waves'
    | 'anchor'
    | 'ticket'
    | 'wrench'
    | 'hammer'
    | 'key'
    | 'calculator'
    | 'ruler'
    | 'gamepad-2'
    | 'flower-2'
    | 'watch'
    | 'laptop';
  description: string;
  prompt_count: number;
  prompt_tags?: Record<string, string[]>;
  sort_order: number;
  is_active?: boolean;
  is_featured?: boolean;
  image_url?: string | null;
}

/**
 * Supabase-compatible `public.prompts` row schema (joined with categories).
 */
export interface Prompt {
  tag_slugs?: string[];
  version?: number;
  customizable?: boolean;
  localized_templates?: Record<string, string>;
  negative_prompt?: string | null;
  fields?: import("./admin-prompts").CustomizationField[];
  id: string;
  title: string;
  slug: string;
  category: string;
  category_id?: string | null;
  category_slug: string;
  style: string;
  aspect_ratio: PromptAspectRatio;
  is_premium: boolean;
  is_trending: boolean;
  copy_count: number;
  ai_model?: string;
  creator_name?: string;
  creator_avatar_url?: string;
  image_url: string;
  description?: string;
  prompt_text: string;
  frame_bg: string;
  overlay_variant: PromptOverlayVariant;
  overlay_eyebrow: string;
  overlay_headline: string;
  overlay_subline: string;
  overlay_cta: string;
  created_at: string;
}

export interface CopyHistoryEntry {
  id: string;
  promptId: string;
  promptSlug: string;
  promptTitle: string;
  category: string;
  aspectRatio: PromptAspectRatio;
  copiedAt: string;
  promptText: string;
  source: 'library';
}

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  businessName: string;
  avatar_url?: string | null;
  initials: string;
  role: UserRole;
  plan: PlanTier;
  isSignedIn: boolean;
}

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  business: string;
  role?: UserRole;
  plan: PlanTier;
  copiesCount: number;
  joinedAt: string;
}

export interface CopyPromptRpcResponse {
  success: boolean;
  error?: string;
  code?: string;
  message?: string;
  prompt_text?: string;
  remaining_copies?: number | null;
  copy_count?: number;
}
