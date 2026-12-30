'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Flame } from 'lucide-react';
import { PROMPTS } from '@/lib/data';
import { useApp } from './AppProvider';
import HeroSection from './HeroSection';
import PromptCard from './PromptCard';
import PromptCardSkeleton from './PromptCardSkeleton';
import HowItWorksSection from './HowItWorksSection';
import ProductPhotoGuideSection from './ProductPhotoGuideSection';
import BusinessCategoriesGrid from './BusinessCategoriesGrid';
import BestResultsTips from './BestResultsTips';
import PricingSection from './PricingSection';
import SocialProofAndCta from './SocialProofAndCta';

export default function HomeClient() {
  const {
    isLoadingData,
    setSearchQuery,
    prompts,
    categories,
    favorites,
    copiedId,
    copyPrompt,
    toggleFavorite,
  } = useApp();

  // Keep curated sample prompts visible whenever the Supabase catalog is empty
  // so the homepage never looks blank during preview or initial setup.
  const displayPrompts = useMemo(
    () => (prompts.length > 0 ? prompts : PROMPTS),
    [prompts]
  );

  const [filter, setFilter] = useState('all');
  const filters = useMemo(() => {
    const options = new Map([['all', 'All']]);
    if (displayPrompts.some((prompt) => prompt.is_trending)) {
      options.set('trending', 'Trending');
    }
    for (const prompt of displayPrompts) {
      if (prompt.category_slug) options.set(prompt.category_slug, prompt.category);
    }
    return options;
  }, [displayPrompts]);

  const activeFilter = filters.has(filter) ? filter : 'all';
  const filteredPrompts = displayPrompts.filter((prompt) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'trending') return prompt.is_trending;
    return prompt.category_slug === activeFilter;
  });

  return (
    <div className="bg-[#FFFFFF]">
      <main>
        <HeroSection />

        <section
          id="top-today"
          aria-label="Browse prompts"
          className="mx-auto w-full max-w-[2000px] scroll-mt-24 px-3 pt-6 pb-6 sm:px-6 sm:pt-10 lg:px-10 xl:px-12"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter by category"
              className="flex min-w-0 max-w-full gap-2 overflow-x-auto py-1 [scrollbar-width:none]"
            >
              {Array.from(filters, ([slug, label]) => (
                <button
                  key={slug}
                  type="button"
                  aria-pressed={slug === activeFilter}
                  onClick={() => setFilter(slug)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-zinc-100 px-4 text-[13px] font-semibold text-zinc-600 transition hover:bg-zinc-200 focus-visible:outline-offset-[-3px] aria-pressed:bg-zinc-950 aria-pressed:text-white"
                >
                  {slug === 'trending' && <Flame className="size-4 text-orange-500" />}
                  {label}
                </button>
              ))}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-3">
              <Link
                href={activeFilter === 'all' || activeFilter === 'trending'
                  ? '/explore'
                  : { pathname: '/explore', query: { category: activeFilter } }}
                onClick={() => setSearchQuery('')}
                className="text-[13px] font-semibold text-zinc-600 hover:text-black"
              >
                View all
              </Link>
            </div>
          </div>

          <div
            aria-busy={isLoadingData}
            className="columns-2 gap-3 sm:columns-3 sm:gap-5 lg:columns-4 xl:columns-5 2xl:columns-6"
          >
            {isLoadingData
              ? Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="mb-6 break-inside-avoid">
                    <PromptCardSkeleton />
                  </div>
                ))
              : filteredPrompts.map((prompt) => (
                  <PromptCard
                    key={prompt.id}
                    prompt={prompt}
                    masonry
                    isCopied={copiedId === prompt.id}
                    isFavorite={favorites.includes(prompt.id)}
                    onCopy={copyPrompt}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
          </div>
        </section>

        {/* 4. How 1stPrompt Works (3 Simple Steps) */}
        <HowItWorksSection />

        {/* 5. How to use these prompts with your product photos */}
        <ProductPhotoGuideSection />

        {/* 6. Browse Prompts by Business Type (6-Card Grid) */}
        <BusinessCategoriesGrid categories={categories} />

        {/* 7. Best Results Tips Strip */}
        <BestResultsTips />

        {/* 8. Pricing Section — Simple & Transparent */}
        <PricingSection />

        {/* 9. Testimonials, FAQ & Final CTA Banner */}
        <SocialProofAndCta />
      </main>
    </div>
  );
}
