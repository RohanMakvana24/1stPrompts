'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  Copy,
  Lightbulb,
  Lock,
} from 'lucide-react';
import { PROMPTS, formatCopyCount } from '@/lib/data';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { mapPromptRow } from '@/lib/supabase-data';
import type { Prompt } from '@/lib/types';
import { useApp } from '@/components/AppProvider';
import PromptPreviewFrame from '@/components/PromptPreviewFrame';
import PromptCard from '@/components/PromptCard';

interface SamplePhotoGuideItem {
  label: string;
  hint: string;
  image: string;
}

function getSamplePhotosForCategory(categorySlug: string): SamplePhotoGuideItem[] {
  const s = categorySlug.toLowerCase();
  if (s.includes('salon') || s.includes('beauty')) {
    return [
      {
        label: 'Cosmetic Bottle',
        hint: 'Straight-on, plain backdrop',
        image: '/images/beauty-salon.jpg',
      },
      {
        label: 'Skincare Product',
        hint: 'Soft daylight, clean surface',
        image: '/images/wireless-earbuds.jpg',
      },
      {
        label: 'Salon Service Look',
        hint: 'Sharp focus, no filter',
        image: '/images/fashion-lookbook.jpg',
      },
    ];
  }
  if (s.includes('restaurant') || s.includes('food') || s.includes('cafe')) {
    return [
      {
        label: 'Hero Dish Photo',
        hint: 'Top-down or 45° angle',
        image: '/images/gourmet-burger.jpg',
      },
      {
        label: 'Plated Combo',
        hint: 'Warm daylight, crisp edges',
        image: '/images/restaurant-banner.jpg',
      },
      {
        label: 'Product Pack',
        hint: 'Plain table, centered',
        image: '/images/wireless-earbuds.jpg',
      },
    ];
  }
  if (s.includes('electron') || s.includes('tech') || s.includes('gadget')) {
    return [
      {
        label: 'Front Product Shot',
        hint: 'Plain white/grey desk',
        image: '/images/wireless-earbuds.jpg',
      },
      {
        label: 'Lifestyle Angle',
        hint: 'Clear shadow, no glare',
        image: '/images/fashion-lookbook.jpg',
      },
      {
        label: 'Hero Banner Crop',
        hint: 'Leave space for headline',
        image: '/images/restaurant-banner.jpg',
      },
    ];
  }
  return [
    {
      label: 'Outfit / Saree Shot',
      hint: 'Full garment, flat wall',
      image: '/images/fashion-sale.jpg',
    },
    {
      label: 'Close-Up Fabric / Item',
      hint: 'Natural window light',
      image: '/images/fashion-lookbook.jpg',
    },
    {
      label: 'Styled Accessory',
      hint: 'Centered, unblurred',
      image: '/images/beauty-salon.jpg',
    },
  ];
}

export default function PromptDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const {
    isLoadingData,
    prompts,
    favorites,
    copiedId,
    copyPrompt,
    toggleFavorite,
  } = useApp();

  const [remotePrompt, setRemotePrompt] = useState<Prompt | null>(null);
  const [loading, setLoading] = useState(
    Boolean(isSupabaseConfigured && slug)
  );

  const localMatch = useMemo(
    () => prompts.find((item) => item.slug === slug) ?? null,
    [prompts, slug]
  );

  const sampleMatch = useMemo(
    () => PROMPTS.find((item) => item.slug === slug) ?? null,
    [slug]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !slug) {
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (active) setLoading(true);
    });
    supabase
      .from('prompts')
      .select('*, categories(id, name, slug)')
      .eq('slug', slug)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        if (data) {
          setRemotePrompt(
            mapPromptRow(data as unknown as Record<string, unknown>)
          );
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const prompt = localMatch || remotePrompt || (loading ? null : sampleMatch);

  const relatedPrompts = useMemo(() => {
    if (!prompt) return [];
    const pool = prompts.length > 0 ? prompts : PROMPTS;
    const sameCategory = pool.filter(
      (p) => p.category_slug === prompt.category_slug && p.id !== prompt.id
    );
    const others = pool.filter(
      (p) => p.category_slug !== prompt.category_slug && p.id !== prompt.id
    );
    return [...sameCategory, ...others].slice(0, 4);
  }, [prompts, prompt]);

  const samplePhotos = useMemo(
    () =>
      prompt ? getSamplePhotosForCategory(prompt.category_slug) : [],
    [prompt]
  );

  if ((loading || isLoadingData) && !prompt) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="aspect-square animate-pulse rounded-2xl bg-[#F4F4F5] lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="h-6 w-32 animate-pulse rounded bg-[#F4F4F5]" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-[#F4F4F5]" />
            <div className="h-24 w-full animate-pulse rounded bg-[#F4F4F5]" />
            <div className="h-44 w-full animate-pulse rounded-xl bg-[#F4F4F5]" />
          </div>
        </div>
      </main>
    );
  }

  if (!prompt) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-20 text-center sm:px-6">
        <h1 className="text-[22px] font-bold text-[#09090B]">
          Prompt not found
        </h1>
        <p className="mt-2 text-[14px] text-[#71717A]">
          This template may have been removed or renamed.
        </p>
        <Link
          href="/explore"
          className="mt-5 inline-flex h-10 items-center rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
        >
          Back to Explore Prompts
        </Link>
      </main>
    );
  }

  const isCopied = copiedId === prompt.id;
  const isFavorite = favorites.includes(prompt.id);

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center gap-2 text-[13px] text-[#71717A]">
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 font-medium text-[#52525B] hover:text-[#09090B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Explore Prompts</span>
        </Link>
        <span>/</span>
        <span className="truncate text-[#09090B]">{prompt.category}</span>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:p-6">
            <span className="absolute right-7 top-7 z-20 inline-flex items-center rounded-md border border-[#E4E4E7] bg-white/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#09090B] shadow-sm">
              Ratio {prompt.aspect_ratio}
            </span>
            <PromptPreviewFrame prompt={prompt} aspectClass="aspect-square" />
          </div>
        </div>

        <div className="flex flex-col lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-[#F4F4F5] px-2.5 py-1 text-[12px] font-medium text-[#52525B]">
              {prompt.category}
            </span>
            <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-[12px] font-medium text-[#52525B]">
              {prompt.style}
            </span>
            {prompt.is_premium ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-2.5 py-1 text-[12px] font-semibold text-[#0038FF]">
                <Lock className="h-3 w-3" />
                Premium
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-2.5 py-1 text-[12px] font-semibold text-emerald-700">
                Free
              </span>
            )}
          </div>

          <h1 className="mt-4 text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#09090B] sm:text-[32px]">
            {prompt.title}
          </h1>

          <p className="mt-3 text-[14.5px] leading-relaxed text-[#52525B]">
            {prompt.description ||
              `Verified ${prompt.style.toLowerCase()} creative prompt built for ${prompt.category.toLowerCase()} businesses. Paste directly into ChatGPT or Gemini with your product photo for crisp typography and balanced layout.`}
          </p>

          <div className="mt-4 flex items-center gap-4 border-y border-[#E4E4E7] py-3 text-[12.5px] text-[#71717A]">
            <span className="font-mono tabular-nums text-[#09090B]">
              {formatCopyCount(prompt.copy_count)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Best ratio:{' '}
              <strong className="font-mono text-[#09090B]">
                {prompt.aspect_ratio}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Works in ChatGPT &amp; Gemini</span>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold text-[#09090B]">
                Full AI Prompt
              </h2>
              <span className="font-mono text-[11px] text-[#71717A]">
                Ready to paste
              </span>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 font-mono text-[12.5px] leading-[1.7] text-[#27272A]">
              {prompt.prompt_text}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                void copyPrompt(prompt);
              }}
              className={`inline-flex h-11 items-center gap-2 rounded-lg px-5 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 ${
                isCopied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0038FF] text-white hover:bg-[#002AD1]'
              }`}
            >
              {isCopied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Prompt</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void toggleFavorite(prompt.id);
              }}
              aria-label={isFavorite ? 'Remove favorite' : 'Save favorite'}
              className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-[13.5px] font-medium transition-colors ${
                isFavorite
                  ? 'border-[#0038FF]/30 bg-[#EEF2FF] text-[#0038FF]'
                  : 'border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F4F4F5]'
              }`}
            >
              <Bookmark
                className="h-4 w-4"
                fill={isFavorite ? 'currentColor' : 'none'}
              />
              <span>{isFavorite ? 'Saved' : 'Save'}</span>
            </button>

            <Link
              href="/#product-photo-guide"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[13.5px] font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
            >
              <Camera className="h-4 w-4 text-[#0038FF]" />
              <span>Photo Tips</span>
            </Link>
          </div>

          {/* Sample Product Photos to Upload */}
          <div className="mt-6 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-[#0038FF]" />
                <h2 className="text-[13.5px] font-bold text-[#09090B]">
                  Sample Product Photos to Upload
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <Lightbulb className="h-3 w-3" />
                Natural daylight · Plain background
              </span>
            </div>

            <p className="mt-1.5 text-[12.5px] text-[#71717A]">
              Attach a similar photo of your own item in ChatGPT or Gemini, then
              paste the copied prompt above to generate your final post.
            </p>

            <div className="mt-3.5 grid grid-cols-3 gap-3">
              {samplePhotos.map((sample) => (
                <div
                  key={sample.label}
                  className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-white"
                >
                  <div className="aspect-square w-full overflow-hidden bg-[#F4F4F5]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sample.image}
                      alt={sample.label}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[11.5px] font-semibold text-[#09090B]">
                      {sample.label}
                    </p>
                    <p className="truncate text-[10.5px] text-[#71717A]">
                      {sample.hint}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {relatedPrompts.length > 0 && (
        <section className="mt-16 border-t border-[#E4E4E7] pt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#09090B]">
              Related Prompts
            </h2>
            <Link
              href={`/explore?category=${prompt.category_slug}`}
              className="text-[13px] font-medium text-[#71717A] hover:text-[#09090B]"
            >
              View more in {prompt.category}
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {relatedPrompts.map((item) => (
              <PromptCard
                key={item.id}
                prompt={item}
                isCopied={copiedId === item.id}
                isFavorite={favorites.includes(item.id)}
                onCopy={(p) => {
                  void copyPrompt(p);
                }}
                onToggleFavorite={(id) => {
                  void toggleFavorite(id);
                }}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
