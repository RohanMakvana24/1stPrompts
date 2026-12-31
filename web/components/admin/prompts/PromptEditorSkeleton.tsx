"use client";

import { SkeletonBlock } from "@/components/admin/AdminSkeleton";

export function PromptEditorSkeleton() {
  return (
    <div className="pe-shell" aria-busy="true" aria-label="Loading prompt editor">
      <div className="pe-topbar">
        <div className="flex flex-col gap-2">
          <SkeletonBlock width={140} height={12} />
          <SkeletonBlock width={220} height={24} />
        </div>
        <div className="flex gap-2">
          <SkeletonBlock width={104} height={38} className="rounded-full" />
          <SkeletonBlock width={96} height={38} className="rounded-full" />
        </div>
      </div>

      <div className="pe-grid">
        <div className="pe-main">
          <div className="pe-card">
            <SkeletonBlock width={160} height={18} />
            <SkeletonBlock width="100%" height={40} className="rounded-xl" />
            <SkeletonBlock width="100%" height={40} className="rounded-xl" />
            <SkeletonBlock width="100%" height={78} className="rounded-xl" />
          </div>
          <div className="pe-card">
            <SkeletonBlock width={140} height={18} />
            <SkeletonBlock width="100%" height={180} className="rounded-xl" />
          </div>
        </div>
        <div className="pe-side">
          <div className="pe-card">
            <SkeletonBlock width={150} height={18} />
            <SkeletonBlock width="100%" height={36} className="rounded-xl" />
            <SkeletonBlock width="100%" height={36} className="rounded-xl" />
          </div>
          <div className="pe-card">
            <SkeletonBlock width={120} height={18} />
            <SkeletonBlock width="100%" height={220} className="rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
