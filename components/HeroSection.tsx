'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowUp,
  Flame,
  Gem,
  Home,
  Scissors,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useApp } from './AppProvider';

const SUGGESTION_CHIPS = [
  {
    label: '50% OFF Fashion Sale',
    query: 'fashion sale',
    icon: Flame,
    iconColor: 'text-orange-500',
  },
  {
    label: 'Salon Opening Offer',
    query: 'salon',
    icon: Scissors,
    iconColor: 'text-pink-600',
  },
  {
    label: 'Burger Promo',
    query: 'burger',
    icon: Utensils,
    iconColor: 'text-amber-600',
  },
  {
    label: 'Gold Jewellery Post',
    query: 'jewellery',
    icon: Gem,
    iconColor: 'text-amber-500',
  },
  {
    label: 'Real Estate Listing',
    query: 'real estate',
    icon: Home,
    iconColor: 'text-emerald-600',
  },
];

export default function HeroSection() {
  const router = useRouter();
  const { setSearchQuery } = useApp();
  const [promptInput, setPromptInput] = useState('');

  const handleSubmit = (value?: string) => {
    const q = (value ?? promptInput).trim();
    setSearchQuery(q);
    if (q) {
      router.push(`/explore?q=${encodeURIComponent(q)}`);
    } else {
      router.push('/explore');
    }
  };

  return (
    <section className="relative overflow-hidden border-b border-[#E4E4E7] bg-[#FFFFFF]">
      {/* Subtle architectural radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_at_top,rgba(0,56,255,0.07),transparent_68%)]"
      />

      <div className="relative mx-auto max-w-[1040px] px-4 pb-12 pt-12 text-center sm:px-6 sm:pb-16 sm:pt-16">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="inline-flex items-center rounded-full bg-[#EEF2FF] px-3.5 py-1 text-[12px] font-semibold tracking-[0.02em] text-[#0038FF]">
            The AI social media prompt marketplace for small businesses
          </p>

          <h1 className="mx-auto mt-3 max-w-3xl text-balance text-[34px] font-extrabold leading-[1.12] tracking-[-0.035em] text-[#09090B] sm:text-[48px]">
            Copy ready-made AI prompts to create professional social media
            creatives.
          </h1>
        </motion.div>

        {/* AI Chat-Style Search Bar (Search Only) */}
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="mx-auto mt-8 max-w-[740px] rounded-2xl border border-[#E4E4E7] bg-white p-3 text-left shadow-[0_12px_40px_-20px_rgba(9,9,11,0.12)] transition-all duration-150 focus-within:border-[#0038FF] focus-within:shadow-[0_0_0_4px_rgba(0,56,255,0.12)]"
        >
          <div className="flex items-center gap-1.5 px-2 pb-2 text-[12px] font-medium text-[#71717A]">
            <Sparkles className="h-3.5 w-3.5 text-[#0038FF]" />
            <span className="font-semibold text-[#09090B]">1stPrompt AI</span>
            <span aria-hidden="true">·</span>
            <span>Search verified ad prompts by offer, style, or niche</span>
          </div>

          <div className="flex items-end gap-3 rounded-xl bg-[#FAFAFA] px-3 py-2.5">
            <textarea
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Describe what you need... e.g., '50% OFF summer sale for clothing store' or 'Luxury salon opening offer'"
              aria-label="Describe the social media prompt you want to find"
              className="min-h-[48px] flex-1 resize-none bg-transparent text-[14px] leading-relaxed text-[#09090B] placeholder:text-[#71717A] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search prompts"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0038FF] text-white shadow-sm transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2"
            >
              <ArrowUp className="h-4.5 w-4.5" strokeWidth={2.5} />
            </button>
          </div>
        </motion.form>

        {/* Quick Suggestion Chips */}
        <div className="mx-auto mt-4 flex max-w-[780px] flex-wrap items-center justify-center gap-2">
          {SUGGESTION_CHIPS.map((chip) => {
            const Icon = chip.icon;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleSubmit(chip.query)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E4E7] bg-white px-3 text-[12.5px] font-medium text-[#52525B] transition-colors hover:border-[#0038FF]/30 hover:bg-[#EEF2FF] hover:text-[#0038FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
              >
                <Icon className={`h-3.5 w-3.5 ${chip.iconColor}`} />
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Trust Row */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12.5px] font-medium text-[#71717A]">
          <span className="tabular-nums text-[#09090B]">4.9/5 Rating</span>
          <span aria-hidden="true">·</span>
          <span>1-Click Copy &amp; Paste</span>
          <span aria-hidden="true">·</span>
          <span>Made for Indian Retailers</span>
          <span aria-hidden="true">·</span>
          <span>Works with ChatGPT, Gemini &amp; Midjourney</span>
        </div>
      </div>
    </section>
  );
}
