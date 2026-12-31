'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, DESIGN_STYLES } from '@/lib/data';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { mapPromptRow } from '@/lib/supabase-data';
import type { Prompt } from '@/lib/types';
import { useApp } from '@/components/AppProvider';
import PromptCard from '@/components/PromptCard';
import PromptCardSkeleton from '@/components/PromptCardSkeleton';

type SortOption = 'trending' | 'latest' | 'most-copied';
type AccessFilter = 'all' | 'free' | 'premium';

function ExploreContent({
  initialCategory,
  initialQuery,
}: {
  initialCategory: string;
  initialQuery: string;
}) {
  const {
    isLoadingData,
    prompts,
    categories,
    catalogTags,
    categoriesError,
    retryCategories,
    favorites,
    copiedId,
    searchQuery,
    setSearchQuery,
    copyPrompt,
    toggleFavorite,
  } = useApp();

  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    initialCategory && initialCategory !== 'all' ? [initialCategory] : []
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [selectedRatios, setSelectedRatios] = useState<string[]>([]);
  const [accessType, setAccessType] = useState<AccessFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('trending');
  const [localSearch, setLocalSearch] = useState(initialQuery || searchQuery);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [supabaseResults, setSupabaseResults] = useState<Prompt[] | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);

  const filterCategories = useMemo(
    () =>
      categories.filter(
        (c) => !['all', 'trending', 'latest', 'premium'].includes(c.slug)
      ),
    [categories]
  );

  const effectiveQuery = (localSearch || searchQuery).trim();

  // Live Supabase `ilike` + filter queries when configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    const timer = setTimeout(async () => {
      if (!supabase) return;
      setQueryLoading(true);
      try {
        const selectClause =
          selectedCategories.length > 0
            ? '*, categories!inner(id, name, slug)'
            : '*, categories(id, name, slug)';

        let query = supabase.from('prompts').select(selectClause);

        if (selectedCategories.length > 0) {
          query = query.in('categories.slug', selectedCategories);
        }
        if (selectedStyles.length > 0) {
          query = query.in('style', selectedStyles);
        }
        if (selectedRatios.length > 0) {
          query = query.in('aspect_ratio', selectedRatios);
        }
        if (accessType === 'free') {
          query = query.eq('is_premium', false);
        } else if (accessType === 'premium') {
          query = query.eq('is_premium', true);
        }
        if (effectiveQuery) {
          const safe = effectiveQuery.replace(/[,()*]/g, ' ').trim();
          if (safe) {
            query = query.or(
              `title.ilike.%${safe}%,description.ilike.%${safe}%,prompt_text.ilike.%${safe}%`
            );
          }
        }

        if (sortBy === 'latest') {
          query = query.order('created_at', { ascending: false });
        } else if (sortBy === 'most-copied') {
          query = query.order('copy_count', { ascending: false });
        } else {
          query = query
            .order('is_trending', { ascending: false })
            .order('copy_count', { ascending: false });
        }

        const { data, error } = await query;
        if (!active) return;
        if (!error && Array.isArray(data)) {
          setSupabaseResults(
            data.map((row) =>
              mapPromptRow(row as unknown as Record<string, unknown>)
            )
          );
        } else {
          setSupabaseResults([]);
        }
      } catch {
        if (active) setSupabaseResults(null);
      } finally {
        if (active) setQueryLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    selectedCategories,
    selectedStyles,
    selectedRatios,
    accessType,
    effectiveQuery,
    sortBy,
  ]);

  const toggleItem = (
    list: string[],
    value: string,
    setter: (next: string[]) => void
  ) => {
    setter(
      list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
    );
  };

  const clearAllFilters = () => {
    setSelectedCategories([]);
    setSelectedTags([]);
    setSelectedStyles([]);
    setSelectedRatios([]);
    setAccessType('all');
    setLocalSearch('');
    setSearchQuery('');
  };

  const activeFilterCount =
    selectedCategories.length +
    selectedTags.length +
    selectedStyles.length +
    selectedRatios.length +
    (accessType !== 'all' ? 1 : 0);

  const clientFiltered = useMemo(() => {
    const q = effectiveQuery.toLowerCase();
    let list = prompts;

    if (selectedCategories.length > 0) {
      list = list.filter((p) => selectedCategories.includes(p.category_slug));
    }
    if (selectedStyles.length > 0) {
      list = list.filter((p) => selectedStyles.includes(p.style));
    }
    if (selectedRatios.length > 0) {
      list = list.filter((p) => selectedRatios.includes(p.aspect_ratio));
    }
    if (accessType === 'free') {
      list = list.filter((p) => !p.is_premium);
    } else if (accessType === 'premium') {
      list = list.filter((p) => p.is_premium);
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.style.toLowerCase().includes(q) ||
          (p.description ?? '').toLowerCase().includes(q) ||
          p.prompt_text.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'latest') {
      return [...list].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    if (sortBy === 'most-copied') {
      return [...list].sort((a, b) => b.copy_count - a.copy_count);
    }
    return [...list].sort(
      (a, b) =>
        Number(b.is_trending) - Number(a.is_trending) ||
        b.copy_count - a.copy_count
    );
  }, [
    prompts,
    selectedCategories,
    selectedStyles,
    selectedRatios,
    accessType,
    effectiveQuery,
    sortBy,
  ]);

  const filteredSource =
    isSupabaseConfigured && supabaseResults !== null
      ? supabaseResults
      : clientFiltered;

  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const displayedPrompts = filteredSource.flatMap((p) => {
    const category = bySlug.get(p.category_slug);
    if (!category) return [];
    if (
      selectedTags.length &&
      !selectedTags.some((t) => category.prompt_tags?.[p.slug]?.includes(t))
    )
      return [];
    return [{ ...p, category: category.name }];
  });
  const loading = isLoadingData || queryLoading;

  const filterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-bold tracking-tight text-[#09090B]">
          Filters
        </h2>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[12px] font-medium text-[#0038FF] hover:underline"
          >
            Clear all ({activeFilterCount})
          </button>
        )}
      </div>

      {/* Category */}
      <div className="border-t border-[#E4E4E7] pt-4">
        <p className="mb-2.5 text-[12px] font-semibold text-[#09090B]">
          Category
        </p>
        <div className="space-y-2">
          {filterCategories.map((cat) => {
            const checked = selectedCategories.includes(cat.slug);
            return (
              <label
                key={cat.id}
                className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#52525B] hover:text-[#09090B]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    toggleItem(
                      selectedCategories,
                      cat.slug,
                      setSelectedCategories
                    )
                  }
                  className="h-4 w-4 rounded border-[#D4D4D8] accent-[#0038FF]"
                />
                <span>{cat.name}</span>
              </label>
            );
          })}
        </div>
      </div>

      {categoriesError && (
        <button onClick={() => void retryCategories()}>
          Retry loading categories
        </button>
      )}
      {catalogTags.some((t) => t.usage_count > 0) && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-xs font-semibold">Tags</legend>
          {catalogTags
            .filter((t) => t.usage_count > 0)
            .map((t) => (
              <button
                type="button"
                key={t.id}
                aria-pressed={selectedTags.includes(t.slug)}
                className="border rounded-full px-3 py-1.5 text-xs border-zinc-200 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
                onClick={() =>
                  toggleItem(selectedTags, t.slug, setSelectedTags)
                }
              >
                {t.name}
              </button>
            ))}
        </fieldset>
      )}
      {/* Design Style */}
      <div className="border-t border-[#E4E4E7] pt-4">
        <p className="mb-2.5 text-[12px] font-semibold text-[#09090B]">
          Design Style
        </p>
        <div className="space-y-2">
          {DESIGN_STYLES.map((style) => {
            const checked = selectedStyles.includes(style);
            return (
              <label
                key={style}
                className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#52525B] hover:text-[#09090B]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    toggleItem(selectedStyles, style, setSelectedStyles)
                  }
                  className="h-4 w-4 rounded border-[#D4D4D8] accent-[#0038FF]"
                />
                <span>{style}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Aspect Ratio */}
      <div className="border-t border-[#E4E4E7] pt-4">
        <p className="mb-2.5 text-[12px] font-semibold text-[#09090B]">
          Aspect Ratio
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {ASPECT_RATIOS.map((ratio) => {
            const active = selectedRatios.includes(ratio);
            return (
              <button
                key={ratio}
                type="button"
                onClick={() =>
                  toggleItem(selectedRatios, ratio, setSelectedRatios)
                }
                className={`h-8 rounded-lg border font-mono text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-[#0038FF] bg-[#EEF2FF] text-[#0038FF]'
                    : 'border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F4F4F5]'
                }`}
              >
                {ratio}
              </button>
            );
          })}
        </div>
      </div>

      {/* Access Type */}
      <div className="border-t border-[#E4E4E7] pt-4">
        <p className="mb-2.5 text-[12px] font-semibold text-[#09090B]">
          Access Type
        </p>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#F4F4F5] p-1">
          {(['all', 'free', 'premium'] as AccessFilter[]).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setAccessType(type)}
              className={`h-7 rounded-md text-[12px] font-medium capitalize transition-colors ${
                accessType === type
                  ? 'bg-white text-[#09090B] shadow-sm'
                  : 'text-[#71717A] hover:text-[#09090B]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#09090B]">
            Explore Prompts
          </h1>
          <p className="mt-1 text-[14px] text-[#71717A]">
            Filter verified social media ad templates by niche, style, ratio,
            and access tier.
          </p>
        </div>

        <span className="font-mono text-[12.5px] tabular-nums text-[#71717A]">
          {displayedPrompts.length}{' '}
          {displayedPrompts.length === 1 ? 'template' : 'templates'}
        </span>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row">
        <aside className="hidden w-[240px] shrink-0 lg:block">
          <div className="sticky top-24 rounded-xl border border-[#E4E4E7] bg-white p-5">
            {filterPanel}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  setSearchQuery(e.target.value);
                }}
                id="explore-search"
                placeholder="Search fashion, salon, festive, gold..."
                className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-white pl-9 pr-9 text-[13.5px] text-[#09090B] placeholder:text-[#71717A] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
              />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch('');
                    setSearchQuery('');
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#71717A] hover:bg-[#F4F4F5]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3.5 text-[13px] font-medium text-[#09090B] hover:bg-[#F4F4F5] lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#71717A]" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-semibold text-[#0038FF]">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div className="relative shrink-0">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort prompts"
                className="h-10 appearance-none rounded-lg border border-[#E4E4E7] bg-white pl-3.5 pr-9 text-[13px] font-medium text-[#09090B] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
              >
                <option value="trending">Sort: Trending</option>
                <option value="latest">Sort: Latest</option>
                <option value="most-copied">Sort: Most Copied</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <PromptCardSkeleton key={i} />
              ))}
            </div>
          ) : displayedPrompts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4E7] bg-[#FAFAFA] py-20 text-center">
              <SearchX className="h-8 w-8 text-[#A1A1AA]" />
              <h3 className="mt-3 text-[15px] font-semibold text-[#09090B]">
                No prompts match these filters
              </h3>
              <p className="mt-1 text-[13px] text-[#71717A]">
                Try clearing a style, aspect ratio, or search filter.
              </p>
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 h-9 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
              >
                Reset all filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {displayedPrompts.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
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
        </div>
      </div>

      {/* Collapsible Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFilterOpen(false)}
              className="absolute inset-0 bg-[#09090B]/30 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-[300px] max-w-[85vw] flex-col bg-white p-5 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E7] pb-3">
                <span className="text-[15px] font-bold text-[#09090B]">
                  Filter Prompts
                </span>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  aria-label="Close filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{filterPanel}</div>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="mt-4 h-10 w-full rounded-lg bg-[#0038FF] text-[13px] font-semibold text-white hover:bg-[#002AD1]"
              >
                Show {displayedPrompts.length} Results
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
}

function ExploreParamsWrapper() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';
  return (
    <ExploreContent
      key={`${initialCategory}|${initialQuery}`}
      initialCategory={initialCategory}
      initialQuery={initialQuery}
    />
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-12 text-[14px] text-[#71717A] sm:px-6">
          Loading prompts...
        </div>
      }
    >
      <ExploreParamsWrapper />
    </Suspense>
  );
}
