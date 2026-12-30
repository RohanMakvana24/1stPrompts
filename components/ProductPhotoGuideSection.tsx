'use client';

import Image from 'next/image';
import {
  Check,
  Copy,
  Image as ImageIcon,
  MousePointerClick,
  Sparkles,
} from 'lucide-react';

const SAMPLE_PHOTOS = [
  {
    src: '/images/fashion-sale.jpg',
    label: 'Clothing / Saree',
    hint: 'Clean full view',
  },
  {
    src: '/images/gourmet-burger.jpg',
    label: 'Food / Dish',
    hint: 'Front-facing shot',
  },
  {
    src: '/images/beauty-salon.jpg',
    label: 'Salon / Cosmetic',
    hint: 'Soft studio light',
  },
  {
    src: '/images/wireless-earbuds.jpg',
    label: 'Jewellery / Product',
    hint: 'Plain background',
  },
];

export default function ProductPhotoGuideSection() {
  return (
    <section
      id="product-photo-guide"
      className="border-y border-[#E4E4E7] bg-[#FAFAFA] py-14"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-[24px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[28px]">
            How to use these prompts with your product photos
          </h2>
          <p className="mt-1.5 text-[14px] text-[#71717A]">
            Attach your real product photo alongside any copied 1stPrompt
            template in ChatGPT or Gemini for agency-quality ad creatives.
          </p>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          {/* Step 1: Click Copy Prompt */}
          <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5 lg:col-span-3">
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-6">
              <div className="w-full rounded-xl border border-[#E4E4E7] bg-white p-4 text-center shadow-sm">
                <p className="text-[11px] font-medium text-[#71717A]">
                  1stPrompt Library
                </p>
                <div className="relative mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white shadow-sm">
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Prompt</span>
                  <MousePointerClick
                    className="absolute -bottom-3 -right-2.5 h-5 w-5 text-[#09090B] drop-shadow-sm"
                    fill="#FFFFFF"
                  />
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied to clipboard!</span>
                </div>
              </div>
            </div>

            <h3 className="mt-5 text-[15px] font-bold tracking-[-0.02em] text-[#09090B]">
              Step 1: Click &ldquo;Copy Prompt&rdquo;
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#71717A]">
              Pick any verified template and copy the exact prompt in one click.
              No prompt engineering needed.
            </p>
          </article>

          {/* Step 2: Upload Your Product Photo */}
          <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5 lg:col-span-5">
            <div className="flex flex-1 flex-col justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
              <div>
                <p className="text-[11.5px] font-semibold text-[#09090B]">
                  Sample product photos to attach
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {SAMPLE_PHOTOS.map((sample) => (
                    <div
                      key={sample.label}
                      className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white"
                    >
                      <div className="relative aspect-square bg-[#F4F4F5]">
                        <Image
                          src={sample.src}
                          alt={sample.label}
                          fill
                          sizes="140px"
                          className="object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="p-2 text-center">
                        <p className="truncate text-[10.5px] font-semibold text-[#09090B]">
                          {sample.label}
                        </p>
                        <p className="truncate text-[9.5px] text-[#71717A]">
                          {sample.hint}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3.5 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] font-medium text-emerald-800">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>
                  Tip: Natural lighting, front-facing, unblurred, plain
                  background.
                </span>
              </div>
            </div>

            <h3 className="mt-5 text-[15px] font-bold tracking-[-0.02em] text-[#09090B]">
              Step 2: Upload Your Product Photo
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#71717A]">
              Take a crisp photo of your saree, dish, cosmetic bottle, or
              jewellery piece and attach it inside your AI chat.
            </p>
          </article>

          {/* Step 3: Paste Prompt & Generate */}
          <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5 lg:col-span-4">
            <div className="flex flex-1 flex-col justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2.5">
                <span className="text-[12px] font-semibold text-[#09090B]">
                  ChatGPT / Gemini
                </span>
                <Sparkles className="h-3.5 w-3.5 text-[#0038FF]" />
              </div>

              {/* User message bubble with attached photo */}
              <div className="mt-3 flex items-start gap-2.5">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                  <Image
                    src="/images/fashion-lookbook.jpg"
                    alt="Attached product photo"
                    fill
                    sizes="48px"
                    className="object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="min-w-0 flex-1 rounded-lg border border-[#E4E4E7] bg-white p-2.5 text-[11px] leading-relaxed text-[#52525B]">
                  <span className="mb-1 inline-flex items-center gap-1 font-medium text-[#09090B]">
                    <ImageIcon className="h-3 w-3 text-[#0038FF]" />
                    my-product.jpg
                  </span>
                  <p className="line-clamp-2">
                    Create a minimalist 50% OFF summer sale Instagram post
                    keeping my exact outfit &amp; colors...
                  </p>
                </div>
              </div>

              {/* Generated result preview */}
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#0038FF]/25 bg-[#EEF2FF]/55 p-2.5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-white bg-[#F2ECE4] shadow-sm">
                  <Image
                    src="/images/fashion-sale.jpg"
                    alt="Generated social media creative"
                    fill
                    sizes="60px"
                    className="object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold text-[#09090B]">
                    Final Social Media Ad Ready
                  </p>
                  <p className="text-[10.5px] text-[#0022A8]">
                    Edit headline text or download for Instagram &amp; WhatsApp
                  </p>
                </div>
              </div>
            </div>

            <h3 className="mt-5 text-[15px] font-bold tracking-[-0.02em] text-[#09090B]">
              Step 3: Paste Prompt &amp; Generate
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#71717A]">
              Paste the prompt below your photo and hit generate. Your branded
              creative is ready in seconds.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
