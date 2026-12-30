'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Flame,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Lock,
  Pencil,
  PlusCircle,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  DESIGN_STYLES,
  formatCopyCount,
  slugify,
} from '@/lib/data';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Prompt, PromptAspectRatio } from '@/lib/types';
import { useApp } from '@/components/AppProvider';

type AdminTab = 'dashboard' | 'prompts' | 'add' | 'categories' | 'users';

export default function AdminPage() {
  const {
    user,
    authLoading,
    isLoadingData,
    prompts,
    categories,
    users,
    addPrompt,
    updatePrompt,
    deletePrompt,
    togglePromptTrending,
    togglePromptPremium,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const displayCategories = useMemo(
    () =>
      categories.filter(
        (c) => !['all', 'trending', 'latest', 'premium'].includes(c.slug)
      ),
    [categories]
  );

  // Add / Edit form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>(
    displayCategories[0]?.id ?? ''
  );
  const [style, setStyle] = useState<string>(DESIGN_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState<PromptAspectRatio>('1:1');
  const [isPremium, setIsPremium] = useState(false);
  const [isTrending, setIsTrending] = useState(true);
  const [promptText, setPromptText] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveCategoryId = displayCategories.some((c) => c.id === categoryId)
    ? categoryId
    : (displayCategories[0]?.id ?? '');

  const totalCopies = useMemo(
    () => prompts.reduce((sum, p) => sum + p.copy_count, 0),
    [prompts]
  );

  const activeProUsers = useMemo(
    () => users.filter((u) => u.plan === 'pro').length,
    [users]
  );

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ElementType;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'prompts', label: 'All Prompts', icon: ListChecks },
    { id: 'add', label: 'Add New Prompt', icon: PlusCircle },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    { id: 'users', label: 'Users', icon: Users },
  ];

  // Role gate: only profile.role === 'admin' can access /admin
  if (authLoading) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-16 text-center text-[14px] text-[#71717A] sm:px-6">
        Checking permissions...
      </main>
    );
  }

  if (!user.isSignedIn || user.role !== 'admin') {
    return (
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
        <div className="w-full rounded-2xl border border-[#E4E4E7] bg-white p-8">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#0038FF]">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-[20px] font-bold tracking-tight text-[#09090B]">
            Admin access required
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#71717A]">
            Only accounts with <code className="font-mono text-[#09090B]">role = admin</code>{' '}
            in <code className="font-mono text-[#09090B]">public.profiles</code>{' '}
            can access marketplace management.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              href={user.isSignedIn ? '/' : '/login'}
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#0038FF] text-[13px] font-semibold text-white hover:bg-[#002AD1]"
            >
              {user.isSignedIn ? 'Back to Homepage' : 'Sign In as Admin'}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const handleFileSelected = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Image must be under 5 MB.');
      return;
    }
    setFormError('');
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategoryId(displayCategories[0]?.id ?? '');
    setStyle(DESIGN_STYLES[0]);
    setAspectRatio('1:1');
    setIsPremium(false);
    setIsTrending(true);
    setPromptText('');
    setPreviewUrl('');
    setSelectedFile(null);
    setFormError('');
  };

  const handleStartEdit = (prompt: Prompt) => {
    setEditingId(prompt.id);
    setTitle(prompt.title);
    setDescription(prompt.description ?? '');
    const matchedCat =
      displayCategories.find((c) => c.id === prompt.category_id) ||
      displayCategories.find((c) => c.slug === prompt.category_slug) ||
      displayCategories[0];
    setCategoryId(matchedCat?.id ?? '');
    setStyle(prompt.style);
    setAspectRatio(prompt.aspect_ratio);
    setIsPremium(prompt.is_premium);
    setIsTrending(prompt.is_trending);
    setPromptText(prompt.prompt_text);
    setPreviewUrl(prompt.image_url);
    setSelectedFile(null);
    setFormError('');
    setTab('add');
  };

  const handleSavePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !promptText.trim()) {
      setFormError('Please enter both a prompt title and full prompt text.');
      return;
    }

    setFormError('');
    setSaving(true);

    try {
      let finalImageUrl = previewUrl || '/images/fashion-sale.jpg';

      // Upload image to Supabase Storage bucket `prompt-images` when a file is selected
      if (isSupabaseConfigured && supabase && selectedFile) {
        setUploadingImage(true);
        const ext =
          selectedFile.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') ||
          'jpg';
        const filePath = `prompts/${slugify(title) || 'creative'}-${Date.now()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('prompt-images')
          .upload(filePath, selectedFile, {
            cacheControl: '3600',
            upsert: false,
          });

        setUploadingImage(false);

        if (uploadError) {
          setFormError(
            `Image upload failed: ${uploadError.message}. Make sure the public bucket "prompt-images" exists in Supabase Storage with upload policies for admins.`
          );
          setSaving(false);
          return;
        }

        const { data: publicData } = supabase.storage
          .from('prompt-images')
          .getPublicUrl(filePath);
        finalImageUrl = publicData.publicUrl;
        showToast('Preview image uploaded to Supabase Storage');
      }

      const selectedCategory =
        displayCategories.find((c) => c.id === effectiveCategoryId) ||
        displayCategories[0];

      const cleanDescription =
        description.trim() ||
        `Custom ${style.toLowerCase()} template created for ${(selectedCategory?.name ?? 'business').toLowerCase()} campaigns.`;

      if (editingId) {
        const existing = prompts.find((p) => p.id === editingId);
        if (existing) {
          const result = await updatePrompt({
            ...existing,
            title: title.trim(),
            description: cleanDescription,
            category: selectedCategory?.name ?? existing.category,
            category_id: selectedCategory?.id ?? existing.category_id,
            category_slug: selectedCategory?.slug ?? existing.category_slug,
            style,
            aspect_ratio: aspectRatio,
            is_premium: isPremium,
            is_trending: isTrending,
            prompt_text: promptText.trim(),
            image_url: finalImageUrl,
            overlay_variant:
              selectedFile || finalImageUrl !== existing.image_url
                ? 'custom-photo'
                : existing.overlay_variant,
          });
          if (!result.ok) {
            setFormError(result.error || 'Could not update prompt.');
            setSaving(false);
            return;
          }
        }
      } else {
        const newPrompt: Prompt = {
          id: `prm-${Date.now()}`,
          title: title.trim(),
          slug: `${slugify(title)}-${Date.now().toString().slice(-4)}`,
          category: selectedCategory?.name ?? 'General',
          category_id: selectedCategory?.id ?? null,
          category_slug: selectedCategory?.slug ?? 'general',
          style,
          aspect_ratio: aspectRatio,
          is_premium: isPremium,
          is_trending: isTrending,
          copy_count: 0,
          image_url: finalImageUrl,
          description: cleanDescription,
          prompt_text: promptText.trim(),
          frame_bg: '#F4F4F5',
          overlay_variant: 'custom-photo',
          overlay_eyebrow: (selectedCategory?.name ?? 'TEMPLATE').toUpperCase(),
          overlay_headline: title.trim(),
          overlay_subline: style,
          overlay_cta: 'SHOP NOW',
          created_at: new Date().toISOString(),
        };
        const result = await addPrompt(newPrompt);
        if (!result.ok) {
          setFormError(result.error || 'Could not save prompt.');
          setSaving(false);
          return;
        }
      }

      resetForm();
      setTab('prompts');
    } finally {
      setUploadingImage(false);
      setSaving(false);
    }
  };

  const promptsTable = isLoadingData ? (
    <div className="space-y-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg bg-[#F4F4F5]" />
      ))}
    </div>
  ) : prompts.length === 0 ? (
    <div className="rounded-xl border border-dashed border-[#E4E4E7] bg-[#FAFAFA] p-12 text-center">
      <p className="text-[14px] font-semibold text-[#09090B]">
        No prompts in Supabase yet
      </p>
      <p className="mt-1 text-[13px] text-[#71717A]">
        Publish your first verified template with an image uploaded to{' '}
        <code className="font-mono text-[#09090B]">prompt-images</code>.
      </p>
      <button
        type="button"
        onClick={() => {
          resetForm();
          setTab('add');
        }}
        className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
      >
        <PlusCircle className="h-4 w-4" />
        <span>Add First Prompt</span>
      </button>
    </div>
  ) : (
    <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
      <table className="w-full min-w-[760px] text-left text-[13px]">
        <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11.5px] font-semibold text-[#71717A]">
          <tr>
            <th className="px-4 py-3">Prompt</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Ratio</th>
            <th className="px-4 py-3">Trending</th>
            <th className="px-4 py-3">Access</th>
            <th className="px-4 py-3">Copies</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E4E4E7]">
          {prompts.map((prompt) => (
            <tr key={prompt.id} className="hover:bg-[#FAFAFA]">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#F4F4F5]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={prompt.image_url}
                      alt={prompt.title}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/prompts/${prompt.slug}`}
                      className="block truncate font-semibold text-[#09090B] hover:text-[#0038FF]"
                    >
                      {prompt.title}
                    </Link>
                    <span className="text-[11.5px] text-[#71717A]">
                      {prompt.style}
                    </span>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-[#52525B]">{prompt.category}</td>
              <td className="px-4 py-3 font-mono text-[12px] text-[#71717A]">
                {prompt.aspect_ratio}
              </td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    void togglePromptTrending(prompt);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    prompt.is_trending
                      ? 'border-orange-200 bg-orange-50 text-orange-700'
                      : 'border-[#E4E4E7] bg-white text-[#71717A] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>{prompt.is_trending ? 'Trending' : 'Standard'}</span>
                </button>
              </td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    void togglePromptPremium(prompt);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    prompt.is_premium
                      ? 'bg-[#EEF2FF] text-[#0038FF] hover:bg-[#DBE4FF]'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  {prompt.is_premium && <Lock className="h-2.5 w-2.5" />}
                  <span>{prompt.is_premium ? 'Premium' : 'Free'}</span>
                </button>
              </td>
              <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[#71717A]">
                {formatCopyCount(prompt.copy_count)}
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(prompt)}
                    aria-label={`Edit ${prompt.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {confirmDeleteId === prompt.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void deletePrompt(prompt.id);
                        }}
                        className="h-8 rounded-lg bg-red-600 px-2.5 text-[11.5px] font-semibold text-white hover:bg-red-700"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 rounded-lg border border-[#E4E4E7] bg-white px-2 text-[11.5px] font-medium text-[#52525B] hover:bg-[#F4F4F5]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(prompt.id)}
                      aria-label={`Delete ${prompt.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#09090B]">
            Admin Panel
          </h1>
          <p className="mt-1 text-[14px] text-[#71717A]">
            Upload preview images to Supabase Storage and manage marketplace
            prompts live.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setTab('add');
          }}
          className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg bg-[#0038FF] px-4 text-[13px] font-semibold text-white hover:bg-[#002AD1]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Add New Prompt</span>
        </button>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row">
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

        <div className="min-w-0 flex-1 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Total Prompts
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {prompts.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Total Categories
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {displayCategories.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Total Copies
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#09090B]">
                {totalCopies.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
              <p className="text-[12px] font-medium text-[#71717A]">
                Active Pro Users
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-[#0038FF]">
                {activeProUsers}
              </p>
            </div>
          </div>

          {tab === 'dashboard' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-bold text-[#09090B]">
                  Recent Prompts
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('prompts')}
                  className="text-[12.5px] font-medium text-[#0038FF] hover:underline"
                >
                  Manage all ({prompts.length})
                </button>
              </div>
              {promptsTable}
            </section>
          )}

          {tab === 'prompts' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-bold text-[#09090B]">
                  All Prompts ({prompts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setTab('add');
                  }}
                  className="text-[12.5px] font-semibold text-[#0038FF] hover:underline"
                >
                  + Add New Prompt
                </button>
              </div>
              {promptsTable}
            </section>
          )}

          {tab === 'add' && (
            <section className="rounded-2xl border border-[#E4E4E7] bg-white p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-bold text-[#09090B]">
                    {editingId ? 'Edit Prompt' : 'Add New Prompt'}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[#71717A]">
                    Uploads preview image directly to Supabase Storage bucket{' '}
                    <code className="font-mono text-[#09090B]">
                      prompt-images
                    </code>
                    .
                  </p>
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[12.5px] font-medium text-[#71717A] hover:text-[#09090B]"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSavePrompt} className="mt-6 space-y-5">
                <div>
                  <span className="mb-1.5 block text-[12.5px] font-semibold text-[#09090B]">
                    Upload Preview Image
                  </span>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleFileSelected(e.dataTransfer.files?.[0]);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                      dragActive
                        ? 'border-[#0038FF] bg-[#EEF2FF]/40'
                        : 'border-[#E4E4E7] bg-[#FAFAFA]'
                    }`}
                  >
                    {previewUrl ? (
                      <div className="relative flex flex-col items-center gap-3">
                        <div className="relative h-36 w-36 overflow-hidden rounded-xl border border-[#E4E4E7] bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={previewUrl}
                            alt="Upload preview"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewUrl('');
                            setSelectedFile(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-[12px] font-medium text-[#52525B] hover:bg-[#F4F4F5]"
                        >
                          <X className="h-3 w-3" />
                          <span>Remove image</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#71717A]">
                          <Upload className="h-4.5 w-4.5" />
                        </span>
                        <p className="mt-3 text-[13px] font-medium text-[#09090B]">
                          Drag and drop an image here, or{' '}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="font-semibold text-[#0038FF] hover:underline"
                          >
                            browse files
                          </button>
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#71717A]">
                          PNG, JPG, or WebP · Max 5 MB
                        </p>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileSelected(e.target.files?.[0])}
                      className="hidden"
                    />
                  </div>
                </div>

                <label className="block">
                  <span className="block text-[12.5px] font-semibold text-[#09090B]">
                    Prompt Title
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Diwali Jewellery Festive Sale Post"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                </label>

                <label className="block">
                  <span className="block text-[12.5px] font-semibold text-[#09090B]">
                    Short Description
                  </span>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief note on which businesses and offers this works best for..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 text-[13.5px] focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                </label>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="block">
                    <span className="block text-[12.5px] font-semibold text-[#09090B]">
                      Category
                    </span>
                    <div className="relative mt-1.5">
                      <select
                        value={effectiveCategoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="h-10 w-full appearance-none rounded-lg border border-[#E4E4E7] bg-white pl-3 pr-8 text-[13px] focus:border-[#0038FF] focus:outline-none"
                      >
                        {displayCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                    </div>
                  </label>

                  <label className="block">
                    <span className="block text-[12.5px] font-semibold text-[#09090B]">
                      Design Style
                    </span>
                    <div className="relative mt-1.5">
                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value)}
                        className="h-10 w-full appearance-none rounded-lg border border-[#E4E4E7] bg-white pl-3 pr-8 text-[13px] focus:border-[#0038FF] focus:outline-none"
                      >
                        {DESIGN_STYLES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                    </div>
                  </label>

                  <label className="block">
                    <span className="block text-[12.5px] font-semibold text-[#09090B]">
                      Aspect Ratio
                    </span>
                    <div className="relative mt-1.5">
                      <select
                        value={aspectRatio}
                        onChange={(e) =>
                          setAspectRatio(e.target.value as PromptAspectRatio)
                        }
                        className="h-10 w-full appearance-none rounded-lg border border-[#E4E4E7] bg-white pl-3 pr-8 font-mono text-[13px] focus:border-[#0038FF] focus:outline-none"
                      >
                        {ASPECT_RATIOS.map((ratio) => (
                          <option key={ratio} value={ratio}>
                            {ratio}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                    </div>
                  </label>
                </div>

                {/* Toggles Row */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3">
                    <div>
                      <p className="text-[13px] font-semibold text-[#09090B]">
                        Premium Access
                      </p>
                      <p className="text-[12px] text-[#71717A]">
                        Pro-only template toggle.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isPremium}
                      onClick={() => setIsPremium((prev) => !prev)}
                      className={`relative h-6 w-11 rounded-full transition-colors ${
                        isPremium ? 'bg-[#0038FF]' : 'bg-[#D4D4D8]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          isPremium ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3">
                    <div>
                      <p className="text-[13px] font-semibold text-[#09090B]">
                        Trending Featured
                      </p>
                      <p className="text-[12px] text-[#71717A]">
                        Highlight in Trending filters.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isTrending}
                      onClick={() => setIsTrending((prev) => !prev)}
                      className={`relative h-6 w-11 rounded-full transition-colors ${
                        isTrending ? 'bg-orange-500' : 'bg-[#D4D4D8]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          isTrending ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="block text-[12.5px] font-semibold text-[#09090B]">
                    Full AI Prompt Text
                  </span>
                  <textarea
                    rows={5}
                    value={promptText}
                    onChange={(e) => setPromptText(e.target.value)}
                    placeholder="Write the complete, verified AI image generation prompt..."
                    className="mt-1.5 w-full rounded-xl border border-[#E4E4E7] bg-white p-3.5 font-mono text-[12.5px] leading-relaxed focus:border-[#0038FF] focus:outline-none focus:ring-2 focus:ring-[#0038FF]/15"
                  />
                </label>

                {formError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                    {formError}
                  </p>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0038FF] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#002AD1] disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {uploadingImage
                        ? 'Uploading image...'
                        : saving
                          ? 'Saving...'
                          : editingId
                            ? 'Update Prompt'
                            : 'Save Prompt'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setTab('prompts');
                    }}
                    className="h-10 rounded-lg border border-[#E4E4E7] bg-white px-4 text-[13px] font-medium text-[#09090B] hover:bg-[#F4F4F5]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          {tab === 'categories' && (
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {displayCategories.map((cat) => {
                const liveCount = prompts.filter(
                  (p) => p.category_slug === cat.slug
                ).length;
                return (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-[#E4E4E7] bg-white p-5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-bold text-[#09090B]">
                        {cat.name}
                      </h3>
                      <span className="rounded-md bg-[#F4F4F5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#52525B]">
                        {liveCount} live
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#71717A]">
                      {cat.description}
                    </p>
                    <Link
                      href={`/explore?category=${cat.slug}`}
                      className="mt-4 inline-block text-[12.5px] font-semibold text-[#0038FF] hover:underline"
                    >
                      View in Explore →
                    </Link>
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'users' && (
            <section className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
              <table className="w-full min-w-[600px] text-left text-[13px]">
                <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11.5px] font-semibold text-[#71717A]">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {users.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-[13px] text-[#71717A]"
                      >
                        No user profiles returned.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#FAFAFA]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#09090B]">
                            {u.name}
                          </p>
                          <p className="text-[11.5px] text-[#71717A]">
                            {u.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 capitalize text-[#52525B]">
                          {u.role || 'user'}
                        </td>
                        <td className="px-4 py-3">
                          {u.plan === 'pro' ? (
                            <span className="inline-flex rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#0038FF]">
                              Pro
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                              Free
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[#71717A]">
                          {u.joinedAt}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
