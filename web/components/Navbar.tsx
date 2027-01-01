"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  Images,
  Crown,
  LogOut,
  UserRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import UserAvatar from "./UserAvatar";

const accountRow =
  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium text-[#27272A] transition-colors hover:bg-[#F4F6FA] focus-visible:outline-2 focus-visible:outline-[#0038FF] sm:min-h-10 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-[#626875]";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    setSearchQuery,
    freeCopies,
    maxFreeCopies,
    favorites,
    user,
    setFavoritesModalOpen,
    setFeedbackModalOpen,
    signOut,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        profileRef.current &&
        !profileRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const search = document.querySelector<HTMLElement>(
          "#home-prompt-search, #explore-search",
        );
        if (search) {
          search.focus();
        } else {
          router.push("/explore#explore-search");
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  const isAdmin = user.isSignedIn && user.role === "admin";

  const navLinks = [
    {
      href: "/explore",
      label: "Explore",
      active:
        pathname.startsWith("/explore") || pathname.startsWith("/prompts"),
    },
    {
      href: "/categories",
      label: "Categories",
      active: pathname === "/categories",
    },
    {
      href: "/#pricing",
      label: "Pricing",
      active: pathname.startsWith("/pricing"),
    },
    {
      href: "/#how-it-works",
      label: "How It Works",
      active: false,
    },
    {
      href: "/#faq",
      label: "FAQ",
      active: false,
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm">
      <div className="grid h-16 grid-cols-[1fr_auto] items-center gap-2 px-3 sm:px-6 lg:h-[72px] lg:grid-cols-[1fr_auto_1fr] lg:px-10 xl:px-12">
        <Link
          href="/"
          onClick={() => setSearchQuery("")}
          className="flex shrink-0 items-center justify-self-start whitespace-nowrap rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
          aria-label="1stPrompt Home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/aistudio/image_7c905294.png"
            alt=""
            width={36}
            height={36}
            className="shrink-0 object-contain mix-blend-multiply size-8 -mr-0.5 sm:size-11 sm:-mr-1"
            referrerPolicy="no-referrer"
          />
          <span className="font-sans font-bold leading-none tracking-[-0.04em] text-[#09090B] text-lg sm:text-2xl sm:font-extrabold">
            1stPrompt
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center lg:flex gap-2 xl:gap-4"
        >
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[15px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] xl:px-3 ${
                item.active
                  ? "text-[#0038FF]"
                  : "text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]"
              }`}
            >
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        {/* Right: Actions */}
        <div className="flex shrink-0 items-center justify-self-end gap-2">
          {!user.isSignedIn && (
            <Link
              href="/login"
              className="hidden h-10 items-center whitespace-nowrap rounded-full border border-[#E4E4E7] px-4 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus-visible:outline-2 focus-visible:outline-[#0038FF] sm:inline-flex"
            >
              Log in
            </Link>
          )}
          <Link
            href={!user.isSignedIn ? "/explore" : "/pricing"}
            className={`${user.isSignedIn ? "hidden sm:inline-flex" : "inline-flex"} shrink-0 items-center whitespace-nowrap h-10 rounded-full bg-[#066AF2] px-2.5 text-[13px] sm:text-sm hover:bg-[#064FC1] sm:px-5 font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] focus-visible:ring-offset-2`}
          >
            {!user.isSignedIn
              ? "Get Started"
              : user.plan === "pro"
                ? "Pro Plan"
                : "Go Premium"}
          </Link>

          {user.isSignedIn && (
            <div
              className="relative"
              ref={profileRef}
              onKeyDown={(event) => {
                if (profileOpen && event.key === "Escape") {
                  setProfileOpen(false);
                  profileRef.current?.querySelector("button")?.focus();
                }
              }}
              onBlur={(event) => {
                if (
                  event.relatedTarget &&
                  !event.currentTarget.contains(event.relatedTarget)
                ) {
                  setProfileOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setProfileOpen((prev) => !prev);
                }}
                aria-label="Account menu"
                aria-expanded={profileOpen}
                className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
              >
                <UserAvatar
                  name={user.name}
                  src={user.avatar_url}
                  size={32}
                  className="border-0"
                />
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute -right-11 top-full mt-3 max-h-[calc(100dvh-5rem)] w-[min(18rem,calc(100vw-2rem))] origin-top-right overflow-y-auto overscroll-contain rounded-2xl border border-black/10 bg-white p-2 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.18)] lg:right-0"
                  >
                    <div className="flex items-center gap-3 rounded-xl bg-[#F4F7FF] p-3">
                      <UserAvatar
                        name={user.name}
                        src={user.avatar_url}
                        size={40}
                        className="bg-white text-[#0038FF]"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-bold text-[#09090B]"
                          title={user.name}
                        >
                          {user.name}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-[#525866]">
                          {user.plan === "pro"
                            ? "Pro Plan · Unlimited copies"
                            : freeCopies === null ? "Unlimited copies" : `${freeCopies} of ${maxFreeCopies} daily copies left`}
                        </p>
                      </div>
                    </div>
                    <div className="py-1.5">
                      <Link
                        href="/media"
                        onClick={() => setProfileOpen(false)}
                        className={accountRow}
                      >
                        <Images />
                        My Media
                      </Link>
                      <Link
                        href="/profile"
                        onClick={() => setProfileOpen(false)}
                        className={accountRow}
                      >
                        <UserRound />
                        My profile
                      </Link>
                      <Link
                        href="/dashboard"
                        onClick={() => setProfileOpen(false)}
                        className={accountRow}
                      >
                        <LayoutDashboard />
                        Dashboard
                      </Link>
                      {isAdmin && (
                        <Link
                          href="/admin"
                          onClick={() => setProfileOpen(false)}
                          className={accountRow}
                        >
                          <ShieldCheck />
                          Admin Dashboard
                        </Link>
                      )}
                      <button
                        type="button"
                        className={accountRow}
                        onClick={() => {
                          setProfileOpen(false);
                          setFavoritesModalOpen(true);
                        }}
                      >
                        <Bookmark />
                        Saved prompts
                        <span className="ml-auto min-w-6 rounded-full bg-[#EAF0FF] px-2 py-0.5 text-center text-xs font-semibold tabular-nums text-[#0038FF]">
                          {favorites.length}
                        </span>
                      </button>
                      <div className="sm:hidden">
                        <Link
                          href="/pricing"
                          onClick={() => setProfileOpen(false)}
                          className={accountRow}
                        >
                          <Crown />
                          {user.plan === "pro" ? "Pro Plan" : "Go Premium"}
                        </Link>
                      </div>
                    </div>
                    <div className="border-y border-zinc-100 py-1.5">
                      <button
                        type="button"
                        className={accountRow}
                        onClick={() => {
                          setProfileOpen(false);
                          setFeedbackModalOpen(true);
                        }}
                      >
                        <MessageSquare />
                        Feedback
                      </button>
                    </div>
                    <button
                      type="button"
                      className="mt-1.5 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700 sm:min-h-10"
                      onClick={async () => {
                        setProfileOpen(false);
                        await signOut();
                        router.push("/login");
                      }}
                    >
                      <LogOut size={16} />
                      Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
            aria-expanded={mobileMenuOpen}
            aria-label={
              mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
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

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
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
                      ? "bg-[#EEF2FF] text-[#0038FF]"
                      : "text-[#09090B] hover:bg-[#F4F4F5]"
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
                  <span>Log in</span>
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
                  {user.plan === "pro"
                    ? "Pro Unlimited"
                    : freeCopies === null ? "Unlimited copies" : `${freeCopies} ${
                        freeCopies === 1 ? "Free Copy" : "Free Copies"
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
