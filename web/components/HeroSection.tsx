'use client';

import { useRouter } from 'next/navigation';
import { ArrowRight, Search } from 'lucide-react';
import { useApp } from './AppProvider';

export default function HeroSection() {
  const router = useRouter();
  const { setSearchQuery } = useApp();

  return (
    <section className="mx-auto max-w-[720px] px-4 pt-7 text-center sm:pt-12">
      <h1 className="text-[clamp(1.65rem,5vw,3rem)] font-extrabold leading-tight tracking-[-0.045em]">
        Discover AI Prompts
      </h1>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
          setSearchQuery(query);
          router.push(query ? `/explore?q=${encodeURIComponent(query)}` : '/explore');
        }}
        className="mt-5 flex items-center gap-3 rounded-full border border-zinc-200 bg-white p-1.5 pl-5 shadow-[0_4px_18px_rgba(0,0,0,0.06)] transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-50 sm:mt-6 sm:p-2 sm:pl-6"
      >
        <Search aria-hidden className="size-5 shrink-0 text-zinc-500" />
        <input
          id="home-prompt-search"
          name="q"
          type="search"
          aria-label="Search prompts"
          placeholder="Search prompts, styles, or businesses"
          className="min-w-0 flex-1 outline-none placeholder:text-zinc-500"
        />
        <button
          type="submit"
          aria-label="Search prompts"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#066AF2] text-white transition hover:bg-[#064FC1] focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:size-11"
        >
          <ArrowRight className="size-5" />
        </button>
      </form>
    </section>
  );
}
