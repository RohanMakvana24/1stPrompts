'use client';

import { useApp } from '@/components/AppProvider';
import GlassFolder, { type ArtPreset } from '@/components/ui/glass-folder-cards';

const artwork: ArtPreset[] = ['aurora', 'dusk', 'ember', 'glacier', 'verdant', 'aurora'];

export default function CategoriesPage() {
  const { categories, prompts, isLoadingData, setSearchQuery } = useApp();
  const groups = categories.filter(({ slug }) =>
    !['all', 'trending', 'latest', 'premium'].includes(slug)
  );

  return (
    <main className="relative min-h-[80vh] overflow-hidden px-6 pt-10 pb-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-10"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.4px)',
          backgroundSize: '22px 22px',
        }}
      />
      <h1 className="relative text-center text-4xl font-extrabold tracking-tight sm:text-5xl">
        Categories
      </h1>
      <div
        aria-busy={isLoadingData}
        className="relative mx-auto mt-4 grid max-w-[1140px] justify-items-center gap-x-12 gap-y-6 sm:grid-cols-2 lg:grid-cols-3"
      >
        {groups.map((category, index) => {
          const items = prompts.filter((prompt) => prompt.category_slug === category.slug);
          const count = items.length || category.prompt_count;
          return (
            <GlassFolder
              key={category.slug}
              label={category.name}
              meta={isLoadingData ? 'Loading…' : `${count} ${count === 1 ? 'prompt' : 'prompts'}`}
              href={`/explore?category=${encodeURIComponent(category.slug)}`}
              onNavigate={() => setSearchQuery('')}
              art={artwork[index % artwork.length]}
              images={items.slice(0, 3).map((prompt) => prompt.image_url)}
            />
          );
        })}
      </div>
    </main>
  );
}
