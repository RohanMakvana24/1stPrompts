'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  CreditCard,
  Crown,
  LayoutDashboard,
  Settings,
  Trash2,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import PromptCard from '@/components/PromptCard';
import { RazorpayCheckoutModal } from '@/components/Modals';

type DashboardTab = 'overview' | 'favorites' | 'history' | 'billing' | 'settings';

function DashboardContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as DashboardTab) || 'overview';

  const {
    isSupabaseReady,
    isLoadingData,
    authLoading,
    prompts,
    favorites,
    copyHistory,
    totalCopiedCount,
    freeCopies,
    maxFreeCopies,
    user,
    copiedId,
    copyPrompt,
    copyRawText,
    toggleFavorite,
    upgradeToPro,
    downgradeToFree,
    resetDailyCopies,
    updateProfile,
  } = useApp();

  const [tab, setTab] = useState<DashboardTab>(
    ['overview', 'favorites', 'history', 'billing', 'settings'].includes(initialTab)
      ? initialTab
      : 'overview'
  );
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [businessDraft, setBusinessDraft] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const name = nameDraft ?? user.name;
  const email = emailDraft ?? user.email;
  const businessName = businessDraft ?? user.businessName;

  const favoritePrompts = useMemo(
    () => prompts.filter((p) => favorites.includes(p.id)),
    [prompts, favorites]
  );

  const handleRecopy = (entry: {
    promptId: string;
    promptSlug: string;
    promptTitle: string;
    category: string;
    aspectRatio: '1:1' | '4:5' | '16:9' | '9:16';
    promptText: string;
    source: 'library';
  }) => {
    if (entry.source === 'library' && entry.promptId) {
      const matched = prompts.find((p) => p.id === entry.promptId);
      if (matched) {
        void copyPrompt(matched);
        return;
      }
      if (isSupabaseReady) {
        void copyPrompt({
          id: entry.promptId,
          slug: entry.promptSlug,
          title: entry.promptTitle,
          category: entry.category,
          category_slug: 'general',
          style: 'Minimalist',
          aspect_ratio: entry.aspectRatio,
          is_premium: false,
          is_trending: false,
          copy_count: 0,
          image_url: '',
          prompt_text: entry.promptText,
          frame_bg: '#F4F4F5',
          overlay_variant: 'custom-photo',
          overlay_eyebrow: '',
          overlay_headline: entry.promptTitle,
          overlay_subline: '',
          overlay_cta: '',
          created_at: new Date().toISOString(),
        });
        return;
      }
    }
    copyRawText(entry.promptText, entry.promptTitle, {
      promptId: entry.promptId,
      promptSlug: entry.promptSlug,
      promptTitle: entry.promptTitle,
      category: entry.category,
      aspectRatio: entry.aspectRatio,
      source: entry.source,
    });
  };

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ElementType;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'favorites', label: 'Favorites', icon: Bookmark },
    { id: 'history', label: 'Copy History', icon: Clock },
    { id: 'billing', label: 'Billing', icon: CreditCard },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ name, email, businessName });
    setNameDraft(null);
    setEmailDraft(null);
    setBusinessDraft(null);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  if (isSupabaseReady && !authLoading && !user.isSignedIn) {
    return (
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
        <div className="w-full rounded-2xl border border-[#E4E4E7] bg-white p-8">
          <h1 className="text-[22px] font-bold tracking-tight text-[#09090B]">
            Sign in to view your dashboard
          </h1>
          <p className="mt-2 text-[13.5px] text-[#71717A]">
            Access your saved prompts, copy history, and daily free copies.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0038FF] text-[13.5px] font-semibold text-white hover:bg-[#002AD1]"
          >
            Continue to Login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E4E4E7] bg-[#F4F4F5] text-[13px] font-bold text-[#09090B]">
            {user.avatar_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span>{user.initials}</span>
            )}
          </div>
          <div>
            <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#09090B]">
              Dashboard
            </h1>
            <p className="mt-0.5 text-[14px] text-[#71717A]">
              Manage your saved templates, copy history, and 1stPrompt plan.
            </p>
          </div>
        </div>

        <Link
          href="/explore"
          className="inline-flex h-9 w-fit items-center rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#002AD1]"
        >
          Explore Prompts
        </Link>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="w-full shrink-0 lg:w-[220px]">
          <nav className="no-scrollbar flex flex-row gap-1 overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white p-2 lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[#EEF2FF] text-[#0038FF]'
                      : 'text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Panel */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* Top Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Current Plan
              </p>
              <div className="mt-2 flex items-center gap-2">
                <p className="text-[22px] font-bold tracking-tight text-[#09090B]">
                  {user.plan === 'pro' ? 'Pro' : 'Free'}
                </p>
                {user.plan === 'pro' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#0038FF]">
                    <Crown className="h-3 w-3" />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="text-[11.5px] font-semibold text-[#0038FF] hover:underline"
                  >
                    Upgrade →
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Today&apos;s Remaining Copies
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {authLoading || isLoadingData ? (
                  <span className="inline-block h-7 w-20 animate-pulse rounded bg-[#F4F4F5]" />
                ) : user.plan === 'pro' ? (
                  'Unlimited'
                ) : (
                  `${freeCopies} / ${maxFreeCopies}`
                )}
              </p>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Total Copied Prompts
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {authLoading ? (
                  <span className="inline-block h-7 w-12 animate-pulse rounded bg-[#F4F4F5]" />
                ) : (
                  totalCopiedCount
                )}
              </p>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Saved Favorites
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {authLoading ? (
                  <span className="inline-block h-7 w-12 animate-pulse rounded bg-[#F4F4F5]" />
                ) : (
                  favoritePrompts.length
                )}
              </p>
            </div>
          </div>

          {tab === 'overview' && (
            <div className="space-y-8">
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-[16px] font-bold tracking-tight text-[#09090B]">
                    Saved Favorites
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('favorites')}
                    className="text-[12.5px] font-medium text-[#0038FF] hover:underline"
                  >
                    View all
                  </button>
                </div>
                {authLoading || isLoadingData ? (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-64 animate-pulse rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]"
                      />
                    ))}
                  </div>
                ) : favoritePrompts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E4E4E7] p-8 text-center text-[13px] text-[#71717A]">
                    No favorites saved yet. Bookmark templates from{' '}
                    <Link
                      href="/explore"
                      className="font-semibold text-[#0038FF] hover:underline"
                    >
                      Explore Prompts
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {favoritePrompts.slice(0, 3).map((prompt) => (
                      <PromptCard
                        key={prompt.id}
                        prompt={prompt}
                        isCopied={copiedId === prompt.id}
                        isFavorite={favorites.includes(prompt.id)}
                        onCopy={(p) => {
                          void copyPrompt(p);
                        }}
                        onToggleFavorite={(id) => {
                          void toggleFavorite(id);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-[16px] font-bold tracking-tight text-[#09090B]">
                    Recent Copy History
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('history')}
                    className="text-[12.5px] font-medium text-[#0038FF] hover:underline"
                  >
                    View full history
                  </button>
                </div>
                {authLoading ? (
                  <div className="h-44 animate-pulse rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]" />
                ) : (
                  <HistoryTable
                    entries={copyHistory.slice(0, 5)}
                    onRecopy={handleRecopy}
                  />
                )}
              </section>
            </div>
          )}

          {tab === 'favorites' && (
            <section>
              <h2 className="mb-4 text-[16px] font-bold tracking-tight text-[#09090B]">
                Bookmarked Prompts ({favoritePrompts.length})
              </h2>
              {favoritePrompts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E4E4E7] p-12 text-center">
                  <Bookmark className="mx-auto h-6 w-6 text-[#A1A1AA]" />
                  <p className="mt-2 text-[14px] font-semibold text-[#09090B]">
                    Your favorites library is empty
                  </p>
                  <Link
                    href="/explore"
                    className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
                  >
                    Browse Prompts
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {favoritePrompts.map((prompt) => (
                    <PromptCard
                      key={prompt.id}
                      prompt={prompt}
                      isCopied={copiedId === prompt.id}
                      isFavorite={favorites.includes(prompt.id)}
                      onCopy={(p) => {
                        void copyPrompt(p);
                      }}
                      onToggleFavorite={(id) => {
                        void toggleFavorite(id);
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'history' && (
            <section>
              <h2 className="mb-4 text-[16px] font-bold tracking-tight text-[#09090B]">
                Copy History
              </h2>
              {authLoading ? (
                <div className="h-56 animate-pulse rounded-xl border border-[#E4E4E7] bg-[#F4F4F5]" />
              ) : (
                <HistoryTable entries={copyHistory} onRecopy={handleRecopy} />
              )}
            </section>
          )}

          {tab === 'billing' && (
            <section className="rounded-2xl border border-[#E4E4E7] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[17px] font-bold text-[#09090B]">
                    {user.plan === 'pro' ? '1stPrompt Pro Plan' : 'Free Plan'}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#71717A]">
                    {user.plan === 'pro'
                      ? '₹99 / month · Unlimited prompt copies and Pro templates unlocked.'
                      : '₹0 / month · 2 prompt copies per day (resets daily at 12:00 AM IST).'}
                  </p>
                </div>
                {user.plan === 'pro' ? (
                  <button
                    type="button"
                    onClick={() => {
                      void downgradeToFree();
                    }}
                    className="h-9 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[13px] font-semibold text-[#09090B] hover:bg-[#F4F4F5]"
                  >
                    Switch to Free
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="h-9 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
                  >
                    Upgrade with Razorpay · ₹99/mo
                  </button>
                )}
              </div>

              {user.plan === 'free' && !isSupabaseReady && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3 text-[13px]">
                  <span className="text-[#52525B]">
                    Preview mode: restore your 2 daily free copies anytime.
                  </span>
                  <button
                    type="button"
                    onClick={resetDailyCopies}
                    className="font-semibold text-[#0038FF] hover:underline"
                  >
                    Reset 2 Copies
                  </button>
                </div>
              )}
            </section>
          )}

          {tab === 'settings' && (
            <section className="max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-6">
              <h2 className="text-[17px] font-bold text-[#09090B]">
                Account Settings
              </h2>
              <p className="mt-0.5 text-[13px] text-[#71717A]">
                Update your profile details synced with your account.
              </p>

              <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#09090B]">
                    Full Name
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                </label>

                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#09090B]">
                    Email Address
                  </span>
                  <input
                    type="email"
                    value={email}
                    disabled={isSupabaseReady}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] disabled:bg-[#F4F4F5] disabled:text-[#71717A] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                </label>

                {!isSupabaseReady && (
                  <label className="block">
                    <span className="block text-[12px] font-semibold text-[#09090B]">
                      Business Name
                    </span>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessDraft(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                    />
                  </label>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Saved!</span>
                      </>
                    ) : (
                      <span>Save Changes</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      favoritePrompts.forEach((p) => {
                        void toggleFavorite(p.id);
                      });
                    }}
                    disabled={favoritePrompts.length === 0}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 text-[13px] font-medium text-[#71717A] hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Favorites</span>
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </div>

      <RazorpayCheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onConfirm={() => {
          void upgradeToPro();
        }}
      />
    </main>
  );
}

function HistoryTable({
  entries,
  onRecopy,
}: {
  entries: Array<{
    id: string;
    promptId: string;
    promptSlug: string;
    promptTitle: string;
    category: string;
    aspectRatio: '1:1' | '4:5' | '16:9' | '9:16';
    copiedAt: string;
    promptText: string;
    source: 'library';
  }>;
  onRecopy: (entry: (typeof entries)[number]) => void;
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E4E4E7] p-8 text-center text-[13px] text-[#71717A]">
        No copied prompts yet. Copy any prompt from the library to track it
        here.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
      <table className="w-full min-w-[600px] text-left text-[13px]">
        <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11.5px] font-semibold text-[#71717A]">
          <tr>
            <th className="px-4 py-3">Prompt</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Ratio</th>
            <th className="px-4 py-3">Source</th>
            <th className="px-4 py-3">Copied</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E4E4E7]">
          {entries.map((entry) => (
            <tr key={entry.id} className="hover:bg-[#FAFAFA]">
              <td className="px-4 py-3 font-semibold text-[#09090B]">
                {entry.promptSlug ? (
                  <Link
                    href={`/prompts/${entry.promptSlug}`}
                    className="hover:text-[#0038FF]"
                  >
                    {entry.promptTitle}
                  </Link>
                ) : (
                  entry.promptTitle
                )}
              </td>
              <td className="px-4 py-3 text-[#52525B]">{entry.category}</td>
              <td className="px-4 py-3 font-mono text-[12px] text-[#71717A]">
                {entry.aspectRatio}
              </td>
              <td className="px-4 py-3">
                <span className="inline-flex rounded-md bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium capitalize text-[#52525B]">
                  {entry.source}
                </span>
              </td>
              <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[#71717A]">
                {new Date(entry.copiedAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                })}
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onRecopy(entry)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 text-[12px] font-medium text-[#09090B] hover:bg-[#F4F4F5]"
                >
                  <Copy className="h-3 w-3 text-[#71717A]" />
                  <span>Copy again</span>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-12 text-[14px] text-[#71717A] sm:px-6">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
