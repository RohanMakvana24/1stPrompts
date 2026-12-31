'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Bookmark, Check, Copy, Crown, Heart, Share2 } from 'lucide-react';
import { formatCopyCount } from '@/lib/data';
import type { Prompt } from '@/lib/types';
import { useApp } from './AppProvider';
import styles from './PromptCard.module.css';
import PromptPreviewFrame from './PromptPreviewFrame';

function subscribeToLikes(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener('prompt-like', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('prompt-like', refresh);
  };
}

interface PromptCardProps {
  prompt: Prompt;
  masonry?: boolean;
  isCopied: boolean;
  isFavorite: boolean;
  onCopy: (prompt: Prompt) => void;
  onToggleFavorite: (id: string) => void;
}

export default function PromptCard({
  prompt,
  masonry = false,
  isCopied,
  isFavorite,
  onCopy,
  onToggleFavorite,
}: PromptCardProps) {
  const { user, showToast } = useApp();
  const detailHref = `/prompts/${prompt.slug}`;
  const account = user.isSignedIn ? user.id || user.email : 'guest';
  const likeKey = `1stprompt:liked:${account}:${prompt.id}`;
  const liked = useSyncExternalStore(
    subscribeToLikes,
    () => {
      try {
        return localStorage.getItem(likeKey) === '1';
      } catch {
        return false;
      }
    },
    () => false
  );

  function toggleLike() {
    try {
      if (liked) localStorage.removeItem(likeKey);
      else localStorage.setItem(likeKey, '1');
      window.dispatchEvent(new Event('prompt-like'));
    } catch {
      showToast('Could not save your like in this browser');
    }
  }

  async function sharePrompt() {
    const url = new URL(detailHref, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: prompt.title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Prompt link copied');
    } catch {
      window.prompt('Copy this prompt link', url);
    }
  }

  return (
    <article className={`group @container min-w-0 ${styles.card} ${masonry ? 'mb-6 break-inside-avoid' : ''}`}>
      <div className="relative">
        <Link
          href={detailHref}
          aria-label={`View ${prompt.title}`}
          className="block overflow-hidden rounded-2xl focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <PromptPreviewFrame prompt={prompt} fullBleed={masonry} />
        </Link>

        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1">
            {prompt.is_premium && (
              <span role="img" aria-label="Premium" className="grid size-7 shrink-0 place-items-center rounded-full bg-black/70 text-amber-300">
                <Crown className="size-4" />
              </span>
            )}
            {prompt.ai_model && (
              <span className="truncate rounded-full bg-black/65 px-2 py-1 text-xs font-semibold text-white">
                {prompt.ai_model}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label={isFavorite ? 'Remove from saved prompts' : 'Save prompt'}
            aria-pressed={isFavorite}
            onClick={() => onToggleFavorite(prompt.id)}
            className="pointer-events-auto grid size-9 shrink-0 place-items-center rounded-full bg-white/95 shadow-sm transition hover:bg-white aria-pressed:text-blue-600"
          >
            <Bookmark className="size-4" fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className={`${styles.actions} mt-2 flex items-center gap-1 rounded-b-2xl transition-opacity duration-200`}>
          <button
            type="button"
            aria-label={liked ? 'Unlike prompt' : 'Like prompt'}
            aria-pressed={liked}
            onClick={toggleLike}
            className="grid size-9 shrink-0 place-items-center rounded-full transition hover:bg-zinc-400/20 aria-pressed:text-rose-500"
          >
            <Heart className="size-[18px]" fill={liked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            aria-label="Share prompt"
            onClick={sharePrompt}
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-zinc-400/20"
          >
            <Share2 className="size-4" />
          </button>
          <button
            type="button"
            aria-label={isCopied ? 'Copied!' : 'Copy Prompt'}
            onClick={() => onCopy(prompt)}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-zinc-100 px-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 @min-[225px]:pointer-fine:bg-white"
          >
            {isCopied ? (
              <motion.span key="success" initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="text-emerald-600">
                <Check className="size-4" />
              </motion.span>
            ) : <Copy className="size-4" />}
            <span className="@max-[225px]:hidden">{isCopied ? 'Copied!' : 'Copy Prompt'}</span>
          </button>
        </div>
      </div>

      <Link href={detailHref} className="mt-2 block truncate text-sm font-semibold tracking-tight hover:text-blue-600">
        {prompt.title}
      </Link>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-zinc-500">
        <span className="flex min-w-0 items-center gap-1.5">
          {prompt.creator_name && (
            prompt.creator_avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={prompt.creator_avatar_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-5 rounded-full object-cover" />
            ) : (
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-zinc-100 font-semibold">
                {prompt.creator_name[0]}
              </span>
            )
          )}
          <span className="truncate">{prompt.creator_name || prompt.category}</span>
        </span>
        <span className="whitespace-nowrap tabular-nums">{formatCopyCount(prompt.copy_count)}</span>
      </div>
    </article>
  );
}
