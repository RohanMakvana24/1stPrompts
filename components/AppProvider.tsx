'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  CATEGORIES,
  FREE_COPIES_LIMIT,
  INITIAL_COPY_HISTORY,
  MOCK_ADMIN_USERS,
  PROMPTS,
  getTodayIST,
} from '@/lib/data';
import {
  getIstDayStartIso,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import {
  mapCategoryRow,
  mapCopyLogRow,
  mapProfileToAdminUser,
  mapPromptRow,
  normalizeRpcCopyResult,
} from '@/lib/supabase-data';
import type {
  AdminUserRecord,
  Category,
  CopyHistoryEntry,
  PlanTier,
  Prompt,
  UserProfile,
} from '@/lib/types';

interface AppContextValue {
  isSupabaseReady: boolean;
  isLoadingData: boolean;
  authLoading: boolean;
  prompts: Prompt[];
  categories: Category[];
  users: AdminUserRecord[];
  favorites: string[];
  copyHistory: CopyHistoryEntry[];
  totalCopiedCount: number;
  freeCopies: number;
  maxFreeCopies: number;
  user: UserProfile;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  copiedId: string | null;
  copyPrompt: (prompt: Prompt) => Promise<boolean>;
  copyRawText: (
    text: string,
    label: string,
    meta?: Partial<CopyHistoryEntry>
  ) => boolean;
  toggleFavorite: (id: string) => Promise<void>;
  addPrompt: (prompt: Prompt) => Promise<{ ok: boolean; error?: string }>;
  updatePrompt: (prompt: Prompt) => Promise<{ ok: boolean; error?: string }>;
  deletePrompt: (id: string) => Promise<void>;
  togglePromptTrending: (prompt: Prompt) => Promise<void>;
  togglePromptPremium: (prompt: Prompt) => Promise<void>;
  refreshData: () => Promise<void>;
  refreshUserActivity: () => Promise<void>;
  upgradeToPro: () => Promise<void>;
  downgradeToFree: () => Promise<void>;
  resetDailyCopies: () => void;
  signIn: (profile: Partial<UserProfile>) => void;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithPassword: (
    email: string,
    password: string
  ) => Promise<{ error?: string }>;
  signUpWithPassword: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  showToast: (message: string) => void;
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

const STORAGE_KEYS = {
  prompts: '1stprompt_prompts_v3',
  favorites: '1stprompt_favorites_v3',
  history: '1stprompt_history_v3',
  copies: '1stprompt_free_copies_v3',
  resetDate: '1stprompt_reset_date_v3',
  user: '1stprompt_user_v3',
};

const GUEST_USER: UserProfile = {
  name: 'Guest',
  email: '',
  businessName: '',
  avatar_url: null,
  initials: 'IN',
  role: 'user',
  plan: 'free',
  isSignedIn: false,
};

const FALLBACK_PREVIEW_USER: UserProfile = {
  name: 'Aarav Kulkarni',
  email: 'aarav@royalthreads.in',
  businessName: 'Royal Threads Boutique',
  avatar_url: null,
  initials: 'AK',
  role: 'user',
  plan: 'free',
  isSignedIn: true,
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [prompts, setPrompts] = useState<Prompt[]>(
    isSupabaseConfigured ? [] : PROMPTS
  );
  const [categories, setCategories] = useState<Category[]>(
    isSupabaseConfigured ? [] : CATEGORIES
  );
  const [users, setUsers] = useState<AdminUserRecord[]>(
    isSupabaseConfigured ? [] : MOCK_ADMIN_USERS
  );
  const [favorites, setFavorites] = useState<string[]>(
    isSupabaseConfigured ? [] : ['prm-001', 'prm-003']
  );
  const [copyHistory, setCopyHistory] = useState<CopyHistoryEntry[]>(
    isSupabaseConfigured ? [] : INITIAL_COPY_HISTORY
  );
  const [totalCopiedCount, setTotalCopiedCount] = useState<number>(
    isSupabaseConfigured ? 0 : INITIAL_COPY_HISTORY.length
  );
  const [freeCopies, setFreeCopies] = useState<number>(FREE_COPIES_LIMIT);
  const [user, setUser] = useState<UserProfile>(
    isSupabaseConfigured ? GUEST_USER : FALLBACK_PREVIEW_USER
  );
  const [isLoadingData, setIsLoadingData] = useState<boolean>(
    isSupabaseConfigured
  );
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [pricingModalOpen, setPricingOpenState] = useState(false);
  const [outOfCopiesReason, setOutOfCopiesReason] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [tutorialModalOpen, setTutorialModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [favoritesModalOpen, setFavoritesModalOpen] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const setPricingModalOpen = useCallback(
    (open: boolean, outOfCopies = false) => {
      setOutOfCopiesReason(outOfCopies);
      setPricingOpenState(open);
    },
    []
  );

  const persist = useCallback((key: string, value: unknown) => {
    try {
      window.localStorage.setItem(
        key,
        typeof value === 'string' ? value : JSON.stringify(value)
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const writeToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }, []);

  // Load user's profile, favorites, and IST copy logs from Supabase
  const loadSupabaseUserContext = useCallback(
    async (userId: string, fallbackEmail: string, fallbackMetaName?: string, fallbackAvatar?: string | null) => {
      if (!supabase) return;

      try {
        const [{ data: profile }, { data: favRows }, { data: logRows }, { count: todayCount }, { count: totalCount }] =
          await Promise.all([
            supabase
              .from('profiles')
              .select('id, role, plan, full_name, avatar_url, email')
              .eq('id', userId)
              .maybeSingle(),
            supabase
              .from('favorites')
              .select('prompt_id')
              .eq('user_id', userId),
            supabase
              .from('copy_logs')
              .select(
                'id, prompt_id, copied_at, prompts(id, title, slug, aspect_ratio, prompt_text, categories(name))'
              )
              .eq('user_id', userId)
              .order('copied_at', { ascending: false })
              .limit(30),
            supabase
              .from('copy_logs')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', userId)
              .gte('copied_at', getIstDayStartIso()),
            supabase
              .from('copy_logs')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', userId),
          ]);

        const displayName =
          profile?.full_name ||
          fallbackMetaName ||
          fallbackEmail.split('@')[0] ||
          'User';
        const role = profile?.role === 'admin' ? 'admin' : 'user';
        const plan: PlanTier = profile?.plan === 'pro' ? 'pro' : 'free';

        setUser({
          id: userId,
          name: displayName,
          email: profile?.email || fallbackEmail,
          businessName: '',
          avatar_url: profile?.avatar_url || fallbackAvatar || null,
          initials: computeInitials(displayName),
          role,
          plan,
          isSignedIn: true,
        });

        setFavorites(
          Array.isArray(favRows)
            ? favRows.map((r) => String(r.prompt_id))
            : []
        );

        const mappedHistory = Array.isArray(logRows)
          ? logRows.map((r) => mapCopyLogRow(r as unknown as Record<string, unknown>))
          : [];
        setCopyHistory(mappedHistory);
        setTotalCopiedCount(
          typeof totalCount === 'number' ? totalCount : mappedHistory.length
        );

        const usedToday = typeof todayCount === 'number' ? todayCount : 0;
        setFreeCopies(Math.max(0, FREE_COPIES_LIMIT - usedToday));

        // Fetch users list if admin
        if (role === 'admin') {
          const { data: allProfiles } = await supabase
            .from('profiles')
            .select('id, full_name, email, role, plan, created_at')
            .order('created_at', { ascending: false });
          if (Array.isArray(allProfiles)) {
            setUsers(
              allProfiles.map((p) =>
                mapProfileToAdminUser(p as Record<string, unknown>)
              )
            );
          }
        } else {
          setUsers([]);
        }
      } catch {
        // Keep safe state on transient network error
      }
    },
    []
  );

  // Fetch public catalog (categories + prompts) from Supabase
  const refreshData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setIsLoadingData(true);
    try {
      const [{ data: catRows, error: catErr }, { data: promptRows, error: prmErr }] =
        await Promise.all([
          supabase
            .from('categories')
            .select('*')
            .order('sort_order', { ascending: true }),
          supabase
            .from('prompts')
            .select('*, categories(id, name, slug)')
            .order('copy_count', { ascending: false }),
        ]);

      const mappedPrompts =
        !prmErr && Array.isArray(promptRows)
          ? promptRows.map((r) => mapPromptRow(r as Record<string, unknown>))
          : null;

      if (mappedPrompts !== null) {
        setPrompts(mappedPrompts);
      }

      if (!catErr && Array.isArray(catRows)) {
        const countBySlug = new Map<string, number>();
        if (mappedPrompts) {
          for (const p of mappedPrompts) {
            countBySlug.set(
              p.category_slug,
              (countBySlug.get(p.category_slug) ?? 0) + 1
            );
          }
        }
        const mappedCats = catRows.map((r) => {
          const cat = mapCategoryRow(r as Record<string, unknown>);
          return {
            ...cat,
            prompt_count: countBySlug.get(cat.slug) ?? cat.prompt_count,
          };
        });
        const hasAll = mappedCats.some((c) => c.slug === 'all');
        setCategories(
          hasAll
            ? mappedCats
            : [
                {
                  id: 'cat-home',
                  name: 'Home',
                  slug: 'all',
                  icon: 'home',
                  description: 'All curated prompt templates',
                  prompt_count: mappedPrompts ? mappedPrompts.length : 0,
                  sort_order: 0,
                },
                ...mappedCats,
              ]
        );
      }
    } catch {
      // Fallback smoothly without crashing preview
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  const refreshUserActivity = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !user.id) return;
    await loadSupabaseUserContext(
      user.id,
      user.email,
      user.name,
      user.avatar_url
    );
  }, [loadSupabaseUserContext, user.avatar_url, user.email, user.id, user.name]);

  // Initial hydration: Supabase when configured, else localStorage preview fallback
  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      let mounted = true;
      queueMicrotask(() => {
        if (mounted) void refreshData();
      });

      supabase.auth
        .getSession()
        .then(async ({ data: { session } }) => {
          if (!mounted) return;
          if (session?.user) {
            await loadSupabaseUserContext(
              session.user.id,
              session.user.email ?? '',
              session.user.user_metadata?.full_name ||
                session.user.user_metadata?.name,
              session.user.user_metadata?.avatar_url ||
                session.user.user_metadata?.picture
            );
          } else {
            setUser(GUEST_USER);
            setFavorites([]);
            setCopyHistory([]);
            setTotalCopiedCount(0);
            setFreeCopies(FREE_COPIES_LIMIT);
          }
          if (mounted) setAuthLoading(false);
        })
        .catch(() => {
          if (mounted) setAuthLoading(false);
        });

      const { data: listener } = supabase.auth.onAuthStateChange(
        async (_event, session) => {
          if (!mounted) return;
          if (session?.user) {
            await loadSupabaseUserContext(
              session.user.id,
              session.user.email ?? '',
              session.user.user_metadata?.full_name ||
                session.user.user_metadata?.name,
              session.user.user_metadata?.avatar_url ||
                session.user.user_metadata?.picture
            );
          } else {
            setUser(GUEST_USER);
            setUsers([]);
            setFavorites([]);
            setCopyHistory([]);
            setTotalCopiedCount(0);
            setFreeCopies(FREE_COPIES_LIMIT);
          }
        }
      );

      return () => {
        mounted = false;
        listener.subscription.unsubscribe();
      };
    }

    // Fallback preview hydration (no Supabase keys set yet)
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const storedPrompts = window.localStorage.getItem(STORAGE_KEYS.prompts);
        if (storedPrompts) {
          const parsed = JSON.parse(storedPrompts);
          if (Array.isArray(parsed) && parsed.length > 0) setPrompts(parsed);
        }
        const storedFavs = window.localStorage.getItem(STORAGE_KEYS.favorites);
        if (storedFavs) {
          const parsed = JSON.parse(storedFavs);
          if (Array.isArray(parsed)) setFavorites(parsed);
        }
        const storedHistory = window.localStorage.getItem(STORAGE_KEYS.history);
        if (storedHistory) {
          const parsed = JSON.parse(storedHistory);
          if (Array.isArray(parsed)) {
            setCopyHistory(parsed);
            setTotalCopiedCount(parsed.length);
          }
        }
        const storedUser = window.localStorage.getItem(STORAGE_KEYS.user);
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          if (parsed && typeof parsed.email === 'string') setUser(parsed);
        }
        const today = getTodayIST();
        const savedDate = window.localStorage.getItem(STORAGE_KEYS.resetDate);
        if (savedDate !== today) {
          window.localStorage.setItem(STORAGE_KEYS.resetDate, today);
          window.localStorage.setItem(
            STORAGE_KEYS.copies,
            String(FREE_COPIES_LIMIT)
          );
          setFreeCopies(FREE_COPIES_LIMIT);
        } else {
          const savedCopies = window.localStorage.getItem(STORAGE_KEYS.copies);
          if (savedCopies !== null) {
            const parsed = Number(savedCopies);
            if (!Number.isNaN(parsed) && parsed >= 0) setFreeCopies(parsed);
          }
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, [loadSupabaseUserContext, refreshData]);

  // Copy raw prompt text (uses local daily tracking if fallback)
  const copyRawText = useCallback(
    (
      text: string,
      label: string,
      meta?: Partial<CopyHistoryEntry>
    ): boolean => {
      if (isSupabaseConfigured && !user.isSignedIn) {
        showToast('Please sign in to copy prompts');
        router.push('/login');
        return false;
      }

      if (user.plan !== 'pro' && freeCopies <= 0) {
        setPricingModalOpen(true, true);
        return false;
      }

      void writeToClipboard(text);
      let toastMsg = `${label} copied!`;

      if (user.plan !== 'pro') {
        const remaining = Math.max(0, freeCopies - 1);
        setFreeCopies(remaining);
        if (!isSupabaseConfigured) {
          persist(STORAGE_KEYS.copies, String(remaining));
          persist(STORAGE_KEYS.resetDate, getTodayIST());
        }
        toastMsg =
          remaining > 0
            ? `${label} copied · ${remaining} free ${
                remaining === 1 ? 'copy' : 'copies'
              } left today`
            : `${label} copied · Daily free copies used`;
      }

      const entry: CopyHistoryEntry = {
        id: `hist-${Date.now()}`,
        promptId: meta?.promptId ?? 'prompt',
        promptSlug: meta?.promptSlug ?? '',
        promptTitle: meta?.promptTitle ?? label,
        category: meta?.category ?? 'Marketplace',
        aspectRatio: meta?.aspectRatio ?? '1:1',
        copiedAt: new Date().toISOString(),
        promptText: text,
        source: 'library',
      };
      setCopyHistory((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.history, next);
        return next;
      });
      setTotalCopiedCount((c) => c + 1);
      showToast(toastMsg);
      return true;
    },
    [
      freeCopies,
      persist,
      router,
      setPricingModalOpen,
      showToast,
      user.isSignedIn,
      user.plan,
      writeToClipboard,
    ]
  );

  // Secure prompt copy using Supabase RPC `copy_prompt_secure`
  const copyPrompt = useCallback(
    async (prompt: Prompt): Promise<boolean> => {
      const isSampleFallbackId = prompt.id.startsWith('prm-');
      if (isSupabaseConfigured && supabase && !isSampleFallbackId) {
        try {
          const { data, error } = await supabase.rpc('copy_prompt_secure', {
            p_prompt_id: prompt.id,
          });

          if (error) {
            const msg = error.message.toUpperCase();
            if (msg.includes('LOGIN_REQUIRED')) {
              showToast('Please sign in to copy prompts');
              router.push('/login');
              return false;
            }
            if (
              msg.includes('UPGRADE_REQUIRED') ||
              msg.includes('DAILY_LIMIT_REACHED')
            ) {
              setPricingModalOpen(true, true);
              return false;
            }
            showToast(error.message || 'Unable to copy prompt right now');
            return false;
          }

          const res = normalizeRpcCopyResult(data);
          if (!res.success) {
            const code = res.error || res.code || '';
            if (code === 'LOGIN_REQUIRED') {
              showToast('Please sign in to copy prompts');
              router.push('/login');
              return false;
            }
            if (
              code === 'UPGRADE_REQUIRED' ||
              code === 'DAILY_LIMIT_REACHED'
            ) {
              setPricingModalOpen(true, true);
              return false;
            }
            showToast(res.message || 'Unable to copy prompt');
            return false;
          }

          const textToCopy = res.prompt_text || prompt.prompt_text;
          await writeToClipboard(textToCopy);
          setCopiedId(prompt.id);

          if (typeof res.remaining_copies === 'number') {
            setFreeCopies(res.remaining_copies);
          } else if (user.plan !== 'pro') {
            setFreeCopies((prev) => Math.max(0, prev - 1));
          }

          setPrompts((prev) =>
            prev.map((item) =>
              item.id === prompt.id
                ? {
                    ...item,
                    copy_count:
                      typeof res.copy_count === 'number'
                        ? res.copy_count
                        : item.copy_count + 1,
                  }
                : item
            )
          );

          showToast(
            typeof res.remaining_copies === 'number' && user.plan !== 'pro'
              ? `Copied! ${res.remaining_copies} free ${
                  res.remaining_copies === 1 ? 'copy' : 'copies'
                } left today`
              : 'Copied!'
          );

          void refreshUserActivity();
          setTimeout(() => {
            setCopiedId((current) => (current === prompt.id ? null : current));
          }, 1800);
          return true;
        } catch {
          showToast('Network error while copying prompt');
          return false;
        }
      }

      // Fallback preview copy when Supabase keys aren't set yet
      const ok = copyRawText(prompt.prompt_text, 'Prompt', {
        promptId: prompt.id,
        promptSlug: prompt.slug,
        promptTitle: prompt.title,
        category: prompt.category,
        aspectRatio: prompt.aspect_ratio,
        source: 'library',
      });
      if (!ok) return false;

      setCopiedId(prompt.id);
      setPrompts((prev) => {
        const next = prev.map((item) =>
          item.id === prompt.id
            ? { ...item, copy_count: item.copy_count + 1 }
            : item
        );
        persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      setTimeout(() => {
        setCopiedId((current) => (current === prompt.id ? null : current));
      }, 1800);
      return true;
    },
    [
      copyRawText,
      persist,
      refreshUserActivity,
      router,
      setPricingModalOpen,
      showToast,
      user.plan,
      writeToClipboard,
    ]
  );

  // Favorites toggle backed by `public.favorites`
  const toggleFavorite = useCallback(
    async (id: string) => {
      const exists = favorites.includes(id);

      const isSampleFallbackId = id.startsWith('prm-');
      if (isSupabaseConfigured && supabase && !isSampleFallbackId) {
        if (!user.isSignedIn || !user.id) {
          showToast('Sign in to save favorites');
          router.push('/login');
          return;
        }

        // Optimistic update
        setFavorites((prev) =>
          exists ? prev.filter((item) => item !== id) : [...prev, id]
        );

        const { error } = exists
          ? await supabase
              .from('favorites')
              .delete()
              .eq('user_id', user.id)
              .eq('prompt_id', id)
          : await supabase
              .from('favorites')
              .insert({ user_id: user.id, prompt_id: id });

        if (error) {
          // Revert on failure
          setFavorites((prev) =>
            exists ? [...prev, id] : prev.filter((item) => item !== id)
          );
          showToast('Could not update favorite');
          return;
        }
        showToast(exists ? 'Removed from favorites' : 'Saved to favorites');
        return;
      }

      setFavorites((prev) => {
        const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
        persist(STORAGE_KEYS.favorites, next);
        showToast(exists ? 'Removed from favorites' : 'Saved to favorites');
        return next;
      });
    },
    [favorites, persist, router, showToast, user.id, user.isSignedIn]
  );

  // Admin Prompt CRUD
  const addPrompt = useCallback(
    async (prompt: Prompt): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase
          .from('prompts')
          .insert({
            title: prompt.title,
            slug: prompt.slug,
            description: prompt.description || null,
            category_id: prompt.category_id || null,
            style: prompt.style,
            aspect_ratio: prompt.aspect_ratio,
            is_premium: prompt.is_premium,
            is_trending: prompt.is_trending,
            image_url: prompt.image_url,
            prompt_text: prompt.prompt_text,
          })
          .select('*, categories(id, name, slug)')
          .single();

        if (error) {
          showToast(error.message || 'Failed to save prompt');
          return { ok: false, error: error.message };
        }

        const mapped = mapPromptRow(data as Record<string, unknown>);
        setPrompts((prev) => [mapped, ...prev]);
        showToast(`Published "${mapped.title}"`);
        return { ok: true };
      }

      setPrompts((prev) => {
        const next = [prompt, ...prev];
        persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      showToast(`Added "${prompt.title}" to marketplace`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const updatePrompt = useCallback(
    async (updated: Prompt): Promise<{ ok: boolean; error?: string }> => {
      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase
          .from('prompts')
          .update({
            title: updated.title,
            description: updated.description || null,
            category_id: updated.category_id || null,
            style: updated.style,
            aspect_ratio: updated.aspect_ratio,
            is_premium: updated.is_premium,
            is_trending: updated.is_trending,
            image_url: updated.image_url,
            prompt_text: updated.prompt_text,
          })
          .eq('id', updated.id)
          .select('*, categories(id, name, slug)')
          .single();

        if (error) {
          showToast(error.message || 'Failed to update prompt');
          return { ok: false, error: error.message };
        }

        const mapped = mapPromptRow(data as Record<string, unknown>);
        setPrompts((prev) =>
          prev.map((item) => (item.id === mapped.id ? mapped : item))
        );
        showToast(`Updated "${mapped.title}"`);
        return { ok: true };
      }

      setPrompts((prev) => {
        const next = prev.map((item) =>
          item.id === updated.id ? updated : item
        );
        persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      showToast(`Updated "${updated.title}"`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const deletePrompt = useCallback(
    async (id: string) => {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('prompts').delete().eq('id', id);
        if (error) {
          showToast(error.message || 'Failed to delete prompt');
          return;
        }
      }

      setPrompts((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      setFavorites((prev) => {
        const next = prev.filter((fid) => fid !== id);
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.favorites, next);
        return next;
      });
      showToast('Prompt deleted');
    },
    [persist, showToast]
  );

  const togglePromptTrending = useCallback(
    async (prompt: Prompt) => {
      const nextValue = !prompt.is_trending;
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase
          .from('prompts')
          .update({ is_trending: nextValue })
          .eq('id', prompt.id);
        if (error) {
          showToast(error.message || 'Could not update trending status');
          return;
        }
      }
      setPrompts((prev) => {
        const next = prev.map((item) =>
          item.id === prompt.id ? { ...item, is_trending: nextValue } : item
        );
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      showToast(
        nextValue ? 'Marked as Trending' : 'Removed from Trending'
      );
    },
    [persist, showToast]
  );

  const togglePromptPremium = useCallback(
    async (prompt: Prompt) => {
      const nextValue = !prompt.is_premium;
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase
          .from('prompts')
          .update({ is_premium: nextValue })
          .eq('id', prompt.id);
        if (error) {
          showToast(error.message || 'Could not update access tier');
          return;
        }
      }
      setPrompts((prev) => {
        const next = prev.map((item) =>
          item.id === prompt.id ? { ...item, is_premium: nextValue } : item
        );
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.prompts, next);
        return next;
      });
      showToast(nextValue ? 'Set to Premium (Pro)' : 'Set to Free');
    },
    [persist, showToast]
  );

  // Plans
  const upgradeToPro = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      if (!user.isSignedIn || !user.id) {
        showToast('Please sign in to upgrade to Pro');
        router.push('/login');
        return;
      }
      const { error } = await supabase
        .from('profiles')
        .update({ plan: 'pro' })
        .eq('id', user.id);
      if (error) {
        showToast(
          error.message ||
            'Upgrade requires payment confirmation on the server.'
        );
        return;
      }
    }
    setUser((prev) => {
      const next = { ...prev, plan: 'pro' as PlanTier };
      if (!isSupabaseConfigured) persist(STORAGE_KEYS.user, next);
      return next;
    });
    showToast('Welcome to 1stPrompt Pro — unlimited copies unlocked');
  }, [persist, router, showToast, user.id, user.isSignedIn]);

  const downgradeToFree = useCallback(async () => {
    if (isSupabaseConfigured && supabase && user.id) {
      const { error } = await supabase
        .from('profiles')
        .update({ plan: 'free' })
        .eq('id', user.id);
      if (error) {
        showToast(error.message || 'Could not update plan right now');
        return;
      }
    }
    setUser((prev) => {
      const next = { ...prev, plan: 'free' as PlanTier };
      if (!isSupabaseConfigured) persist(STORAGE_KEYS.user, next);
      return next;
    });
    showToast('Switched to Free Starter plan');
  }, [persist, showToast, user.id]);

  const resetDailyCopies = useCallback(() => {
    setFreeCopies(FREE_COPIES_LIMIT);
    if (!isSupabaseConfigured) {
      persist(STORAGE_KEYS.copies, String(FREE_COPIES_LIMIT));
      persist(STORAGE_KEYS.resetDate, getTodayIST());
    }
    showToast('2 daily free copies restored');
  }, [persist, showToast]);

  // Auth methods
  const signIn = useCallback(
    (profile: Partial<UserProfile>) => {
      setUser((prev) => {
        const name = profile.name?.trim() || prev.name;
        const email = profile.email ?? prev.email;
        const role =
          profile.role ??
          (email.toLowerCase().includes('admin') ? 'admin' : 'user');
        const next: UserProfile = {
          ...prev,
          ...profile,
          name,
          email,
          role,
          initials: computeInitials(name),
          isSignedIn: true,
        };
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.user, next);
        return next;
      });
      showToast('Signed in to 1stPrompt');
    },
    [persist, showToast]
  );

  const signInWithGoogle = useCallback(async (): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured || !supabase) {
      signIn({
        name: 'Aarav Kulkarni',
        email: 'aarav@royalthreads.in',
        businessName: 'Royal Threads Boutique',
        role: 'user',
      });
      return {};
    }

    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });

    if (error) {
      return { error: error.message };
    }
    return {};
  }, [signIn]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      if (!isSupabaseConfigured || !supabase) {
        signIn({
          name: email.split('@')[0].replace(/[._-]/g, ' '),
          email: email.trim(),
        });
        return {};
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { error: error.message };
      showToast('Signed in to 1stPrompt');
      return {};
    },
    [showToast, signIn]
  );

  const signUpWithPassword = useCallback(
    async (
      email: string,
      password: string,
      fullName?: string
    ): Promise<{ error?: string; needsConfirmation?: boolean }> => {
      if (!isSupabaseConfigured || !supabase) {
        signIn({
          name: fullName?.trim() || email.split('@')[0].replace(/[._-]/g, ' '),
          email: email.trim(),
        });
        return {};
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName?.trim() || '',
          },
        },
      });
      if (error) return { error: error.message };
      if (!data.session) {
        return { needsConfirmation: true };
      }
      showToast('Account created and signed in');
      return {};
    },
    [showToast, signIn]
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      setUser(GUEST_USER);
      setUsers([]);
      setFavorites([]);
      setCopyHistory([]);
      setTotalCopiedCount(0);
      setFreeCopies(FREE_COPIES_LIMIT);
    } else {
      setUser((prev) => {
        const next = { ...prev, isSignedIn: false };
        persist(STORAGE_KEYS.user, next);
        return next;
      });
    }
    showToast('Signed out');
  }, [persist, showToast]);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (isSupabaseConfigured && supabase && user.id) {
        const { error } = await supabase
          .from('profiles')
          .update({
            full_name: (patch.name ?? user.name).trim(),
          })
          .eq('id', user.id);
        if (error) {
          showToast(error.message || 'Could not save profile');
          return;
        }
      }
      setUser((prev) => {
        const name = patch.name?.trim() || prev.name;
        const next: UserProfile = {
          ...prev,
          ...patch,
          name,
          initials: computeInitials(name),
        };
        if (!isSupabaseConfigured) persist(STORAGE_KEYS.user, next);
        return next;
      });
      showToast('Profile settings saved');
    },
    [persist, showToast, user.id, user.name]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      isSupabaseReady: isSupabaseConfigured,
      isLoadingData,
      authLoading,
      prompts,
      categories,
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
      copyRawText,
      toggleFavorite,
      addPrompt,
      updatePrompt,
      deletePrompt,
      togglePromptTrending,
      togglePromptPremium,
      refreshData,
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
    }),
    [
      isLoadingData,
      authLoading,
      prompts,
      categories,
      users,
      favorites,
      copyHistory,
      totalCopiedCount,
      freeCopies,
      user,
      searchQuery,
      copiedId,
      copyPrompt,
      copyRawText,
      toggleFavorite,
      addPrompt,
      updatePrompt,
      deletePrompt,
      togglePromptTrending,
      togglePromptPremium,
      refreshData,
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
    ]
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
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#E4E4E7] bg-[#09090B] px-4 py-2 text-[12.5px] font-medium text-white shadow-lg"
          >
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
