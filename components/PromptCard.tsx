'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { Bookmark, Check, Copy, Lock } from 'lucide-react';
import { formatCopyCount } from '@/lib/data';
import type { Prompt } from '@/lib/types';
import PromptPreviewFrame from './PromptPreviewFrame';

interface PromptCardProps {
  prompt: Prompt;
  rank?: number;
  isCopied: boolean;
  isFavorite: boolean;
  onCopy: (prompt: Prompt) => void;
  onToggleFavorite: (id: string) => void;
  onSelect?: (prompt: Prompt) => void;
}

export default function PromptCard({
  prompt,
  rank,
  isCopied,
  isFavorite,
  onCopy,
  onToggleFavorite,
}: PromptCardProps) {
  const detailHref = `/prompts/${prompt.slug}`;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="group relative flex flex-col"
    >
      {/* Signature 21st.dev watermark rank numeral */}
      {typeof rank === 'number' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-2.5 top-5 z-0 select-none text-[88px] font-extrabold leading-none tracking-[-0.06em] text-[#E4E4E7] transition-colors duration-200 group-hover:text-[#D4D4D8] sm:-left-3.5 sm:text-[104px]"
        >
          {rank}
        </span>
      )}

      <div
        className={`relative z-10 flex flex-col ${
          typeof rank === 'number' ? 'pl-6 sm:pl-8' : ''
        }`}
      >
        {/* Preview container */}
        <div className="relative">
          <Link
            href={detailHref}
            aria-label={`View ${prompt.title}`}
            className="block w-full rounded-xl text-left transition-transform duration-200 ease-out hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
          >
            <PromptPreviewFrame prompt={prompt} />
          </Link>

          {/* Subtle favorite toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(prompt.id);
            }}
            aria-label={
              isFavorite ? 'Remove from saved prompts' : 'Save prompt'
            }
            className={`absolute right-2.5 top-2.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] ${
              isFavorite
                ? 'border-[#0038FF]/20 bg-[#EEF2FF] text-[#0038FF] opacity-100'
                : 'border-[#E4E4E7] bg-white/95 text-[#71717A] opacity-0 hover:text-[#09090B] group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <Bookmark
              className="h-3.5 w-3.5"
              fill={isFavorite ? 'currentColor' : 'none'}
            />
          </button>
        </div>

        {/* Title & category meta */}
        <div className="mt-3 flex flex-col gap-1.5">
          <Link
            href={detailHref}
            className="truncate text-left text-[14.5px] font-semibold tracking-[-0.015em] text-[#09090B] transition-colors hover:text-[#0038FF] focus:outline-none"
          >
            {prompt.title}
          </Link>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex w-fit items-center rounded-md bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
              {prompt.category === 'Fashion & Clothing'
                ? 'Fashion'
                : prompt.category === 'Restaurant & Cafe'
                  ? 'Restaurant'
                  : prompt.category}
            </span>
            <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-[#71717A]">
              {prompt.aspect_ratio}
            </span>
            {prompt.is_premium ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#0038FF]">
                <Lock className="h-2.5 w-2.5" />
                Pro
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                Free
              </span>
            )}
          </div>
        </div>

        {/* Bottom action row */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onCopy(prompt)}
            className={`group/copy inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[12.5px] font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] ${
              isCopied
                ? 'border-[#0038FF]/25 bg-[#EEF2FF] text-[#0038FF]'
                : 'border-[#E4E4E7] bg-white text-[#09090B] hover:border-[#0038FF]/30 hover:bg-[#EEF2FF] hover:text-[#0038FF]'
            }`}
          >
            {isCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0038FF]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#71717A] transition-colors group-hover/copy:text-[#0038FF]" />
                <span>Copy Prompt</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11.5px] tabular-nums text-[#71717A]">
            <Copy className="h-3 w-3 text-[#A1A1AA]" aria-hidden="true" />
            {formatCopyCount(prompt.copy_count)}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
