'use client';

import { ArrowRight } from 'lucide-react';

interface AnnouncementBannerProps {
  onWatchTutorial: () => void;
}

export default function AnnouncementBanner({
  onWatchTutorial,
}: AnnouncementBannerProps) {
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 pt-5 sm:px-6">
      <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-white px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight text-[#09090B]">
            Your 2026 prompt toolkit is ready
          </h2>
          <p className="mt-0.5 text-[13px] text-[#71717A]">
            Stop struggling with design. Copy verified AI prompts for social
            media creatives. 500+ small business templates.
          </p>
        </div>

        <button
          type="button"
          onClick={onWatchTutorial}
          className="group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
        >
          <span>Watch Tutorial</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      </div>
    </section>
  );
}
