'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  Copy,
  CreditCard,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Prompt } from '@/lib/types';

function ModalBackdrop({
  open,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#09090B]/30 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 w-full ${maxWidth} overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-[0_24px_64px_-16px_rgba(9,9,11,0.22)]`}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* 1. Razorpay Checkout Confirmation Modal */
export function RazorpayCheckoutModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [processing, setProcessing] = useState(false);

  const handlePay = () => {
    setProcessing(true);
    setTimeout(() => {
      setProcessing(false);
      onConfirm();
      onClose();
    }, 900);
  };

  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#0038FF]">
              <CreditCard className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-[16px] font-bold tracking-tight text-[#09090B]">
                Razorpay Checkout
              </h3>
              <p className="text-[12px] text-[#71717A]">
                1stPrompt Pro Subscription
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#52525B]">Plan</span>
            <span className="font-semibold text-[#09090B]">
              Pro Monthly (Unlimited)
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[13px]">
            <span className="text-[#52525B]">Billing cycle</span>
            <span className="text-[#09090B]">Every 30 days</span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#E4E4E7] pt-3">
            <span className="text-[13.5px] font-semibold text-[#09090B]">
              Total due today
            </span>
            <span className="font-mono text-[18px] font-bold tabular-nums text-[#09090B]">
              ₹99
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11.5px] text-[#71717A]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            UPI, Cards, and NetBanking supported · Mock checkout ready for live
            Razorpay keys.
          </span>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 flex-1 rounded-lg border border-[#E4E4E7] bg-white text-[13px] font-semibold text-[#09090B] hover:bg-[#F4F4F5]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={handlePay}
            className="h-10 flex-[1.6] rounded-lg bg-[#0038FF] text-[13px] font-semibold text-white transition-colors hover:bg-[#002AD1] disabled:opacity-60"
          >
            {processing ? 'Confirming payment...' : 'Confirm & Pay ₹99'}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}

/* 2. Upgrade / Pricing Modal (triggered when daily copies hit 0) */
export function PricingModal({
  open,
  onClose,
  outOfCopies,
  serverManagedPlans = false,
  onUpgradePro,
  onResetDemoCopies,
}: {
  open: boolean;
  onClose: () => void;
  outOfCopies: boolean;
  serverManagedPlans?: boolean;
  onUpgradePro: () => void;
  onResetDemoCopies: () => void;
}) {
  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            {outOfCopies && (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0038FF]">
                Daily limit reached · Resets at 12:00 AM IST
              </span>
            )}
            <h3 className="text-[22px] font-bold tracking-[-0.03em] text-[#09090B]">
              {outOfCopies
                ? 'Unlock unlimited verified prompts'
                : 'Simple pricing for small businesses'}
            </h3>
            <p className="mt-1 text-[13.5px] text-[#71717A]">
              Copy 500+ tested social media ad prompts without design bottlenecks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pricing modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col rounded-xl border border-[#E4E4E7] bg-white p-5">
            <h4 className="text-[15px] font-bold text-[#09090B]">Free Plan</h4>
            <p className="mt-1 text-[28px] font-bold tracking-tight tabular-nums text-[#09090B]">
              ₹0
              <span className="ml-1 text-[13px] font-medium text-[#71717A]">
                / month
              </span>
            </p>
            <ul className="mt-4 flex flex-col gap-2 text-[13px] text-[#52525B]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#71717A]" />
                <span>2 prompt copies per day (IST reset)</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#71717A]" />
                <span>Basic categories &amp; Favorites</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#71717A]" />
                <span>Product photo upload guide</span>
              </li>
            </ul>
            {serverManagedPlans ? (
              <button
                type="button"
                onClick={onClose}
                className="mt-6 h-9 w-full rounded-lg border border-[#E4E4E7] bg-white text-[13px] font-semibold text-[#09090B] hover:bg-[#F4F4F5]"
              >
                Wait for 12:00 AM IST Reset
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onResetDemoCopies();
                  onClose();
                }}
                className="mt-6 h-9 w-full rounded-lg border border-[#E4E4E7] bg-white text-[13px] font-semibold text-[#09090B] hover:bg-[#F4F4F5]"
              >
                Reset 2 Daily Copies
              </button>
            )}
          </div>

          <div className="flex flex-col rounded-xl border border-[#0038FF] bg-[#F5F7FF] p-5">
            <div className="flex items-center justify-between">
              <h4 className="text-[15px] font-bold text-[#09090B]">Pro Plan</h4>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0038FF]">
                <Sparkles className="h-3 w-3" />
                Most Popular
              </span>
            </div>
            <p className="mt-1 text-[28px] font-bold tracking-tight tabular-nums text-[#09090B]">
              ₹99
              <span className="ml-1 text-[13px] font-medium text-[#71717A]">
                / month
              </span>
            </p>
            <ul className="mt-4 flex flex-col gap-2 text-[13px] text-[#3F3F46]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#0038FF]" />
                <span>Unlimited prompt copies</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#0038FF]" />
                <span>All Premium &amp; Exclusive prompts</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#0038FF]" />
                <span>Weekly new prompt drops</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                onUpgradePro();
                onClose();
              }}
              className="mt-6 h-9 w-full rounded-lg bg-[#0038FF] text-[13px] font-semibold text-white transition-colors hover:bg-[#002AD1]"
            >
              Upgrade with Razorpay
            </button>
          </div>
        </div>

        <div className="mt-4 text-center">
          <Link
            href="/pricing"
            onClick={onClose}
            className="text-[12.5px] font-medium text-[#0038FF] hover:underline"
          >
            Compare full plan details →
          </Link>
        </div>
      </div>
    </ModalBackdrop>
  );
}

/* 3. Feedback Modal */
export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitted(true);
    setTimeout(() => {
      setMessage('');
      setSubmitted(false);
      onClose();
    }, 1200);
  };

  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Send feedback
            </h3>
            <p className="mt-0.5 text-[13px] text-[#71717A]">
              Request a business niche or share ideas for new templates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
            <Check className="h-6 w-6 text-emerald-700" />
            <p className="mt-2 text-[14px] font-semibold text-emerald-900">
              Thanks for your feedback!
            </p>
            <p className="mt-0.5 text-[12.5px] text-emerald-700">
              Our template team reviews every request.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              placeholder="e.g. Add fitness studio and bakery promo prompts..."
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 text-[13px] text-[#09090B] placeholder:text-[#71717A] focus:border-[#0038FF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[13px] font-medium text-[#09090B] hover:bg-[#F4F4F5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!message.trim()}
                className="h-9 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#002AD1] disabled:opacity-40"
              >
                Submit
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalBackdrop>
  );
}

/* 4. Tutorial Modal */
export function TutorialModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-lg">
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Quick Start: 3 Steps to Better Ads
            </h3>
            <p className="mt-0.5 text-[13px] text-[#71717A]">
              How to get agency-quality creatives in under 60 seconds.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tutorial modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex aspect-video items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0038FF] text-white shadow-sm">
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-[#09090B]">
              1stPrompt 2026 Walkthrough
            </p>
            <p className="text-[12px] text-[#71717A]">2 min · Free guide</p>
          </div>
        </div>

        <ol className="mt-5 flex flex-col gap-3 text-[13px]">
          <li className="flex items-start gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[11px] font-bold text-[#0038FF]">
              1
            </span>
            <span className="text-[#3F3F46]">
              Pick a proven template from <strong>Explore Prompts</strong> or
              filter by your business niche.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[11px] font-bold text-[#0038FF]">
              2
            </span>
            <span className="text-[#3F3F46]">
              Open ChatGPT or Gemini and attach a clear, front-facing{' '}
              <strong>product photo</strong> in natural lighting.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[11px] font-bold text-[#0038FF]">
              3
            </span>
            <span className="text-[#3F3F46]">
              Click <strong>Copy Prompt</strong> and paste directly into
              ChatGPT, Midjourney, or any AI image generator.
            </span>
          </li>
        </ol>
      </div>
    </ModalBackdrop>
  );
}

/* 5. Docs / Supabase Integration Modal */
export function DocsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-lg">
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Docs &amp; Supabase Schema
            </h3>
            <p className="mt-0.5 text-[13px] text-[#71717A]">
              Mock arrays are structured for drop-in Supabase integration.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close docs modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-[13px] text-[#52525B]">
          <p>
            Connected to live Supabase tables, Auth, Storage, and the{' '}
            <code className="rounded bg-[#F4F4F5] px-1.5 py-0.5 font-mono text-[11.5px] text-[#09090B]">
              copy_prompt_secure
            </code>{' '}
            RPC (enforcing 2 daily free copies with 12:00 AM IST reset).
          </p>
          <pre className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#27272A]">
{`Tables: categories, prompts, profiles, favorites, copy_logs
Storage bucket: prompt-images (public read, admin write)
RPC: copy_prompt_secure(p_prompt_id)`}
          </pre>
          <p className="text-[12.5px] text-[#71717A]">
            Google OAuth and Email/Password login are wired on{' '}
            <code className="font-mono text-[#09090B]">/login</code>. Admin
            access requires{' '}
            <code className="font-mono text-[#09090B]">role = &apos;admin&apos;</code>{' '}
            in <code className="font-mono text-[#09090B]">public.profiles</code>.
          </p>
        </div>
      </div>
    </ModalBackdrop>
  );
}

/* 6. Favorites Drawer Modal */
export function FavoritesModal({
  open,
  onClose,
  prompts,
  onCopy,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  prompts: Prompt[];
  onCopy: (prompt: Prompt) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <ModalBackdrop open={open} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-[18px] font-bold tracking-tight text-[#09090B]">
              Saved Prompts
            </h3>
            <p className="mt-0.5 text-[13px] text-[#71717A]">
              {prompts.length} bookmarked{' '}
              {prompts.length === 1 ? 'template' : 'templates'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved prompts"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
          {prompts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] p-8 text-center">
              <Bookmark className="mx-auto h-6 w-6 text-[#A1A1AA]" />
              <p className="mt-2 text-[13px] font-medium text-[#09090B]">
                No saved prompts yet
              </p>
              <p className="mt-0.5 text-[12px] text-[#71717A]">
                Click the bookmark icon on any card to keep it handy.
              </p>
            </div>
          ) : (
            prompts.map((prompt) => (
              <div
                key={prompt.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-white p-3"
              >
                <Link
                  href={`/prompts/${prompt.slug}`}
                  onClick={onClose}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-[13px] font-semibold text-[#09090B] hover:text-[#0038FF]">
                    {prompt.title}
                  </p>
                  <p className="text-[11.5px] text-[#71717A]">
                    {prompt.category} · {prompt.aspect_ratio}
                  </p>
                </Link>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onCopy(prompt)}
                    aria-label={`Copy ${prompt.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] text-[#09090B] hover:bg-[#F4F4F5]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(prompt.id)}
                    aria-label={`Remove ${prompt.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 flex justify-end border-t border-[#E4E4E7] pt-3">
          <Link
            href="/dashboard?tab=favorites"
            onClick={onClose}
            className="text-[12.5px] font-semibold text-[#0038FF] hover:underline"
          >
            Open full library in Dashboard →
          </Link>
        </div>
      </div>
    </ModalBackdrop>
  );
}
