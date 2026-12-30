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
    id: 'prm-001',
    title: 'Luxury Fashion Sale Instagram Post',
    slug: 'luxury-fashion-sale-instagram-post',
    category: 'Fashion & Clothing',
    category_slug: 'fashion',
    style: 'Minimalist',
    aspect_ratio: '1:1',
    is_premium: false,
    is_trending: true,
    copy_count: 4820,
    image_url: '/images/fashion-sale.jpg',
    description:
      'Built for clothing boutiques, seasonal clearance drops, and linen or menswear lookbooks. Clean asymmetric negative space keeps your discount headline ultra-readable on mobile feeds.',
    frame_bg: '#F3ECE4',
    overlay_variant: 'fashion-sale',
    overlay_eyebrow: 'MAISON ATELIER',
    overlay_headline: '50%\nOFF',
    overlay_subline: 'Summer Sale · Limited seasonal edit',
    overlay_cta: 'SHOP NOW',
    prompt_text:
      'Create a minimalist luxury fashion sale Instagram post (1:1 aspect ratio). Right side features a confident woman in a tailored sand-beige linen blazer and tortoiseshell sunglasses against a warm travertine studio backdrop (#F2ECE4) with soft diffused natural lighting. Left side keeps clean open negative space featuring elegant dark charcoal editorial serif typography reading "50% OFF", subheading "Summer Sale", small brand mark at top left, and a minimal pill CTA button reading "SHOP NOW". Crisp commercial lookbook quality, balanced margins, zero clutter.',
    created_at: '2026-12-28T10:00:00Z',
  },
  {
    id: 'prm-002',
    title: 'Modern Beauty Salon Offer Creative',
    slug: 'modern-beauty-salon-offer-creative',
    category: 'Salon & Beauty',
    category_slug: 'salon-beauty',
    style: 'Modern Clean',
    aspect_ratio: '1:1',
    is_premium: false,
    is_trending: true,
    copy_count: 2410,
    image_url: '/images/beauty-salon.jpg',
    description:
      'Soft blush editorial template designed for salons, dermatology clinics, spas, and skincare studios running weekday or festive discount campaigns.',
    frame_bg: '#F8ECEB',
    overlay_variant: 'beauty-salon',
    overlay_eyebrow: 'GLOW UP SALON',
    overlay_headline: '30% OFF',
    overlay_subline: 'All facials, skin rituals & blowout services',
    overlay_cta: 'BOOK NOW',
    prompt_text:
      'Design a serene modern beauty salon promotional square post (1:1). On the right side, studio beauty photography of a radiant woman with eyes gently closed wearing a crisp white waffle spa towel around her hair, lightly touching glowing skin. Seamless soft blush ivory studio backdrop (#F6EAE8) with airy daylight. Clean left column contains delicate brand label "Glow Up Salon", bold dark typography "30% OFF All Services", concise body line about seasonal skin treatments, and a soft dusty-rose CTA button reading "BOOK NOW". Minimalist luxury spa aesthetic.',
    created_at: '2026-12-27T14:30:00Z',
  },
  {
    id: 'prm-003',
    title: 'Restaurant Gourmet Burger Promo',
    slug: 'restaurant-gourmet-burger-promo',
    category: 'Restaurant & Cafe',
    category_slug: 'restaurant',
    style: 'Bold Sale',
    aspect_ratio: '1:1',
    is_premium: false,
    is_trending: true,
    copy_count: 3140,
    image_url: '/images/gourmet-burger.jpg',
    description:
      'High-contrast dark studio food photography paired with warm golden offer text to maximize clicks for burger joints, QSR combos, and weekend BOGO deals.',
    frame_bg: '#FDF3D7',
    overlay_variant: 'burger-promo',
    overlay_eyebrow: 'GOURMET BURGER HOUSE',
    overlay_headline: 'The Big Crunch',
    overlay_subline: 'Buy 1 Get 1 Free · This Weekend',
    overlay_cta: 'ORDER NOW',
    prompt_text:
      'Generate a high-converting restaurant promo square ad (1:1) featuring a mouthwatering gourmet double cheeseburger with melted cheddar, crisp lettuce, tomato, and sesame brioche bun beside golden crispy fries on a rustic dark wooden board. Deep charcoal matte studio background (#1C1917) with warm appetizing side lighting. Upper center displays bold white headline "The Big Crunch" paired with amber-gold accent subtitle "Buy 1 Get 1 Free". Add a compact crimson corner price badge on lower left. Clean commercial food photography, rich contrast, appetizing warmth.',
    created_at: '2026-12-26T18:15:00Z',
  },
  {
    id: 'prm-004',
    title: 'Next-Gen Tech Gadget Social Post',
    slug: 'next-gen-tech-gadget-social-post',
    category: 'Electronics',
    category_slug: 'electronics',
    style: 'Modern Clean',
    aspect_ratio: '1:1',
    is_premium: false,
    is_trending: true,
    copy_count: 1850,
    image_url: '/images/wireless-earbuds.jpg',
    description:
      'Surgical, Apple-inspired studio product showcase tuned for wireless audio, accessories, smartwatches, and mobile retail stores.',
    frame_bg: '#F1F5F9',
    overlay_variant: 'earbuds-tech',
    overlay_eyebrow: 'STUDIO AUDIO',
    overlay_headline: 'Wireless Earbuds',
    overlay_subline: 'Active noise cancellation · 32h battery',
    overlay_cta: 'EXPLORE',
    prompt_text:
      'Produce an ultra-clean minimalist tech product launch social post (1:1). Center lower two-thirds showcases sleek matte pure white wireless earbuds resting inside an open matching charging case on a soft cool off-white studio sweep (#F4F6F9) with crisp rim lighting and delicate ground shadow. Upper third features clean centered sans-serif headline "Wireless Earbuds" in deep charcoal with concise muted subline "Active noise cancellation · 32h battery". High-key industrial product aesthetic, generous negative space.',
    created_at: '2026-12-29T09:00:00Z',
  },
  {
    id: 'prm-005',
    title: 'Autumn Trench Lookbook Carousel',
    slug: 'autumn-trench-lookbook-carousel',
    category: 'Fashion & Clothing',
    category_slug: 'fashion',
    style: 'Minimalist',
    aspect_ratio: '4:5',
    is_premium: true,
    is_trending: true,
    copy_count: 2960,
    image_url: '/images/fashion-lookbook.jpg',
    description:
      'Tall 4:5 Instagram feed cover engineered for multi-slide lookbooks, boutique new-arrival drops, and capsule collection announcements.',
    frame_bg: '#F4F1EC',
    overlay_variant: 'editorial-trench',
    overlay_eyebrow: 'NEW ARRIVAL',
    overlay_headline: 'Tailored\nClassics',
    overlay_subline: 'Autumn Outerwear Edit 2026',
    overlay_cta: 'VIEW EDIT',
    prompt_text:
      'Create a luxury womenswear Instagram carousel cover (4:5 portrait) with a model wearing a structured sand trench coat over minimal black knitwear, standing against a warm off-white plaster studio wall (#F3EFEA) illuminated by natural window light. Crisp editorial sans-serif title at bottom left "Tailored Classics" with subtle eyebrow "NEW ARRIVAL". Clean architectural balance and refined muted tones.',
    created_at: '2026-12-29T16:45:00Z',
  },
  {
    id: 'prm-006',
    title: 'Artisan Bowls Dark Banner Creative',
    slug: 'artisan-bowls-dark-banner-creative',
    category: 'Restaurant & Cafe',
    category_slug: 'restaurant',
    style: 'Luxury Gold & Black',
    aspect_ratio: '16:9',
    is_premium: true,
    is_trending: true,
    copy_count: 2180,
    image_url: '/images/restaurant-banner.jpg',
    description:
      'Wide 16:9 landscape hero banner suited for website sliders, delivery app headers, and Facebook cover promotions.',
    frame_bg: '#18181B',
    overlay_variant: 'restaurant-flatlay',
    overlay_eyebrow: 'FRESH KITCHEN',
    overlay_headline: 'Crafted Daily',
    overlay_subline: 'Grain bowls, grilled skewers & house dips',
    overlay_cta: 'SEE MENU',
    prompt_text:
      'Design a 16:9 dark restaurant hero banner featuring overhead flat-lay culinary photography on matte charcoal slate (#171717): colorful grain bowls, grilled herb skewers, fresh citrus wedges, and creamy dipping sauces arranged tightly on the right two-thirds. Clean dark negative space on the left third with crisp white title "Crafted Daily", subtle muted description, and compact warm amber CTA button "SEE MENU".',
    created_at: '2026-12-25T11:20:00Z',
  },
  {
    id: 'prm-007',
    title: 'Bridal Glow Studio Package Ad',
    slug: 'bridal-glow-studio-package-ad',
    category: 'Salon & Beauty',
    category_slug: 'salon-beauty',
    style: 'Festive',
    aspect_ratio: '4:5',
    is_premium: true,
    is_trending: false,
    copy_count: 1490,
    image_url: '/images/beauty-salon.jpg',
    description:
      'Refined wedding-season creative built for salons, makeup artists, and bridal skin studios promoting multi-session packages.',
    frame_bg: '#FAF0EF',
    overlay_variant: 'beauty-salon',
    overlay_eyebrow: 'BRIDAL EDIT',
    overlay_headline: '20% OFF',
    overlay_subline: 'Complete pre-wedding glow package',
    overlay_cta: 'RESERVE',
    prompt_text:
      'Generate a refined bridal beauty studio ad (4:5 portrait) using warm ivory and pale blush tones. Right side features close-up studio skincare portrait with glowing skin and crisp white spa wrap. Left side showcases minimal serif typography "Bridal Edit", bold offer "20% OFF", concise detail line "Complete pre-wedding glow package", and clean rectangular button "RESERVE".',
    created_at: '2026-12-24T08:00:00Z',
  },
  {
    id: 'prm-008',
    title: 'Minimal Penthouse Open House Post',
    slug: 'minimal-penthouse-open-house-post',
    category: 'Real Estate',
    category_slug: 'real-estate',
    style: 'Minimalist',
    aspect_ratio: '9:16',
    is_premium: false,
    is_trending: false,
    copy_count: 1270,
    image_url: '/images/fashion-lookbook.jpg',
    description:
      'Vertical 9:16 Story & Reel cover optimized for real estate agents hosting weekend open houses and private property walkthroughs.',
    frame_bg: '#F4F4F5',
    overlay_variant: 'editorial-trench',
    overlay_eyebrow: 'OPEN HOUSE',
    overlay_headline: 'Modern\nLiving',
    overlay_subline: 'Private tours · Saturday 10 AM – 4 PM',
    overlay_cta: 'RSVP NOW',
    prompt_text:
      'Design a minimalist luxury real estate Instagram Story (9:16) featuring warm natural plaster tones, crisp architectural sunlight, and balanced editorial margins. Include refined sans-serif header "Modern Living", subtle eyebrow "OPEN HOUSE", muted date detail "Saturday 10 AM – 4 PM", and understated charcoal button "RSVP NOW".',
    created_at: '2026-12-23T15:10:00Z',
  },
  {
    id: 'prm-009',
    title: 'Royal Gold Festive Jewellery Ad',
    slug: 'royal-gold-festive-jewellery-ad',
    category: 'Jewellery',
    category_slug: 'jewellery',
    style: 'Luxury Gold & Black',
    aspect_ratio: '1:1',
    is_premium: true,
    is_trending: true,
    copy_count: 3420,
    image_url: '/images/fashion-sale.jpg',
    description:
      'Opulent dark-and-gold campaign template created for fine jewellery showrooms, festive gold offers, and bridal necklace collections.',
    frame_bg: '#18181B',
    overlay_variant: 'jewellery-luxe',
    overlay_eyebrow: 'ATELIER GOLD',
    overlay_headline: 'Zero Making\nCharges',
    overlay_subline: 'Festive Bridal Collection · Limited Time',
    overlay_cta: 'BOOK VISIT',
    prompt_text:
      'Create an opulent luxury jewellery promotional square post (1:1) using deep matte obsidian black (#121214) and brushed champagne gold accents. Dramatic macro rim lighting highlights intricate handcrafted 22K gold jewellery on dark velvet. Balanced editorial serif typography reads "Zero Making Charges", subline "Festive Bridal Collection", subtle hairline border frame, and understated gold rectangular CTA button "BOOK VISIT". Ultra-crisp commercial luxury photography.',
    created_at: '2026-12-29T19:00:00Z',
  },
];

export const INITIAL_COPY_HISTORY: CopyHistoryEntry[] = [
  {
    id: 'hist-1',
    promptId: 'prm-001',
    promptSlug: 'luxury-fashion-sale-instagram-post',
    promptTitle: 'Luxury Fashion Sale Instagram Post',
    category: 'Fashion & Clothing',
    aspectRatio: '1:1',
    copiedAt: '2026-12-29T14:20:00Z',
    promptText: PROMPTS[0].prompt_text,
    source: 'library',
  },
  {
    id: 'hist-2',
    promptId: 'prm-003',
    promptSlug: 'restaurant-gourmet-burger-promo',
    promptTitle: 'Restaurant Gourmet Burger Promo',
    category: 'Restaurant & Cafe',
    aspectRatio: '1:1',
    copiedAt: '2026-12-28T11:05:00Z',
    promptText: PROMPTS[2].prompt_text,
    source: 'library',
  },
];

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
