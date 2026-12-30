'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { Prompt } from '@/lib/types';

interface PromptPreviewFrameProps {
  prompt: Prompt;
  aspectClass?: string;
  compactPadding?: boolean;
  fullBleed?: boolean;
}

export default function PromptPreviewFrame({
  prompt,
  aspectClass = 'aspect-[4/3]',
  compactPadding = false,
  fullBleed = false,
}: PromptPreviewFrameProps) {
  const [imgError, setImgError] = useState(false);
  const useNativeImg =
    prompt.image_url.startsWith('data:') ||
    prompt.image_url.startsWith('blob:') ||
    prompt.image_url.startsWith('http://') ||
    prompt.image_url.startsWith('https://');

  return (
    <div
      className={`relative flex ${aspectClass} w-full items-center justify-center overflow-hidden rounded-xl border border-[#E4E4E7] ${
        fullBleed ? '' : compactPadding ? 'p-3' : 'p-4 sm:p-5'
      }`}
      style={{
        backgroundColor: prompt.frame_bg || '#F4F4F5',
        aspectRatio: fullBleed ? prompt.aspect_ratio?.replace(':', '/') : undefined,
      }}
    >
      <div
        className={`relative h-full overflow-hidden bg-white transition-transform duration-200 ease-out group-hover:scale-[1.035] ${
          fullBleed
            ? 'w-full @max-[230px]:[&>div.absolute]:[zoom:0.8] @max-[180px]:[&>div.absolute]:[zoom:0.6]'
            : 'w-auto max-w-full aspect-square rounded-lg shadow-[0_8px_24px_-12px_rgba(9,9,11,0.22)] ring-1 ring-black/5'
        }`}
      >
        {!imgError && prompt.image_url ? (
          useNativeImg ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={prompt.image_url}
              alt={prompt.title}
              className="h-full w-full object-cover object-center"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
            />
          ) : (
            <Image
              src={prompt.image_url}
              alt={prompt.title}
              fill
              sizes="(max-width: 640px) 80vw, (max-width: 1024px) 40vw, 320px"
              className="object-cover object-center"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
            />
          )
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#F4F4F5] p-3 text-center text-[#71717A]">
            <ImageOff className="mb-1.5 h-5 w-5" />
            <span className="text-[11px] font-medium leading-tight">
              {prompt.category}
            </span>
          </div>
        )}

        {/* Razor-sharp editorial ad overlays matching reference creatives */}
        {prompt.overlay_variant === 'fashion-sale' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-r from-[#F2ECE4]/95 via-[#F2ECE4]/55 to-transparent p-3.5 text-left">
            <span className="text-[8px] font-semibold tracking-[0.14em] text-[#3F3A34]">
              {prompt.overlay_eyebrow}
            </span>
            <div className="max-w-[58%]">
              <p className="whitespace-pre-line text-[21px] font-bold leading-[0.95] tracking-tight text-[#1F1B17]">
                {prompt.overlay_headline}
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[#3F3A34]">
                Summer Sale
              </p>
              <p className="mt-0.5 text-[7.5px] leading-snug text-[#635B52]">
                Seasonal linen edit &amp; tailored staples
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded bg-[#3B3129] px-2 py-0.5 text-[7.5px] font-semibold tracking-wider text-white">
              {prompt.overlay_cta}
            </span>
          </div>
        )}

        {prompt.overlay_variant === 'beauty-salon' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-r from-[#F7EAE8]/95 via-[#F7EAE8]/60 to-transparent p-3.5 text-left">
            <span className="text-[8px] font-semibold tracking-[0.12em] text-[#6B4E4B]">
              {prompt.overlay_eyebrow}
            </span>
            <div className="max-w-[60%]">
              <p className="text-[16px] font-bold leading-[1.08] tracking-tight text-[#2B1F1E]">
                {prompt.overlay_headline}
              </p>
              <p className="mt-0.5 text-[9.5px] font-semibold text-[#4B3634]">
                All Services
              </p>
              <p className="mt-1 text-[7.5px] leading-snug text-[#6E5654]">
                {prompt.overlay_subline}
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded bg-[#8C5B57] px-2 py-0.5 text-[7.5px] font-semibold tracking-wider text-white">
              {prompt.overlay_cta}
            </span>
          </div>
        )}

        {prompt.overlay_variant === 'burger-promo' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between bg-gradient-to-b from-black/75 via-transparent to-black/25 p-3 text-center">
            <div className="mt-0.5">
              <span className="text-[7px] font-semibold tracking-[0.18em] text-[#E7D8C5]">
                {prompt.overlay_eyebrow}
              </span>
              <p className="mt-0.5 text-[14px] font-bold leading-tight tracking-tight text-white">
                {prompt.overlay_headline}
              </p>
              <p className="text-[9.5px] font-bold text-[#F5C542]">
                Buy 1 Get 1 Free
              </p>
            </div>
            <div className="flex w-full items-end justify-start">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#B91C1C] text-[7px] font-bold leading-tight text-white shadow-sm">
                BOGO
              </span>
            </div>
          </div>
        )}

        {prompt.overlay_variant === 'earbuds-tech' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-start bg-gradient-to-b from-[#F4F6F9]/85 via-transparent to-transparent px-3 pt-3 text-center">
            <p className="text-[13px] font-bold tracking-tight text-[#09090B]">
              {prompt.overlay_headline}
            </p>
            <p className="mt-0.5 text-[7.5px] font-medium text-[#64748B]">
              {prompt.overlay_subline}
            </p>
          </div>
        )}

        {prompt.overlay_variant === 'editorial-trench' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/70 via-black/10 to-transparent p-3.5 text-left">
            <span className="text-[7.5px] font-semibold tracking-[0.14em] text-[#09090B]/70">
              {prompt.overlay_eyebrow}
            </span>
            <div>
              <p className="whitespace-pre-line text-[15px] font-bold leading-[1.05] tracking-tight text-white">
                {prompt.overlay_headline}
              </p>
              <p className="mt-0.5 text-[7.5px] text-white/80">
                {prompt.overlay_subline}
              </p>
            </div>
          </div>
        )}

        {prompt.overlay_variant === 'restaurant-flatlay' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-r from-[#171717]/95 via-[#171717]/60 to-transparent p-3.5 text-left">
            <span className="text-[7.5px] font-semibold tracking-[0.14em] text-[#F5C542]">
              {prompt.overlay_eyebrow}
            </span>
            <div className="max-w-[65%]">
              <p className="text-[14px] font-bold leading-tight text-white">
                {prompt.overlay_headline}
              </p>
              <p className="mt-1 text-[7.5px] leading-snug text-white/80">
                {prompt.overlay_subline}
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded bg-[#F5C542] px-2 py-0.5 text-[7.5px] font-bold tracking-wider text-[#171717]">
              {prompt.overlay_cta}
            </span>
          </div>
        )}

        {prompt.overlay_variant === 'jewellery-luxe' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-r from-[#121214]/95 via-[#121214]/75 to-[#121214]/35 p-3.5 text-left">
            <span className="text-[7.5px] font-semibold tracking-[0.18em] text-[#E5C27A]">
              {prompt.overlay_eyebrow}
            </span>
            <div className="max-w-[78%]">
              <p className="whitespace-pre-line text-[15px] font-bold leading-[1.05] tracking-tight text-white">
                {prompt.overlay_headline}
              </p>
              <p className="mt-1 text-[7.5px] leading-snug text-[#D4D4D8]">
                {prompt.overlay_subline}
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded border border-[#E5C27A]/60 bg-[#E5C27A] px-2 py-0.5 text-[7.5px] font-bold tracking-wider text-[#121214]">
              {prompt.overlay_cta}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
