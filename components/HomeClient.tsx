'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
    prompts,
    categories,
    favorites,
    copiedId,
    copyPrompt,
    toggleFavorite,
  } = useApp();

  const [carouselIndex, setCarouselIndex] = useState(0);

  // Keep curated sample prompts visible whenever the Supabase catalog is empty
  // so the homepage never looks blank during preview or initial setup.
  const displayPrompts = useMemo(
    () => (prompts.length > 0 ? prompts : PROMPTS),
    [prompts]
  );

  const maxStart = Math.max(0, displayPrompts.length - 4);
  const clampedStart = Math.min(carouselIndex, maxStart);
  const topPrompts = displayPrompts.slice(clampedStart, clampedStart + 4);

  const canGoPrev = clampedStart > 0;
  const canGoNext = clampedStart + 4 < displayPrompts.length;

  return (
    <div className="bg-[#FFFFFF]">
      <main>
        {/* 2. Hero Section — AI Chat-Style Prompt Search */}
        <HeroSection />

        {/* 3. "Top today" 4-Column Grid with watermark numbers 1–4 */}
        <section
          id="top-today"
          className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-4 pt-12 pb-6 sm:px-6"
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-[20px] font-bold tracking-[-0.025em] text-[#09090B]">
              Top today
            </h2>

            <div className="flex items-center gap-2">
              <Link
                href="/explore"
                className="text-[13px] font-medium text-[#71717A] transition-colors hover:text-[#09090B]"
              >
                View all
              </Link>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canGoPrev}
                  onClick={() =>
                    setCarouselIndex((prev) => Math.max(0, prev - 1))
                  }
                  aria-label="Previous prompts"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={() =>
                    setCarouselIndex((prev) =>
                      Math.min(maxStart, prev + 1)
                    )
                  }
                  aria-label="Next prompts"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {isLoadingData ? (
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <PromptCardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {topPrompts.map((prompt, index) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  rank={clampedStart + index + 1}
                  isCopied={copiedId === prompt.id}
                  isFavorite={favorites.includes(prompt.id)}
                  onCopy={(p) => {
                    void copyPrompt(p);
                  }}
                  onToggleFavorite={(id) => {
                    void toggleFavorite(id);
                  }}
                />
              ))}
            </div>
          )}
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
