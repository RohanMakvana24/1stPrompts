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
  ChevronDown,
  Ratio,
  Sparkles,
  Lock,
} from 'lucide-react';
import { formatCopyCount } from '@/lib/data';
import { api, ApiError } from '@/lib/api';
import type { Prompt } from '@/lib/types';
import { useApp } from '@/components/AppProvider';
import { PersonalizePrompt } from "@/components/PersonalizePrompt";
import PromptPreviewFrame from '@/components/PromptPreviewFrame';
import { MasterPromptCopy } from '@/components/MasterPromptCopy';
import PromptCard from '@/components/PromptCard';

interface SamplePhotoGuideItem {
  label: string;
  hint: string;
  image: string;
}

function getSamplePhotosForCategory(
  categorySlug: string
): SamplePhotoGuideItem[] {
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

    prompts,
    account,
    favorites,
    copiedId,
    copyPrompt,
    toggleFavorite,
  } = useApp();

  const viewer = `${account?.id ?? 'guest'}:${account?.plan ?? 'free'}`;
  const [result, setResult] = useState<{ viewer: string; slug: string; prompt: Prompt | null; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', refresh);
    api.get<{ data: Prompt }>(`catalog/prompts/${encodeURIComponent(slug)}`, { signal: controller.signal, cache: 'no-store' })
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ viewer, slug, prompt: data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ viewer, slug, prompt: null, failed: !(error instanceof ApiError && error.status === 404) }); });
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [slug, attempt, viewer]);
  const prompt = result?.viewer === viewer && result.slug === slug ? result?.prompt : null;
  const loading = result?.viewer !== viewer || result.slug !== slug;

  const relatedPrompts = useMemo(() => {
    if (!prompt) return [];
    const pool = prompts;
    const sameCategory = pool.filter(
      (p) => p.category_slug === prompt.category_slug && p.id !== prompt.id
    );
    const others = pool.filter(
      (p) => p.category_slug !== prompt.category_slug && p.id !== prompt.id
    );
    return [...sameCategory, ...others].slice(0, 4);
  }, [prompts, prompt]);

  const samplePhotos = useMemo(
    () => (prompt ? getSamplePhotosForCategory(prompt.category_slug) : []),
    [prompt]
  );

  if (result?.viewer === viewer && result.slug === slug && result.failed) return <main className="p-10">Could not load this prompt. <button onClick={() => setAttempt((value) => value + 1)}>Retry</button></main>;
  if (loading && !prompt) {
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

  const copyOnly = prompt.slug === 'pizza-master-poster';
  const poster = prompt.slug === 'pizza-hut-offer';
  const isCopied = copiedId === prompt.id;
  const isFavorite = favorites.includes(prompt.id);

  return (
    <main className="mx-auto max-w-[1360px] px-4 pb-16 pt-4 sm:px-8 lg:pt-7">
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex items-center gap-3 text-sm text-zinc-500"
      >
        <Link
          href="/explore"
          className="flex items-center gap-2 hover:text-blue-600"
        >
          <ArrowLeft className="size-4" /> Explore
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={`/explore?category=${encodeURIComponent(prompt.category_slug)}`}
          className="truncate font-medium text-zinc-900 hover:text-blue-600"
        >
          {prompt.category}
        </Link>
      </nav>

      <div className="grid items-start gap-7 lg:grid-cols-2 lg:gap-12 xl:gap-16">
        <div className="relative mx-auto w-full max-w-[620px] lg:sticky lg:top-24">
          <div
            className={`@container mx-auto overflow-hidden rounded-[26px] shadow-[0_14px_36px_-22px_rgba(24,24,27,.35)] @min-[440px]:[&_div.absolute.pointer-events-none]:[zoom:1.65] ${
              prompt.aspect_ratio === '9:16' ? 'max-w-[min(420px,42vh)]' : ''
            }`}
          >
            <PromptPreviewFrame prompt={prompt} fullBleed />
          </div>
        </div>

        <div className="min-w-0 lg:py-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-zinc-100 px-3 py-1.5">
              {prompt.style}
            </span>
            {prompt.is_premium ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-amber-800">
                <Lock className="size-3" /> Premium
              </span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">
                Free
              </span>
            )}
          </div>
          <h1 className="mt-4 text-balance text-[32px] font-extrabold leading-[1.1] tracking-[-0.045em] sm:text-[42px] xl:text-[48px]">
            {prompt.title}
          </h1>
          {!poster && prompt.description && (
            <p className="mt-4 text-[15px] leading-6 text-zinc-600">
              {prompt.description}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-zinc-600">
            <span className="flex items-center gap-1.5">
              <Copy className="size-4" />
              {formatCopyCount(prompt.copy_count)}
            </span>
            <span className="flex items-center gap-1.5">
              <Ratio className="size-4" />
              {prompt.aspect_ratio}
            </span>
            <span>{prompt.ai_model || 'ChatGPT & Gemini'}</span>
          </div>

          <section className={poster || copyOnly ? 'mt-7' : 'mt-7 rounded-3xl bg-[#f5f6fa] p-4 sm:p-6'}>
            {!poster && !copyOnly && (
              <>
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <Sparkles className="size-5 text-blue-600" /> AI Prompt
                </h2>
                <p className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words pr-2 text-[15px] leading-6 text-zinc-700">
                  {prompt.customizable ? "Choose your inputs to personalize the published template." : prompt.prompt_text || "Available with a Pro account."}
                </p>
                {prompt.customizable && <PersonalizePrompt key={`${prompt.id}-${prompt.version}-${account?.id ?? "guest"}`} prompt={prompt} />}
              </>
            )}
            {copyOnly ? <MasterPromptCopy key={viewer} prompt={prompt} /> : <div className="mt-5 flex gap-2">
              {!poster && !prompt.customizable && <button
                type="button"
                onClick={() => {
                  void copyPrompt(prompt);
                }}
                className={`inline-flex h-12 flex-1 justify-center items-center gap-2 rounded-full px-2 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2 ${
                  isCopied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#066AF2] text-white hover:bg-[#002AD1]'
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
              </button>}

              <button
                type="button"
                onClick={() => {
                  void toggleFavorite(prompt.id);
                }}
                aria-label={isFavorite ? 'Remove favorite' : 'Save favorite'}
                className={`inline-flex h-12 items-center gap-2 rounded-full border px-3 sm:px-5 text-[13.5px] font-medium transition-colors ${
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
            </div>}
          </section>

          {!copyOnly && !poster && <details className="group mt-4 border-b border-zinc-200 pb-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-sm font-semibold">
              <Camera className="size-4" /> Reference photos & tips
              <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-sm leading-6 text-zinc-600">
              Use natural light and a plain background. Attach your product
              photo in ChatGPT or Gemini and paste the prompt.{' '}
              <Link
                href="/#product-photo-guide"
                className="font-medium text-blue-600 hover:underline"
              >
                Photo guide
              </Link>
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
          </details>}
        </div>
      </div>

      {!copyOnly && relatedPrompts.length > 0 && (
        <section className="mt-16 border-t border-[#E4E4E7] pt-10">
          <div className="mb-5 flex flex-wrap gap-3 items-center justify-between">
            <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#09090B]">
              More like this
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
