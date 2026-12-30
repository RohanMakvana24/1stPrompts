import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[65vh] w-full max-w-[600px] flex-col items-center justify-center px-4 py-16 text-center">
      <span className="inline-flex items-center rounded-full bg-[#EEF2FF] px-3 py-1 text-[12px] font-semibold text-[#0038FF]">
        404 · Page not found
      </span>
      <h1 className="mt-4 text-balance text-[28px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[34px]">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#71717A]">
        The link you followed may have been moved or removed. Browse our latest
        ready-made AI social media prompts instead.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0038FF] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
        <Link
          href="/explore"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-5 text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
        >
          <Search className="h-4 w-4 text-[#71717A]" />
          <span>Explore Prompts</span>
        </Link>
      </div>
    </main>
  );
}
