'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Crown,
  LayoutDashboard,
  LogIn,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from './AppProvider';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    searchQuery,
    setSearchQuery,
    freeCopies,
    maxFreeCopies,
    favorites,
    user,
    setFavoritesModalOpen,
    setFeedbackModalOpen,
    setDocsModalOpen,
    signOut,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && pathname !== '/' && pathname !== '/explore') {
      router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const isAdmin = user.isSignedIn && user.role === 'admin';

  const navLinks = [
    {
      href: '/explore',
      label: 'Explore Prompts',
      active: pathname.startsWith('/explore') || pathname.startsWith('/prompts'),
    },
    {
      href: '/#categories',
      label: 'Categories',
      active: false,
    },
    {
      href: '/#pricing',
      label: 'Pricing',
      active: pathname.startsWith('/pricing'),
    },
    {
      href: '/#how-it-works',
      label: 'How It Works',
      active: false,
    },
    {
      href: '/#faq',
      label: 'FAQ',
      active: false,
    },
    ...(isAdmin
      ? [
          {
            href: '/admin',
            label: 'Admin',
            active: pathname.startsWith('/admin'),
          },
        ]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E4E4E7] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Logo + Nav links */}
        <div className="flex min-w-0 items-center gap-4 xl:gap-6">
          <Link
            href="/"
            onClick={() => setSearchQuery('')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
            aria-label="1stPrompt Home"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/aistudio/image_7c905294.png"
              alt="1stPrompt logo"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 object-contain mix-blend-multiply"
              referrerPolicy="no-referrer"
            />
            <span className="font-sans text-[19px] font-bold leading-none tracking-[-0.04em] text-[#09090B]">
              1stPrompt
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] xl:px-3 ${
                  item.active
                    ? 'bg-[#EEF2FF] text-[#0038FF]'
                    : 'text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                }`}
              >
                {item.active && (
                  <Sparkles className="h-3.5 w-3.5 text-[#0038FF]" />
                )}
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>
        </div>

        {/* Center: Pill Search Bar */}
        <div className="hidden min-w-0 max-w-[300px] flex-1 md:flex xl:max-w-[360px]">
          <div className="relative flex w-full items-center">
            <Search
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search prompts, styles, categories..."
              aria-label="Search prompts, styles, categories"
              className="h-9 w-full rounded-full border border-transparent bg-[#F4F4F5] pl-9 pr-14 text-[13px] text-[#09090B] placeholder:text-[#71717A] transition-colors duration-150 hover:bg-[#ECECEF] focus:border-[#0038FF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-[#71717A] hover:bg-[#E4E4E7] hover:text-[#09090B]"
              >
                <X className="h-3 w-3" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#71717A]">
                ⌘K
              </kbd>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setFavoritesModalOpen(true)}
            aria-label={`Saved prompts (${favorites.length})`}
            className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
          >
            <Bookmark className="h-4 w-4" />
            {favorites.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0038FF] px-1 text-[10px] font-semibold tabular-nums text-white">
                {favorites.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setFeedbackModalOpen(true)}
            className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13px] font-medium text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] xl:inline-flex"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#71717A]" />
            <span>Feedback</span>
          </button>

          <Link
            href="/pricing"
            className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#0038FF] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#002AD1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2"
          >
            {user.plan === 'pro' ? 'Pro Plan' : 'Go Premium'}
          </Link>

          <Link
            href="/pricing"
            title="Remaining daily free prompt copies"
            className="hidden h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EEF2FF] px-3 text-[12px] font-semibold tabular-nums text-[#0038FF] transition-colors hover:bg-[#DBE4FF] sm:inline-flex"
          >
            {user.plan === 'pro' ? (
              <>
                <Crown className="h-3 w-3" />
                <span>Unlimited</span>
              </>
            ) : (
              <span>
                {freeCopies} {freeCopies === 1 ? 'Free Copy' : 'Free Copies'}
              </span>
            )}
          </Link>

          {/* Account menu or Sign In button */}
          <div className="relative hidden sm:block" ref={profileRef}>
            {user.isSignedIn ? (
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-label="Account menu"
                className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E4E4E7] bg-[#F4F4F5] text-[11px] font-semibold text-[#09090B] transition-colors hover:border-[#D4D4D8] hover:bg-[#E4E4E7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
              >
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
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
              >
                <LogIn className="h-3.5 w-3.5 text-[#71717A]" />
                <span>Sign In</span>
              </Link>
            )}
            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-2 w-60 rounded-xl border border-[#E4E4E7] bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(9,9,11,0.12)]"
                >
                  <div className="border-b border-[#E4E4E7] px-3 py-2">
                    <p className="truncate text-[13px] font-semibold text-[#09090B]">
                      {user.isSignedIn ? user.name : 'Guest Visitor'}
                    </p>
                    <p className="mt-0.5 text-[12px] tabular-nums text-[#71717A]">
                      {user.plan === 'pro'
                        ? 'Pro Plan · Unlimited copies'
                        : `${freeCopies} of ${maxFreeCopies} daily copies left`}
                    </p>
                  </div>
                  <div className="mt-1 flex flex-col gap-0.5">
                    <Link
                      href="/dashboard"
                      onClick={() => setProfileOpen(false)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] text-[#09090B] hover:bg-[#F4F4F5]"
                    >
                      <LayoutDashboard className="h-3.5 w-3.5 text-[#71717A]" />
                      <span>Dashboard</span>
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileOpen(false)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] text-[#09090B] hover:bg-[#F4F4F5]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#0038FF]" />
                        <span>Admin Panel</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setDocsModalOpen(true);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-[13px] text-[#09090B] hover:bg-[#F4F4F5]"
                    >
                      Docs &amp; Supabase Schema
                    </button>
                    <div className="my-1 border-t border-[#E4E4E7]" />
                    {user.isSignedIn ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setProfileOpen(false);
                          await signOut();
                          router.push('/login');
                        }}
                        className="w-full rounded-lg px-3 py-1.5 text-left text-[13px] text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#09090B]"
                      >
                        Sign Out
                      </button>
                    ) : (
                      <Link
                        href="/login"
                        onClick={() => setProfileOpen(false)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#0038FF] hover:bg-[#EEF2FF]"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sign In / Create Account</span>
                      </Link>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={
              mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
            }
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#09090B] lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="border-t border-[#F4F4F5] px-4 py-2 md:hidden">
        <div className="relative flex w-full items-center">
          <Search
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#71717A]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search prompts, styles, categories..."
            aria-label="Search prompts"
            className="h-9 w-full rounded-full bg-[#F4F4F5] pl-9 pr-9 text-[13px] text-[#09090B] placeholder:text-[#71717A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0038FF]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-[#71717A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-[#E4E4E7] bg-white lg:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-3">
              {navLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[14px] font-medium ${
                    item.active
                      ? 'bg-[#EEF2FF] text-[#0038FF]'
                      : 'text-[#09090B] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              ))}
              {!user.isSignedIn && (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[14px] font-medium text-[#09090B] hover:bg-[#F4F4F5]"
                >
                  <span>Sign In</span>
                </Link>
              )}
              <div className="mt-2 flex items-center justify-between border-t border-[#E4E4E7] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setFeedbackModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] px-3 py-1.5 text-[13px] font-medium text-[#09090B]"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-[#71717A]" />
                  <span>Feedback</span>
                </button>
                <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[12px] font-semibold tabular-nums text-[#0038FF]">
                  {user.plan === 'pro'
                    ? 'Pro Unlimited'
                    : `${freeCopies} ${
                        freeCopies === 1 ? 'Free Copy' : 'Free Copies'
                      }`}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
