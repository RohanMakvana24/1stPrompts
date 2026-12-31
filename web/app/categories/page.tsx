'use client';

import { useApp } from '@/components/AppProvider';
import GlassFolder, {
  type ArtPreset,
} from '@/components/ui/glass-folder-cards';
import { AlertCircle, RotateCcw } from 'lucide-react';

const artwork: ArtPreset[] = [
  'aurora',
  'dusk',
  'ember',
  'glacier',
  'verdant',
  'aurora',
];

export default function CategoriesPage() {
  const {
    categories,
    prompts,
    isLoadingData,
    categoriesError,
    retryCategories,
    setSearchQuery,
  } = useApp();
  const groups = categories.filter(
    ({ slug }) => !['all', 'trending', 'latest', 'premium'].includes(slug)
  );

  return (
    <main className="relative min-h-[80vh] overflow-hidden px-6 pt-10 pb-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-10"
        style={{
          backgroundImage:
            'radial-gradient(currentColor 1px, transparent 1.4px)',
          backgroundSize: '22px 22px',
        }}
      />
      <h1 className="relative text-center text-4xl font-extrabold tracking-tight sm:text-5xl">
        Categories
      </h1>

      {categoriesError && (
        <div
          role="alert"
          className="relative mx-auto mt-6 flex max-w-[560px] flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-center"
        >
          <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
          <p className="text-sm font-medium text-red-800">{categoriesError}</p>
          <button
            type="button"
            onClick={() => void retryCategories()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      <div
        aria-busy={isLoadingData}
        className="relative mx-auto mt-4 grid max-w-[1140px] justify-items-center gap-x-12 gap-y-6 sm:grid-cols-2 lg:grid-cols-3"
      >
        {groups.map((category, index) => {
          const items = prompts.filter(
            (prompt) => prompt.category_slug === category.slug
          );
          const count = items.length || category.prompt_count;
          return (
            <GlassFolder
              key={category.slug}
              label={category.name}
              meta={
                isLoadingData
                  ? 'Loading…'
                  : `${count} ${count === 1 ? 'prompt' : 'prompts'}`
              }
              href={`/explore?category=${encodeURIComponent(category.slug)}`}
              onNavigate={() => setSearchQuery('')}
              art={artwork[index % artwork.length]}
              images={[
                ...(category.image_url ? [category.image_url] : []),
                ...items.map((p) => p.image_url),
              ].slice(0, 3)}
            />
          );
        })}
        {!isLoadingData && !groups.length && !categoriesError && (
          <p className="col-span-full py-10 text-center text-sm text-[#71717A]">
            No categories published yet.
          </p>
        )}
      </div>
    </main>
  );
}
