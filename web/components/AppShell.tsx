"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useMemo } from "react";
import { useApp } from "./AppProvider";
import Navbar from "./Navbar";
import {
  DocsModal,
  FavoritesModal,
  FeedbackModal,
  PricingModal,
  TutorialModal,
} from "./Modals";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const {
    serverManagedPlans,
    prompts,
    favorites,
    user,
    copyPrompt,
    toggleFavorite,
    upgradeToPro,
    resetDailyCopies,
    pricingModalOpen,
    setPricingModalOpen,
    outOfCopiesReason,
    feedbackModalOpen,
    setFeedbackModalOpen,
    tutorialModalOpen,
    setTutorialModalOpen,
    docsModalOpen,
    setDocsModalOpen,
    favoritesModalOpen,
    setFavoritesModalOpen,
  } = useApp();

  const favoritePrompts = useMemo(
    () => prompts.filter((p) => favorites.includes(p.id)),
    [prompts, favorites],
  );

  if (usePathname().startsWith("/admin")) return <>{children}</>;
  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#09090B]">
      <Navbar />
      <div className="flex-1">{children}</div>

      {/* 4-Column Pure-White Footer */}
      <footer className="border-t border-[#E4E4E7] bg-[#FFFFFF]">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {/* Column 1: Brand */}
            <div className="col-span-2 md:col-span-1">
              <Link href="/" className="inline-flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/aistudio/image_7c905294.png"
                  alt="1stPrompt logo"
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0 object-contain mix-blend-multiply"
                  referrerPolicy="no-referrer"
                />
                <span className="font-sans text-[18px] font-bold leading-none tracking-[-0.04em] text-[#09090B]">
                  1stPrompt
                </span>
              </Link>
              <p className="mt-3 max-w-[240px] text-[13px] leading-relaxed text-[#71717A]">
                Verified AI social media prompts built for Indian small
                businesses and retail brands.
              </p>
              <p className="mt-3 text-[12px] font-medium text-[#52525B]">
                Made with care in India
              </p>
            </div>

            {/* Column 2: Categories */}
            <div>
              <h3 className="text-[13px] font-semibold text-[#09090B]">
                Categories
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#71717A]">
                <li>
                  <Link
                    href="/explore?category=fashion-clothing"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Fashion &amp; Clothing
                  </Link>
                </li>
                <li>
                  <Link
                    href="/explore?category=salon-beauty"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Salon &amp; Beauty
                  </Link>
                </li>
                <li>
                  <Link
                    href="/explore?category=restaurant-cafe"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Restaurant &amp; Cafe
                  </Link>
                </li>
                <li>
                  <Link
                    href="/explore?category=electronics"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Electronics
                  </Link>
                </li>
                <li>
                  <Link
                    href="/explore?category=jewellery"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Jewellery
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 3: Product */}
            <div>
              <h3 className="text-[13px] font-semibold text-[#09090B]">
                Product
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#71717A]">
                <li>
                  <Link
                    href="/explore"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Explore Prompts
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#pricing"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#how-it-works"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#faq"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 4: Legal & Contact */}
            <div>
              <h3 className="text-[13px] font-semibold text-[#09090B]">
                Legal &amp; Contact
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#71717A]">
                <li>
                  <button
                    type="button"
                    onClick={() => setFeedbackModalOpen(true)}
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Support &amp; Feedback
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setDocsModalOpen(true)}
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <Link
                    href="/pricing"
                    className="transition-colors hover:text-[#09090B]"
                  >
                    Terms &amp; Refund Policy
                  </Link>
                </li>
                {user.isSignedIn && user.role === "admin" && (
                  <li>
                    <Link
                      href="/admin"
                      className="font-medium text-[#0038FF] transition-colors hover:underline"
                    >
                      Admin Panel
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E4E4E7] pt-6 text-[12.5px] text-[#71717A] sm:flex-row">
            <p>
              © 2026 1stPrompt. All rights reserved. Built for small businesses.
            </p>
            <p className="tabular-nums">
              2 daily free copies · Resets 12:00 AM IST
            </p>
          </div>
        </div>
      </footer>

      {/* Global Modals */}
      <PricingModal
        open={pricingModalOpen}
        onClose={() => setPricingModalOpen(false)}
        outOfCopies={outOfCopiesReason}
        serverManagedPlans={serverManagedPlans}
        onUpgradePro={() => {
          void upgradeToPro();
        }}
        onResetDemoCopies={resetDailyCopies}
      />
      <FeedbackModal
        open={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
      />
      <TutorialModal
        open={tutorialModalOpen}
        onClose={() => setTutorialModalOpen(false)}
      />
      <DocsModal open={docsModalOpen} onClose={() => setDocsModalOpen(false)} />
      <FavoritesModal
        open={favoritesModalOpen}
        onClose={() => setFavoritesModalOpen(false)}
        prompts={favoritePrompts}
        onCopy={(p) => {
          void copyPrompt(p);
        }}
        onRemove={(id) => {
          void toggleFavorite(id);
        }}
      />
    </div>
  );
}
