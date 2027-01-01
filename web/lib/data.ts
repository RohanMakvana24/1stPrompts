import type {
  AdminUserRecord,
  Category,
  CopyHistoryEntry,
  Prompt,
  PromptAspectRatio,
} from './types';

export const FREE_COPIES_LIMIT = 2;

export const FILTER_CATEGORIES = [
  'Fashion & Clothing',
  'Salon & Beauty',
  'Restaurant & Cafe',
  'Electronics',
  'Jewellery',
  'Real Estate',
] as const;

export const DESIGN_STYLES = [
  'Minimalist',
  'Luxury Gold & Black',
  'Bold Sale',
  'Modern Clean',
  'Festive',
] as const;

export const COLOR_PREFERENCES = [
  'Warm Ivory & Gold',
  'Pure White & Charcoal',
  'Electric Blue Accent',
  'Soft Blush & Rose',
  'Deep Obsidian & Amber',
  'Emerald & Champagne',
] as const;

export const ASPECT_RATIOS: PromptAspectRatio[] = [
  '1:1',
  '4:5',
  '9:16',
  '16:9',
];

export const CATEGORIES: Category[] = [
  {
    id: 'cat-home',
    name: 'Home',
    slug: 'all',
    icon: 'home',
    description:
      'Curated top-performing AI prompt templates across every small business niche.',
    prompt_count: 512,
    sort_order: 1,
  },
  {
    id: 'cat-fashion',
    name: 'Fashion & Clothing',
    slug: 'fashion',
    icon: 'shirt',
    description:
      'Minimalist lookbooks, seasonal sale creatives, and boutique Instagram ads.',
    prompt_count: 142,
    sort_order: 2,
  },
  {
    id: 'cat-salon',
    name: 'Salon & Beauty',
    slug: 'salon-beauty',
    icon: 'scissors',
    description:
      'Soft editorial spa promotions, skincare launches, and hair studio offers.',
    prompt_count: 88,
    sort_order: 3,
  },
  {
    id: 'cat-restaurant',
    name: 'Restaurant & Cafe',
    slug: 'restaurant',
    icon: 'utensils',
    description:
      'Appetizing menu spotlights, combo deals, and dark moody food banners.',
    prompt_count: 114,
    sort_order: 4,
  },
  {
    id: 'cat-electronics',
    name: 'Electronics',
    slug: 'electronics',
    icon: 'smartphone',
    description:
      'Studio product shots for audio gear, gadgets, and minimalist tech drops.',
    prompt_count: 64,
    sort_order: 5,
  },
  {
    id: 'cat-jewellery',
    name: 'Jewellery',
    slug: 'jewellery',
    icon: 'gem',
    description:
      'High-contrast gold, bridal, and fine jewellery campaign prompts.',
    prompt_count: 54,
    sort_order: 6,
  },
  {
    id: 'cat-realestate',
    name: 'Real Estate',
    slug: 'real-estate',
    icon: 'building',
    description:
      'Architectural listing cards, open-house invites, and luxury property posts.',
    prompt_count: 46,
    sort_order: 7,
  },
  {
    id: 'cat-trending',
    name: 'Trending',
    slug: 'trending',
    icon: 'flame',
    description:
      'Most copied prompts over the last 24 hours by active business owners.',
    prompt_count: 32,
    sort_order: 8,
  },
  {
    id: 'cat-latest',
    name: 'Latest',
    slug: 'latest',
    icon: 'clock',
    description:
      'Freshly verified templates tuned for 2026 image generation models.',
    prompt_count: 28,
    sort_order: 9,
  },
  {
    id: 'cat-premium',
    name: 'Premium',
    slug: 'premium',
    icon: 'star',
    description:
      'Pro-grade campaign kits with multi-ratio layout variations.',
    prompt_count: 196,
    sort_order: 10,
  },
];

export const CATEGORY_NAME_TO_SLUG: Record<string, string> = {
  'Fashion & Clothing': 'fashion',
  Fashion: 'fashion',
  'Salon & Beauty': 'salon-beauty',
  'Restaurant & Cafe': 'restaurant',
  Restaurant: 'restaurant',
  Electronics: 'electronics',
  Jewellery: 'jewellery',
  'Real Estate': 'real-estate',
};

export const PROMPTS: Prompt[] = [
  {
    "id": "uttarayan-glow-salon-greeting",
    "title": "Uttarayan Glow ? Salon Greeting",
    "slug": "uttarayan-glow-salon-greeting",
    "category": "Salon & Beauty",
    "category_slug": "salon-beauty",
    "style": "Festive",
    "aspect_ratio": "1:1",
    "is_premium": false,
    "is_trending": false,
    "copy_count": 0,
    "image_url": "/images/uttarayan-salon.png",
    "description": "A golden-hour Gujarati kite festival greeting with space for your official salon logo or salon name.",
    "frame_bg": "#FFE5BC",
    "overlay_variant": "custom-photo",
    "overlay_eyebrow": "",
    "overlay_headline": "",
    "overlay_subline": "",
    "overlay_cta": "",
    "prompt_text": "Create a square Gujarati Uttarayan salon greeting. On an Ahmedabad rooftop at sunset, a woman with a jasmine braid flies a vermilion paper kite. Let the string frame the headline “ઉત્તરાયણની શુભકામનાઓ” in deep red Gujarati calligraphy over a pale honey sky. Keep an airy upper-right brand area. If an official logo is supplied in {{salon_logo}}, place it there unchanged, with clear space. Otherwise typeset {{salon_name}} there. If both are empty leave the corner clear. No other brands, slogans or contact details.",
    "created_at": "2027-01-01T00:00:00Z"
  }
];

export const INITIAL_COPY_HISTORY: CopyHistoryEntry[] = [];

export const MOCK_ADMIN_USERS: AdminUserRecord[] = [
  {
    id: 'usr-01',
    name: 'Aarav Kulkarni',
    email: 'aarav@royalthreads.in',
    business: 'Royal Threads Boutique',
    plan: 'pro',
    copiesCount: 148,
    joinedAt: '2026-10-12',
  },
  {
    id: 'usr-02',
    name: 'Priya Nair',
    email: 'priya@glowupsalon.co',
    business: 'Glow Up Salon & Spa',
    plan: 'pro',
    copiesCount: 94,
    joinedAt: '2026-11-03',
  },
  {
    id: 'usr-03',
    name: 'Rohan Mehta',
    email: 'rohan@crunchburger.in',
    business: 'Crunch Burger House',
    plan: 'free',
    copiesCount: 14,
    joinedAt: '2026-12-08',
  },
  {
    id: 'usr-04',
    name: 'Sneha Kapoor',
    email: 'sneha@ateliergold.in',
    business: 'Atelier Gold Jewellers',
    plan: 'pro',
    copiesCount: 216,
    joinedAt: '2026-09-21',
  },
  {
    id: 'usr-05',
    name: 'Kabir Verma',
    email: 'kabir@soundcraft.shop',
    business: 'SoundCraft Audio',
    plan: 'free',
    copiesCount: 8,
    joinedAt: '2026-12-20',
  },
];

export function formatCopyCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k copies`;
  }
  return `${count} copies`;
}

export function getTodayIST(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}
