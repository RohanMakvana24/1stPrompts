'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Sparkles } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { RazorpayCheckoutModal } from '@/components/Modals';

export default function PricingPage() {
  const { user, upgradeToPro, downgradeToFree } = useApp();
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  return (
    <main className="mx-auto w-full max-w-[1040px] px-4 py-12 sm:px-6 sm:py-16">
      {/* Header */}
      <div className="mx-auto max-w-xl text-center">
        <span className="inline-flex items-center rounded-full bg-[#EEF2FF] px-3 py-1 text-[12px] font-semibold text-[#0038FF]">
          Simple, transparent pricing
        </span>
        <h1 className="mt-4 text-[34px] font-bold leading-tight tracking-[-0.03em] text-[#09090B] sm:text-[40px]">
          Save hours on every social media post
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#71717A]">
          Start free with 2 verified copies every day, or upgrade to unlimited
          templates for less than the price of a coffee.
        </p>
      </div>

      {/* 2-Card Comparison */}
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 md:items-stretch">
        {/* Free Plan */}
        <article className="flex flex-col rounded-2xl border border-[#E4E4E7] bg-white p-7">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Free Plan
            </h2>
            {user.plan === 'free' && (
              <span className="rounded-full bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#52525B]">
                Current Plan
              </span>
            )}
          </div>

          <p className="mt-4 flex items-baseline gap-1">
            <span className="text-[40px] font-bold tracking-[-0.03em] tabular-nums text-[#09090B]">
              ₹0
            </span>
            <span className="text-[14px] font-medium text-[#71717A]">
              / month
            </span>
          </p>
          <p className="mt-2 text-[13.5px] text-[#71717A]">
            Perfect for testing prompts for your store or local business.
          </p>

          <ul className="mt-6 flex flex-1 flex-col gap-3 border-t border-[#E4E4E7] pt-6 text-[13.5px] text-[#3F3F46]">
            <li className="flex items-start gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" />
              <span>2 prompt copies per day (resets daily at 12:00 AM IST)</span>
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
                onClick={downgradeToFree}
                className="h-11 w-full rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
              >
                Switch to Free Plan
              </button>
            ) : (
              <Link
                href="/explore"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[13.5px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
              >
                Continue with Free
              </Link>
            )}
          </div>
        </article>

        {/* Pro Plan */}
        <article className="relative flex flex-col rounded-2xl border-2 border-[#0038FF] bg-white p-7 shadow-[0_12px_36px_-16px_rgba(0,56,255,0.22)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Pro Plan
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0038FF]">
              <Sparkles className="h-3 w-3" />
              Most Popular
            </span>
          </div>

          <p className="mt-4 flex items-baseline gap-1">
            <span className="text-[40px] font-bold tracking-[-0.03em] tabular-nums text-[#09090B]">
              ₹99
            </span>
            <span className="text-[14px] font-medium text-[#71717A]">
              / month
            </span>
          </p>
          <p className="mt-2 text-[13.5px] text-[#71717A]">
            Built for active shops, agencies, salons, restaurants, and brands.
          </p>

          <ul className="mt-6 flex flex-1 flex-col gap-3 border-t border-[#E4E4E7] pt-6 text-[13.5px] text-[#09090B]">
            <li className="flex items-start gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
              <span>Unlimited prompt copies every day</span>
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
            <li className="flex items-start gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0038FF]" />
              <span>Detailed sample photo lighting guides</span>
            </li>
          </ul>

          <div className="mt-8">
            {user.plan === 'pro' ? (
              <Link
                href="/dashboard"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#EEF2FF] text-[13.5px] font-semibold text-[#0038FF] transition-colors hover:bg-[#DBE4FF]"
              >
                Active · Open Dashboard
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="h-11 w-full rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1]"
              >
                Upgrade with Razorpay
              </button>
            )}
          </div>
        </article>
      </div>

      {/* Reassurance Row */}
      <div className="mt-10 grid grid-cols-1 gap-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-6 text-center sm:grid-cols-3 sm:text-left">
        <div>
          <p className="text-[13px] font-semibold text-[#09090B]">
            Cancel anytime
          </p>
          <p className="mt-0.5 text-[12.5px] text-[#71717A]">
            No lock-in contracts or surprise annual charges.
          </p>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[#09090B]">
            Works with every AI tool
          </p>
          <p className="mt-0.5 text-[12.5px] text-[#71717A]">
            Paste into ChatGPT, Midjourney, or Gemini Image.
          </p>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[#09090B]">
            Instant UPI &amp; Cards
          </p>
          <p className="mt-0.5 text-[12.5px] text-[#71717A]">
            Ready for Razorpay live checkout integration.
          </p>
        </div>
      </div>

      <RazorpayCheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onConfirm={upgradeToPro}
      />
    </main>
  );
}
