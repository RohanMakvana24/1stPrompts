"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  api,
  API_URL,
  ApiError,
  getApiErrorCode,
  getApiFieldErrors,
  type Account,
} from "@/lib/api";
import {
  mapApiCategory,
  type PublicTag,
  type PublicCategory,
} from "@/lib/taxonomy";
import { oauthSuccessMessage } from "@/lib/oauth";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, Info } from "lucide-react";

export type ToastType = "success" | "error" | "info";
import { FREE_COPIES_LIMIT } from "@/lib/data";
import type {
  AdminUserRecord,
  Category,
  CopyHistoryEntry,
  Prompt,
  UserProfile,
} from "@/lib/types";

interface AppContextValue {
  serverManagedPlans: boolean;
  isLoadingData: boolean;
  catalogLoading: boolean;
  catalogError: string | null;
  authLoading: boolean;
  account: Account | null;
  reloadAccount: () => Promise<void>;
  prompts: Prompt[];
  categories: Category[];
  catalogTags: PublicTag[];
  users: AdminUserRecord[];
  favorites: string[];
  copyHistory: CopyHistoryEntry[];
  totalCopiedCount: number;
  freeCopies: number | null;
  maxFreeCopies: number;
  user: UserProfile;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  copiedId: string | null;
  copyPrompt: (prompt: Prompt, values?: Record<string, string>, historyId?: string, writer?: (text: Promise<string>) => Promise<void>) => Promise<boolean>;
  toggleFavorite: (id: string) => Promise<void>;
  refreshData: () => Promise<void>;
  /** Public category listing failed to load; the site never falls back to sample data. */
  categoriesError: string | null;
  retryCategories: () => Promise<void>;
  refreshUserActivity: () => Promise<void>;
  upgradeToPro: () => Promise<void>;
  downgradeToFree: () => Promise<void>;
  resetDailyCopies: () => void;
  signIn: (profile: Partial<UserProfile>) => void;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithPassword: (
    email: string,
    password: string,
    remember?: boolean,
  ) => Promise<{
    error?: string;
    admin?: boolean;
    code?: string;
    fieldErrors?: Record<string, string>;
    googleLinkPending?: { email: string } | null;
  }>;
  signUpWithPassword: (
    email: string,
    password: string,
    fullName?: string,
    confirmPassword?: string,
  ) => Promise<{
    error?: string;
    success?: boolean;
    verificationEmailSent?: boolean;
    fieldErrors?: Record<string, string>;
  }>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
  // Global modals
  pricingModalOpen: boolean;
  setPricingModalOpen: (open: boolean, outOfCopies?: boolean) => void;
  outOfCopiesReason: boolean;
  feedbackModalOpen: boolean;
  setFeedbackModalOpen: (open: boolean) => void;
  tutorialModalOpen: boolean;
  setTutorialModalOpen: (open: boolean) => void;
  docsModalOpen: boolean;
  setDocsModalOpen: (open: boolean) => void;
  favoritesModalOpen: boolean;
  setFavoritesModalOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const GUEST_USER: UserProfile = {
  name: "Guest",
  email: "",
  businessName: "",
  avatar_url: null,
  initials: "IN",
  role: "user",
  plan: "free",
  isSignedIn: false,
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [publicPrompts, setPublicPrompts] = useState<Prompt[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogRequest = useRef<AbortController | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [catalogTags, setCatalogTags] = useState<PublicTag[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const taxonomyRequest = useRef<AbortController | null>(null);
  const [users] = useState<AdminUserRecord[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [copyHistory, setCopyHistory] = useState<CopyHistoryEntry[]>([]);
  const [totalCopiedCount, setTotalCopiedCount] = useState<number>(0);
  const [freeCopies, setFreeCopies] = useState<number | null>(FREE_COPIES_LIMIT);
  const [user, setUser] = useState<UserProfile>(GUEST_USER);
  const [isLoadingData, setIsLoadingData] =
    useState<boolean>(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [account, setAccount] = useState<Account | null>(null);
  const accountId = account?.id;
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
  } | null>(null);

  const [pricingModalOpen, setPricingOpenState] = useState(false);
  const [outOfCopiesReason, setOutOfCopiesReason] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [tutorialModalOpen, setTutorialModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [favoritesModalOpen, setFavoritesModalOpen] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      setToast({ message, type });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), 3600);
    },
    [],
  );

  const setPricingModalOpen = useCallback(
    (open: boolean, outOfCopies = false) => {
      setOutOfCopiesReason(outOfCopies);
      setPricingOpenState(open);
    },
    [],
  );

  const writeToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  }, []);

  // Public taxonomy always comes from the Laravel API. There is no static
  // sample fallback: a failed load surfaces an error the UI can retry.
  const refreshCategories = useCallback(async () => {
    taxonomyRequest.current?.abort();
    const request = new AbortController();
    taxonomyRequest.current = request;
    const signal = request.signal;
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const [res, tags] = await Promise.all([
        api.get<{ data: PublicCategory[] }>("categories", { signal }),
        api.get<{ data: PublicTag[] }>("tags", { signal }),
      ]);
      if (signal.aborted) return;
      const mapped = res.data.map(mapApiCategory);
      setCatalogTags(tags.data);
      setCategories([
        {
          id: "cat-home",
          name: "Home",
          slug: "all",
          icon: "home",
          description: "All curated prompt templates",
          prompt_count: mapped.reduce((total, category) => total + category.prompt_count, 0),
          sort_order: 0,
          is_active: true,
          is_featured: false,
        },
        ...mapped,
      ]);
    } catch (e) {
      if (signal.aborted) return;
      setCategories([]);
      setCatalogTags([]);
      setCategoriesError(
        (e as Error).message || "Could not load categories right now.",
      );
    } finally {
      if (!signal.aborted) setLoadingCategories(false);
    }
  }, []);

  const refreshData = useCallback(async () => {
    catalogRequest.current?.abort();
    const controller = new AbortController();
    catalogRequest.current = controller;
    setIsLoadingData(true);
    try {
      const rows: Prompt[] = [];
      let page = 1;
      while (true) {
        const result = await api.get<{ data: Prompt[]; has_more: boolean }>(
          `catalog/prompts?page=${page++}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]), cache: "no-store" },
        );
        rows.push(...result.data);
        if (!result.has_more) break;
      }
      if (!controller.signal.aborted) {
        setPublicPrompts(rows);
        setCatalogError(null);
      }
    } catch {
      if (!controller.signal.aborted) {
        setPublicPrompts([]);
        setCatalogError("Could not load the prompt catalog.");
      }
    } finally {
      if (!controller.signal.aborted) setIsLoadingData(false);
    }
  }, []);

  const activityRequest = useRef<AbortController | null>(null);
  const refreshUserActivity = useCallback(async () => {
    activityRequest.current?.abort();
    if (!accountId) return;
    const controller = new AbortController();
    activityRequest.current = controller;
    try {
      const result = await api.get<{ favorites: string[]; history: CopyHistoryEntry[]; remaining: number | null; total: number }>(
        "catalog/activity", { signal: controller.signal, cache: "no-store" },
      );
      if (controller.signal.aborted) return;
      setFavorites(result.favorites);
      setCopyHistory(result.history);
      setFreeCopies(result.remaining);
      setTotalCopiedCount(result.total);
    } catch {
      if (!controller.signal.aborted) showToast("Could not load your saved prompts and history.");
    }
  }, [accountId, showToast]);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void refreshUserActivity(); });
    return () => { mounted = false; activityRequest.current?.abort(); };
  }, [refreshUserActivity]);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) void refreshData(); });
    const refresh = () => void refreshData();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      mounted = false;
      catalogRequest.current?.abort();
    };
  }, [refreshData]);

  // Public taxonomy from the Laravel API (always, regardless of Supabase).
  useEffect(() => {
    queueMicrotask(() => void refreshCategories());
    const refresh = () => void refreshCategories();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      taxonomyRequest.current?.abort();
    };
  }, [refreshCategories]);

  const copyPrompt = useCallback(async (prompt: Prompt, values?: Record<string, string>, historyId?: string, writer?: (text: Promise<string>) => Promise<void>) => {
    if (prompt.customizable && values === undefined && !historyId) {
      router.push(`/prompts/${prompt.slug}`);
      return false;
    }
    if (!accountId) {
      showToast("Sign in to copy this prompt.");
      router.push("/login");
      return false;
    }
    try {
      const request = api.post<{ text: string; remaining: number | null }>(`catalog/copies/${prompt.id}`, {
        version: prompt.version, values: values ?? {}, history_id: historyId,
      });
      const [result] = await Promise.all([
        request,
        writer ? writer(request.then(data => data.text)) : request.then(data => writeToClipboard(data.text)),
      ]);
      setCopiedId(prompt.id);
      setTimeout(() => setCopiedId((current) => current === prompt.id ? null : current), 1800);
      setPublicPrompts((rows) => rows.map((row) => row.id === prompt.id ? { ...row, copy_count: row.copy_count + 1 } : row));
      setFreeCopies(result.remaining);
      void refreshUserActivity();
      showToast("Prompt copied.");
      return true;
    } catch (error) {
      if (error instanceof ApiError && [403, 429].includes(error.status)) setPricingModalOpen(true, error.status === 429);
      showToast(error instanceof Error ? error.message : "Could not copy prompt.");
      return false;
    }
  }, [accountId, router, showToast, refreshUserActivity, setPricingModalOpen, writeToClipboard]);

  const toggleFavorite = useCallback(async (id: string) => {
    if (!accountId) { router.push("/login"); return; }
    const saved = favorites.includes(id);
    try {
      if (saved) await api.delete(`catalog/favorites/${id}`);
      else await api.put(`catalog/favorites/${id}`, {});
      setFavorites((current) => saved ? current.filter((item) => item !== id) : [...new Set([...current, id])]);
      showToast(saved ? "Removed from saved prompts." : "Prompt saved.");
    } catch {
      showToast("Could not update saved prompts.");
    }
  }, [accountId, favorites, router, showToast]);

  const upgradeToPro = useCallback(async () => showToast("Contact support to activate a paid plan."), [showToast]);
  const downgradeToFree = useCallback(async () => showToast("Contact support to change your plan."), [showToast]);
  const resetDailyCopies = useCallback(() => void refreshUserActivity(), [refreshUserActivity]);

  const lastAccountId = useRef<number | undefined>(undefined);
  const apply = useCallback((a: Account | null) => {
    if (lastAccountId.current !== a?.id) {
      lastAccountId.current = a?.id;
      activityRequest.current?.abort();
      setFavorites([]);
      setCopyHistory([]);
      setFreeCopies(FREE_COPIES_LIMIT);
      setTotalCopiedCount(0);
    }
    setAccount(a);
    setUser(
      a
        ? {
            id: String(a.id),
            name: a.name,
            email: a.email,
            businessName: a.business_name ?? "",
            avatar_url: a.avatar_url,
            initials: computeInitials(a.name),
            role: a.is_admin ? "admin" : "user",
            plan: a.plan,
            isSignedIn: true,
          }
        : GUEST_USER,
    );
  }, []);
  const reloadAccount = useCallback(async () => {
    apply((await api.get<{ data: Account }>("auth/me")).data);
  }, [apply]);
  useEffect(() => {
    let alive = true;
    api
      .get<{ data: Account }>("auth/me")
      .then((r) => {
        if (alive) apply(r.data);
      })
      .catch(() => {
        if (alive) apply(null);
      })
      .finally(() => {
        if (alive) setAuthLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [apply]);
  // Show Google OAuth success toasts from fixed server query flags and strip
  // them so a refresh never repeats the message.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    if (!oauth) return;
    const message = oauthSuccessMessage(oauth);
    if (message) queueMicrotask(() => showToast(message, "success"));
    params.delete("oauth");
    const query = params.toString();
    window.history.replaceState(
      {},
      "",
      window.location.pathname +
        (query ? "?" + query : "") +
        window.location.hash,
    );
  }, [showToast]);
  const signIn = useCallback(() => router.push("/login"), [router]);
  const signInWithGoogle = useCallback(async () => {
    location.assign(API_URL + "/auth/google/redirect");
    return {};
  }, []);
  const authenticate = useCallback(
    async (path: string, body: object) => {
      try {
        const result = await api.post<{
          data: Account;
          google_link_pending?: { email: string } | null;
        }>("auth/" + path, body);
        apply(result.data);
        return {
          admin: result.data.is_admin,
          googleLinkPending: result.google_link_pending ?? null,
        };
      } catch (e) {
        return {
          error: (e as Error).message,
          code: getApiErrorCode(e),
          fieldErrors: getApiFieldErrors(e),
        };
      }
    },
    [apply],
  );
  const signInWithPassword = useCallback(
    (email: string, password: string, remember = false) =>
      authenticate("login", { email, password, remember }),
    [authenticate],
  );
  // Registration never authenticates the customer. They must verify first.
  const signUpWithPassword = useCallback(
    async (
      email: string,
      password: string,
      name?: string,
      confirmPassword?: string,
    ) => {
      try {
        const result = await api.post<{ verification_email_sent: boolean }>(
          "auth/register",
          {
            name: name || email.split("@")[0],
            email,
            password,
            password_confirmation: confirmPassword ?? password,
          },
        );
        return {
          success: true,
          verificationEmailSent: result.verification_email_sent,
        };
      } catch (e) {
        return {
          error: (e as Error).message,
          fieldErrors: getApiFieldErrors(e),
        };
      }
    },
    [],
  );
  const signOut = useCallback(async () => {
    await api.post("auth/logout");
    apply(null);
    setFavorites([]);
    setCopyHistory([]);
    location.assign("/");
  }, [apply]);
  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      await api.put("profile", {
        name: patch.name ?? user.name,
        email: patch.email ?? user.email,
        business_name: patch.businessName ?? user.businessName,
      });
      await reloadAccount();
    },
    [user, reloadAccount],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      serverManagedPlans: true,
      isLoadingData: isLoadingData || loadingCategories,
      catalogLoading: isLoadingData,
      catalogError,
      authLoading,
      account,
      reloadAccount,
      prompts: publicPrompts,
      categories,
      catalogTags,
      users,
      favorites,
      copyHistory,
      totalCopiedCount,
      freeCopies,
      maxFreeCopies: FREE_COPIES_LIMIT,
      user,
      searchQuery,
      setSearchQuery,
      copiedId,
      copyPrompt,
      toggleFavorite,
      refreshData,
      refreshCategories,
      refreshUserActivity,
      upgradeToPro,
      downgradeToFree,
      resetDailyCopies,
      signIn,
      signInWithGoogle,
      signInWithPassword,
      signUpWithPassword,
      signOut,
      updateProfile,
      showToast,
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
      categoriesError: categoriesError ?? catalogError,
      retryCategories: async () => { await Promise.all([refreshCategories(), refreshData()]); },
    }),
    [
      isLoadingData,
      authLoading,
      account,
      reloadAccount,
      publicPrompts,
      catalogError,
      loadingCategories,
      categories,
      catalogTags,
      users,
      favorites,
      copyHistory,
      totalCopiedCount,
      freeCopies,
      user,
      searchQuery,
      copiedId,
      copyPrompt,
      toggleFavorite,
      refreshData,
      refreshCategories,
      refreshUserActivity,
      upgradeToPro,
      downgradeToFree,
      resetDailyCopies,
      signIn,
      signInWithGoogle,
      signInWithPassword,
      signUpWithPassword,
      signOut,
      updateProfile,
      showToast,
      pricingModalOpen,
      setPricingModalOpen,
      outOfCopiesReason,
      feedbackModalOpen,
      tutorialModalOpen,
      docsModalOpen,
      favoritesModalOpen,
      categoriesError,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {/* Global Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            role={toast.type === "error" ? "alert" : "status"}
            aria-live={toast.type === "error" ? "assertive" : "polite"}
            className="fixed bottom-5 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#E4E4E7] bg-[#09090B] px-4 py-2 text-[12.5px] font-medium text-white shadow-lg"
          >
            {toast.type === "error" ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
            ) : toast.type === "info" ? (
              <Info className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
