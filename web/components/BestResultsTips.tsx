'use client';

import { Camera, Check, Sparkles, X } from 'lucide-react';

const GOOD_TIPS = [
  'Bright natural daylight near a window',
  'Front-facing, sharp & unblurred product',
  'Plain white, beige, or wooden background',
];

const BAD_TIPS = [
  'Dark yellow indoor lighting or heavy shadows',
  'Cluttered counter or cropped product edges',
];

const AI_TOOLS = [
  { name: 'ChatGPT Plus', note: 'Best for Hindi/English text on ads' },
  { name: 'Gemini Imagen', note: 'Great photo realism & lighting' },
  { name: 'Midjourney v6', note: 'Editorial luxury lookbooks' },
  { name: 'Canva Magic Media', note: 'Quick drag-and-drop resizing' },
];

export default function BestResultsTips() {
  return (
    <section className="mx-auto w-full max-w-[1200px] px-4 pb-14 sm:px-6 sm:pb-16">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Left: Attach Your Product Photo checklist */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#0038FF]">
                <Camera className="h-4 w-4" />
              </span>
              <h3 className="text-[15.5px] font-bold tracking-[-0.015em] text-[#09090B]">
                Attach Your Product Photo
              </h3>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#71717A]">
              Pair any copied prompt with a clean phone photo for sharp,
              studio-ready social media creatives.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <ul className="space-y-2 rounded-xl border border-emerald-200/70 bg-white p-3.5">
              {GOOD_TIPS.map((tip) => (
                <li
                  key={tip}
                  className="flex items-start gap-2 text-[12px] leading-snug text-[#27272A]"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
            <ul className="space-y-2 rounded-xl border border-rose-200/70 bg-white p-3.5">
              {BAD_TIPS.map((tip) => (
                <li
                  key={tip}
                  className="flex items-start gap-2 text-[12px] leading-snug text-[#52525B]"
                >
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: Recommended AI Tools */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#0038FF]">
                <Sparkles className="h-4 w-4" />
              </span>
              <h3 className="text-[15.5px] font-bold tracking-[-0.015em] text-[#09090B]">
                Recommended AI Tools
              </h3>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#71717A]">
              Every prompt is tested to work smoothly with the top AI image
              generators you already use.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {AI_TOOLS.map((tool) => (
              <div
                key={tool.name}
                className="rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-3"
              >
                <p className="text-[13px] font-semibold text-[#09090B]">
                  {tool.name}
                </p>
                <p className="mt-0.5 text-[11.5px] text-[#71717A]">
                  {tool.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
