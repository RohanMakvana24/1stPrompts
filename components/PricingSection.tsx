'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Sparkles } from 'lucide-react';
import { useApp } from './AppProvider';
import { RazorpayCheckoutModal } from './Modals';

export default function PricingSection() {
  const { user, upgradeToPro, downgradeToFree } = useApp();
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  return (
    <section
      id="pricing"
      className="border-t border-[#E4E4E7] bg-[#FAFAFA] py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-[960px] scroll-mt-24 px-4 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="text-balance text-[26px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[32px]">
            Pricing — Simple &amp; Transparent
          </h2>
          <p className="mt-2 text-[14px] text-[#71717A]">
            Start free with 2 daily prompt copies, or unlock unlimited social
            media creatives for ₹99 a month.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 md:items-stretch">
          {/* Free Plan */}
          <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-7">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[17px] font-bold tracking-tight text-[#09090B]">
                Free Plan
              </h3>
              {user.plan === 'free' && user.isSignedIn && (
                <span className="rounded-full bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#52525B]">
                  Current Plan
                </span>
              )}
            </div>

            <p className="mt-4 flex items-baseline gap-1">
              <span className="text-[38px] font-bold tracking-[-0.03em] tabular-nums text-[#09090B]">
                ₹0
              </span>
              <span className="text-[13.5px] font-medium text-[#71717A]">
                / month
              </span>
            </p>
            <p className="mt-2 text-[13px] text-[#71717A]">
              Ideal for trying ready-made prompts for your shop or page.
            </p>

            <ul className="mt-6 flex flex-1 flex-col gap-3 border-t border-[#E4E4E7] pt-6 text-[13.5px] text-[#3F3F46]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                <span>2 prompt copies daily (resets 12 AM IST)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                <span>Basic categories</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                <span>Save Favorites</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
                <span>Product photo upload guide</span>
              </li>
            </ul>

            <div className="mt-8">
              {user.plan === 'pro' ? (
                <button
                  type="button"
                  onClick={() => {
                    void downgradeToFree();
                  }}
                  className="h-10 w-full rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
                >
                  Switch to Free
                </button>
              ) : (
                <Link
                  href="/explore"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
                >
                  Start Free
                </Link>
              )}
            </div>
          </article>

          {/* Pro Plan */}
          <article className="relative flex flex-col rounded-2xl border-2 border-[#0038FF] bg-white p-7 shadow-[0_14px_40px_-18px_rgba(0,56,255,0.28)]">
            <span className="absolute -top-3 right-6 inline-flex items-center gap-1 rounded-full bg-[#0038FF] px-3 py-0.5 text-[11px] font-semibold text-white">
              <Sparkles className="h-3 w-3" />
              Most Popular
            </span>

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[17px] font-bold tracking-tight text-[#09090B]">
                Pro Plan
              </h3>
              {user.plan === 'pro' && (
                <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0038FF]">
                  Active
                </span>
              )}
            </div>

            <p className="mt-4 flex items-baseline gap-1">
              <span className="text-[38px] font-bold tracking-[-0.03em] tabular-nums text-[#09090B]">
                ₹99
              </span>
              <span className="text-[13.5px] font-medium text-[#71717A]">
                / month
              </span>
            </p>
            <p className="mt-2 text-[13px] text-[#71717A]">
              Built for active boutiques, salons, cafes, and social media teams.
            </p>

            <ul className="mt-6 flex flex-1 flex-col gap-3 border-t border-[#E4E4E7] pt-6 text-[13.5px] text-[#09090B]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
                <span>Unlimited prompt copies</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
                <span>All Premium &amp; Exclusive prompts</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
                <span>All categories including Jewellery &amp; Festive</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
                <span>Weekly new prompt drops</span>
              </li>
            </ul>

            <div className="mt-8">
              {user.plan === 'pro' ? (
                <Link
                  href="/dashboard"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#EEF2FF] text-[13.5px] font-semibold text-[#0038FF] transition-colors hover:bg-[#DBE4FF]"
                >
                  Open Dashboard
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="h-10 w-full rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1]"
                >
                  Upgrade to Pro — ₹99/mo
                </button>
              )}
            </div>
          </article>
        </div>
      </div>

      <RazorpayCheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onConfirm={() => {
          void upgradeToPro();
        }}
      />
    </section>
  );
}
