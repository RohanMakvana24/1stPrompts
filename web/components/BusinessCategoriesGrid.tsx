'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  Gem,
  Scissors,
  Shirt,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import type { Category } from '@/lib/types';

interface BusinessCardDef {
  title: string;
  subtitle: string;
  preferredSlugs: string[];
  fallbackSlug: string;
  image: string;
  alt: string;
  icon: React.ElementType;
  tint: string;
}

const BUSINESS_CARDS: BusinessCardDef[] = [
  {
    title: 'Fashion & Clothing',
    subtitle: 'Seasonal sales, ethnic wear, saree lookbooks & new drops',
    preferredSlugs: ['fashion-clothing', 'fashion'],
    fallbackSlug: 'fashion-clothing',
    image: '/images/fashion-sale.jpg',
    alt: 'Fashion and clothing promo preview',
    icon: Shirt,
    tint: 'bg-amber-50 text-amber-700',
  },
  {
    title: 'Salon & Beauty',
    subtitle: 'Bridal packages, spa rituals, haircuts & glow offers',
    preferredSlugs: ['salon-beauty', 'salon'],
    fallbackSlug: 'salon-beauty',
    image: '/images/beauty-salon.jpg',
    alt: 'Salon and beauty creative preview',
    icon: Scissors,
    tint: 'bg-rose-50 text-rose-700',
  },
  {
    title: 'Restaurant & Cafe',
    subtitle: 'Burger combos, thali specials, cafe launches & BOGO deals',
    preferredSlugs: ['restaurant-cafe', 'restaurant'],
    fallbackSlug: 'restaurant-cafe',
    image: '/images/gourmet-burger.jpg',
    alt: 'Restaurant and cafe food promo preview',
    icon: UtensilsCrossed,
    tint: 'bg-orange-50 text-orange-700',
  },
  {
    title: 'Electronics & Gadgets',
    subtitle: 'Mobile offers, earbuds launches, laptops & festival tech ads',
    preferredSlugs: ['electronics', 'electronics-gadgets'],
    fallbackSlug: 'electronics',
    image: '/images/wireless-earbuds.jpg',
    alt: 'Electronics and gadgets product showcase preview',
    icon: Smartphone,
    tint: 'bg-sky-50 text-sky-700',
  },
  {
    title: 'Jewellery & Luxury',
    subtitle: 'Gold collections, bridal sets, zero making charges & festive ads',
    preferredSlugs: ['jewellery', 'jewelry'],
    fallbackSlug: 'jewellery',
    image: '/images/fashion-lookbook.jpg',
    alt: 'Luxury jewellery and editorial lookbook preview',
    icon: Gem,
    tint: 'bg-[#EEF2FF] text-[#0038FF]',
  },
  {
    title: 'Real Estate & Services',
    subtitle: 'Property listings, open houses, interiors & local service cards',
    preferredSlugs: ['real-estate', 'realestate'],
    fallbackSlug: 'real-estate',
    image: '/images/restaurant-banner.jpg',
    alt: 'Real estate and local business service banner preview',
    icon: Building2,
    tint: 'bg-emerald-50 text-emerald-700',
  },
];

function resolveSlug(card: BusinessCardDef, categories: Category[]): string {
  for (const preferred of card.preferredSlugs) {
    const exact = categories.find((c) => c.slug === preferred);
    if (exact) return exact.slug;
  }
  const byPartial = categories.find((c) =>
    c.name.toLowerCase().includes(card.title.split(' ')[0].toLowerCase())
  );
  return byPartial?.slug ?? card.fallbackSlug;
}

export default function BusinessCategoriesGrid({
  categories,
}: {
  categories: Category[];
}) {
  return (
    <section
      id="categories"
      className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-4 py-14 sm:px-6 sm:py-16"
    >
      <div className="mb-8 text-center">
        <h2 className="text-balance text-[26px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[30px]">
          Browse Prompts by Business Type
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-[14px] text-[#71717A]">
          Hand-picked prompt packs tailored for local shops, salons, cafes, and
          growing Indian brands.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BUSINESS_CARDS.map((card, index) => {
          const Icon = card.icon;
          const slug = resolveSlug(card, categories);
          return (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, delay: index * 0.04 }}
            >
              <Link
                href={`/explore?category=${encodeURIComponent(slug)}`}
                className="group flex h-full items-center gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-3.5 transition-all hover:border-[#0038FF]/40 hover:shadow-[0_10px_28px_-14px_rgba(0,56,255,0.2)]"
              >
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={card.image}
                    alt={card.alt}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${card.tint}`}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    <h3 className="truncate text-[14.5px] font-bold tracking-[-0.01em] text-[#09090B] transition-colors group-hover:text-[#0038FF]">
                      {card.title}
                    </h3>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[#71717A]">
                    {card.subtitle}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#0038FF]">
                    <span>Browse prompts</span>
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
