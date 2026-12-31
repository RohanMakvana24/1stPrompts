'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import type { Category } from '@/lib/types';
import { ICON_MAP } from './CategoryBar';

const covers: Record<string, string> = {
  fashion: '/images/fashion-sale.jpg',
  'salon-beauty': '/images/beauty-salon.jpg',
  restaurant: '/images/gourmet-burger.jpg',
  electronics: '/images/wireless-earbuds.jpg',
  jewellery: '/images/fashion-lookbook.jpg',
  'real-estate': '/images/restaurant-banner.jpg',
};

export default function BusinessCategoriesGrid({
  categories,
}: {
  categories: Category[];
}) {
  const featured = categories.filter((c) => c.is_featured);
  if (!featured.length) return null;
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
        {featured.map((card, index) => {
          const { slug } = card;
          const Icon = ICON_MAP[card.icon];
          const image = card.image_url || covers[slug];
          return (
            <motion.div
              key={card.name}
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
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Icon className="m-auto h-full text-zinc-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-700`}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    <h3 className="truncate text-[14.5px] font-bold tracking-[-0.01em] text-[#09090B] transition-colors group-hover:text-[#0038FF]">
                      {card.name}
                    </h3>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[#71717A]">
                    {card.description}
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
