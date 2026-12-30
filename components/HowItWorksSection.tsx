'use client';

import { Copy, Search, Sparkles } from 'lucide-react';

export default function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="mx-auto w-full max-w-[1440px] scroll-mt-20 px-4 py-14 sm:px-6"
    >
      <div className="mx-auto max-w-xl text-center">
        <h2 className="text-[24px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[28px]">
          How 1stPrompt Works
        </h2>
        <p className="mt-1.5 text-[14px] text-[#71717A]">
          Go from idea to high-converting social media creative in three fast
          steps without design software.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* Step 1 */}
        <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex h-32 flex-col justify-center gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
            <div className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 shadow-sm">
              <Search className="h-3.5 w-3.5 text-[#0038FF]" />
              <span className="truncate text-[12px] text-[#52525B]">
                Fashion sale Instagram post...
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#0038FF]">
                Fashion
              </span>
              <span aria-hidden="true" className="text-[#D4D4D8]">
                ·
              </span>
              <span className="text-[11px] text-[#71717A]">Salon</span>
              <span aria-hidden="true" className="text-[#D4D4D8]">
                ·
              </span>
              <span className="text-[11px] text-[#71717A]">Cafe</span>
              <span aria-hidden="true" className="text-[#D4D4D8]">
                ·
              </span>
              <span className="text-[11px] text-[#71717A]">Jewellery</span>
            </div>
          </div>

          <h3 className="mt-5 text-[15.5px] font-bold tracking-[-0.02em] text-[#09090B]">
            1. Find Your Prompt
          </h3>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#71717A]">
            Search by offer or browse verified templates organized by your
            business category, style, and aspect ratio.
          </p>
        </article>

        {/* Step 2 */}
        <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex h-32 flex-col items-center justify-center gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
            <div className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[12.5px] font-semibold text-[#09090B] shadow-sm">
              <Copy className="h-3.5 w-3.5 text-[#0038FF]" />
              <span>Copy Prompt</span>
            </div>
            <span className="font-mono text-[11px] text-emerald-700">
              Verified layout, lighting &amp; typography
            </span>
          </div>

          <h3 className="mt-5 text-[15.5px] font-bold tracking-[-0.02em] text-[#09090B]">
            2. 1-Click Copy
          </h3>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#71717A]">
            Copy the complete engineered prompt instantly. Free users get 2
            copies daily, resetting automatically at 12:00 AM IST.
          </p>
        </article>

        {/* Step 3 */}
        <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex h-32 flex-col justify-center gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
            <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-[11.5px] text-[#52525B]">
              <span>ChatGPT / Gemini</span>
              <Sparkles className="h-3.5 w-3.5 text-[#0038FF]" />
            </div>
            <div className="rounded-lg border border-[#0038FF]/20 bg-[#EEF2FF]/60 px-3 py-2 text-[11.5px] font-medium text-[#0022A8]">
              Photo attached + Prompt pasted → Ready ad creative
            </div>
          </div>

          <h3 className="mt-5 text-[15.5px] font-bold tracking-[-0.02em] text-[#09090B]">
            3. Paste in AI &amp; Generate
          </h3>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#71717A]">
            Open ChatGPT or Gemini, attach your actual product photo, paste the
            prompt, and download your finished social media post.
          </p>
        </article>
      </div>
    </section>
  );
}
