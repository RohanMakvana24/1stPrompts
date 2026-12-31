"use client";
import { taxonomySlug } from "@/lib/taxonomy";
import {
  Grip,
  dropTarget,
  siblings,
  orderChange,
  CoverPicker,
  IconPicker,
} from "@/components/admin/TaxonomyControls";
import { Fragment, useEffect, useRef, useState } from "react";
import { api, apiRequest, getApiFieldErrors } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import {
  ActionMenu,
  type ActionMenuItem,
} from "@/components/admin/ActionMenu";
import { FilterSelect } from "@/components/admin/FilterSelect";
import {
  AdminGridSkeleton,
  AdminStatsSkeleton,
  AdminTableSkeleton,
} from "@/components/admin/AdminSkeleton";
import { LiveTile } from "@/components/ui/corbel-sales-dashboard";
import { ICON_MAP } from "@/components/CategoryBar";
import {
  isCategoryIcon,
  type AdminCategory,
  type AdminCategoryListResponse,
  type CategoryStats,
  type CategoryTreeNode,
} from "@/lib/taxonomy";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  FolderPlus,
  FolderTree,
  Layers,
  Pencil,
  RotateCcw,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";

type FormState = {
  name: string;
  slug: string;
  description: string;
  parent_id: string;
  icon: string;
  sort_order: string;
  is_active: boolean;
  is_featured: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  parent_id: "",
  icon: "",
  sort_order: "",
  is_active: true,
  is_featured: false,
};

const date = (v?: string | null) => (v ? new Date(v).toLocaleString() : "-");

function flattenTree(
  nodes: CategoryTreeNode[],
  depth = 0,
): { id: number; name: string; depth: number }[] {
  return nodes.flatMap((n) => [
    { id: n.id, name: n.name, depth },
    ...flattenTree(n.children, depth + 1),
  ]);
}

function collectDescendantIds(nodes: CategoryTreeNode[], id: number): number[] {
  for (const n of nodes) {
    if (n.id === id) return flattenTree(n.children).map((c) => c.id);
    const nested = collectDescendantIds(n.children, id);
    if (nested.length) return nested;
  }
  return [];
}

export default function CategoriesAdmin() {
  const { account, retryCategories: refreshCategories } = useApp();
  const dirty = useRef(false);
  const customSlug = useRef(false);
  function discard() {
    return (
      !busy && (!dirty.current || window.confirm("Discard unsaved changes?"))
    );
  }
  const can = (action: string) =>
    !!account?.permissions.includes("categories." + action);

  const [filter, setFilter] = useState<Record<string, string>>({});
  const [page, go] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<AdminCategory[]>([]);
  const [stats, setStats] = useState<CategoryStats | null>(null);
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [view, setView] = useState<"list" | "tree" | "grid">("list");
  const [selected, setSelected] = useState<number[]>([]);
  const [row, setRow] = useState<AdminCategory>();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const [error, fail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false);
  const [loading, pending] = useState(true);
  const [version, refresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const id = setTimeout(
      () =>
        api
          .get<AdminCategoryListResponse>(
            "admin/categories?" +
              new URLSearchParams({ ...filter, page: String(page) }),
            { signal: controller.signal },
          )
          .then((r) => {
            if (active) {
              setRows(r.data ?? []);
              setStats(r.stats ?? null);
              setPages(r.meta?.last_page ?? 1);
              if (page > (r.meta?.last_page ?? 1)) go(r.meta?.last_page ?? 1);
              fail("");
            }
          })
          .catch((e) => {
            if (active) {
              setRows([]);
              fail(e.message);
            }
          })
          .finally(() => {
            if (active) pending(false);
          }),
      240,
    );
    return () => {
      active = false;
      controller.abort();
      clearTimeout(id);
    };
  }, [filter, page, version]);

  useEffect(() => {
    let active = true;
    api
      .get<{ data: CategoryTreeNode[] }>("admin/categories/tree")
      .then((r) => {
        if (active) setTree(r.data ?? []);
      })
      .catch(() => {
        // The list view still works if the tree endpoint fails.
      });
    return () => {
      active = false;
    };
  }, [version]);

  function change(k: string, v: string) {
    setFilter({ ...filter, [k]: v });
    go(1);
    setSelected([]);
  }

  async function run(
    task: () => Promise<unknown>,
    message = "Changes saved",
  ): Promise<boolean> {
    if (busy) return false;
    wait(true);
    fail("");
    setNotice("");
    setFieldErrors({});
    try {
      await task();
      refresh((n) => n + 1);
      void refreshCategories();
      setNotice(message);
      setTimeout(() => setNotice(""), 3500);
      return true;
    } catch (e) {
      setFieldErrors(getApiFieldErrors(e));
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }

  function open(item?: AdminCategory, parent?: number) {
    dirty.current = false;
    customSlug.current = !!item;
    setRow(item);
    setForm({
      name: item?.name ?? "",
      slug: item?.slug ?? "",
      description: item?.description ?? "",
      parent_id: item?.parent_id
        ? String(item.parent_id)
        : parent
          ? String(parent)
          : "",
      icon: item?.icon ?? "",
      sort_order: item ? String(item.sort_order) : "",
      is_active: item?.is_active ?? true,
      is_featured: item?.is_featured ?? false,
    });
    setImageFile(null);
    setFieldErrors({});
    fail("");
    dialog.current?.showModal();
  }

  async function editById(id: number) {
    try {
      const r = await api.get<{ data: AdminCategory }>(
        "admin/categories/" + id,
      );
      open(r.data);
    } catch (e) {
      fail((e as Error).message);
    }
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setFieldErrors({});
    fail("");
    wait(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name,
        description: form.description || null,
        parent_id: form.parent_id ? Number(form.parent_id) : null,
        icon: form.icon || null,
      };
      if (form.slug) body.slug = form.slug;
      if (can("reorder") && form.sort_order !== "")
        body.sort_order = Number(form.sort_order);
      if (can("manage-status")) body.is_active = form.is_active;
      if (can("manage-featured")) body.is_featured = form.is_featured;

      const saved = row
        ? await api.patch<{ data: AdminCategory }>(
            "admin/categories/" + row.id,
            body,
          )
        : await api.post<{ data: AdminCategory }>("admin/categories", body);

      if (imageFile && saved?.data) {
        setRow(saved.data);
        refresh((n) => n + 1);
        const fd = new FormData();
        fd.append("image", imageFile);
        await apiRequest("admin/categories/" + saved.data.id + "/image", {
          method: "POST",
          body: fd,
        });
      }

      dialog.current?.close();
      refresh((n) => n + 1);
      void refreshCategories();
      setNotice(row ? "Category updated." : "Category created.");
      setTimeout(() => setNotice(""), 3500);
    } catch (e) {
      setFieldErrors(getApiFieldErrors(e));
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

  async function removeImage(target: AdminCategory) {
    if (!confirm("Remove the image for " + target.name + "?")) return;
    await run(async () => {
      await apiRequest("admin/categories/" + target.id + "/image", {
        method: "DELETE",
      });
      setRow((r) =>
        r && r.id === target.id
          ? { ...r, image_url: null, image_path: null }
          : r,
      );
    }, "Image removed.");
  }

  const selectable = rows.filter((r) => !r.trashed);
  const allSelected =
    selectable.length > 0 && selectable.every((r) => selected.includes(r.id));

  function toggleAll() {
    setSelected(allSelected ? [] : selectable.map((r) => r.id));
  }

  function toggle(id: number) {
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );
  }

  function bulk(action: string) {
    void run(
      () =>
        api.post("admin/categories/bulk-action", {
          action,
          ids: selected,
        }),
      "Bulk action applied.",
    ).then((ok) => {
      if (ok) setSelected([]);
    });
  }

  const allowOrder =
    can("reorder") &&
    !busy &&
    (!filter.sort || filter.sort === "sort_order") &&
    filter.direction !== "desc";
  function move(from: number, to: number) {
    if (!allowOrder) return;
    const item = rows.find((r) => r.id === from);
    if (!item) return;
    const items = orderChange(siblings(rows, item), from, to);
    if (!items.length) return;
    void run(
      () =>
        api.post("admin/categories/reorder", {
          items,
          parent_id: item.parent_id,
        }),
      "Order updated.",
    );
  }

  const parentOptions = (() => {
    const excluded = new Set<number>(
      row ? [row.id, ...collectDescendantIds(tree, row.id)] : [],
    );
    return flattenTree(tree).filter((o) => !excluded.has(o.id));
  })();

  return (
    <article className="taxonomy">
      {notice && (
        <p role="status" className="taxonomy-toast">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-500">
          {error}
          <button type="button" onClick={() => refresh((v) => v + 1)}>
            Retry
          </button>
        </p>
      )}

      {stats ? (
        <section className="metrics mb-5">
          <LiveTile
            tone="sky"
            label="Total categories"
            value={stats.total}
            detail={`${stats.active} active`}
            icon={FolderTree}
          />
          <LiveTile
            tone="mint"
            label="Active"
            value={stats.active}
            detail={`${stats.total - stats.active} inactive`}
            icon={BadgeCheck}
          />
          <LiveTile
            tone="lemon"
            label="Featured"
            value={stats.featured}
            detail="Shown on the website home"
            icon={Star}
          />
          <LiveTile
            tone="coral"
            label="Subcategories"
            value={stats.subcategories}
            detail="Nested categories"
            icon={Layers}
          />
        </section>
      ) : loading ? (
        <AdminStatsSkeleton count={4} />
      ) : null}

      <div className="bar filters">
        <input
          type="search"
          placeholder="Search"
          aria-label="Search categories"
          onChange={(e) => change("search", e.target.value)}
        />
        <FilterSelect
          ariaLabel="Sort by"
          value={filter.sort || "sort_order"}
          onChange={(v) => change("sort", v)}
          options={[
            { value: "sort_order", label: "Display order" },
            { value: "name", label: "Name" },
            { value: "created_at", label: "Created date" },
          ]}
        />
        <FilterSelect
          ariaLabel="Direction"
          value={filter.direction || "asc"}
          onChange={(v) => change("direction", v)}
          options={[
            { value: "asc", label: "Ascending" },
            { value: "desc", label: "Descending" },
          ]}
        />
        <FilterSelect
          ariaLabel="Status"
          value={filter.status || ""}
          onChange={(v) => change("status", v)}
          options={[
            { value: "", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
        <FilterSelect
          ariaLabel="Filter parent"
          value={filter.parent || ""}
          onChange={(v) => change("parent", v)}
          options={[
            { value: "", label: "All parents" },
            { value: "root", label: "Root categories" },
            ...flattenTree(tree).map((t) => ({
              value: String(t.id),
              label: `${"— ".repeat(t.depth)}${t.name}`,
            })),
          ]}
        />
        <FilterSelect
          ariaLabel="Featured"
          value={filter.featured || ""}
          onChange={(v) => change("featured", v)}
          options={[
            { value: "", label: "All featured states" },
            { value: "featured", label: "Featured" },
            { value: "not_featured", label: "Not featured" },
          ]}
        />
        <FilterSelect
          ariaLabel="Deleted"
          value={filter.trashed || ""}
          onChange={(v) => change("trashed", v)}
          options={[
            { value: "", label: "Hide deleted" },
            { value: "with", label: "Include deleted" },
            { value: "only", label: "Only deleted" },
          ]}
        />
        <button
          type="button"
          aria-pressed={view === "list"}
          onClick={() => setView("list")}
        >
          {view === "list" ? "List view" : "List"}
        </button>
        <button
          type="button"
          aria-pressed={view === "grid"}
          onClick={() => setView("grid")}
        >
          Grid
        </button>
        <button
          type="button"
          aria-pressed={view === "tree"}
          onClick={() => setView("tree")}
        >
          {view === "tree" ? "Tree view" : "Tree"}
        </button>
        {can("create") && (
          <button className="primary ml-auto" onClick={() => open()}>
            + Add category
          </button>
        )}
      </div>

      {selected.length > 0 && (
        <div className="bar" role="group" aria-label="Bulk actions">
          <span className="text-[13px] font-semibold">
            {selected.length} selected
          </span>
          {can("manage-status") && (
            <>
              <button disabled={busy} onClick={() => bulk("activate")}>
                Activate
              </button>
              <button disabled={busy} onClick={() => bulk("deactivate")}>
                Deactivate
              </button>
            </>
          )}
          {can("manage-featured") && (
            <>
              <button disabled={busy} onClick={() => bulk("feature")}>
                Feature
              </button>
              <button disabled={busy} onClick={() => bulk("unfeature")}>
                Unfeature
              </button>
            </>
          )}
          <button onClick={() => setSelected([])}>Clear</button>
        </div>
      )}

      <div className="overflow-x-auto">
        {loading ? (
          view === "grid" ? (
            <AdminGridSkeleton cards={6} label="Loading categories" />
          ) : view === "tree" ? (
            <AdminTableSkeleton
              columns={[
                "Category",
                "Slug",
                "Prompts",
                "Subcategories",
                "Status",
                "Actions",
              ]}
              rows={6}
              label="Loading categories tree"
            />
          ) : (
            <AdminTableSkeleton
              columns={[
                "Name",
                "Slug",
                "Parent",
                "Status",
                "Featured",
                "Prompts",
                "Sort",
                "Created",
                "Actions",
              ]}
              rows={6}
              showCheckbox={can("manage-status") || can("manage-featured")}
              label="Loading categories"
            />
          )
        ) : view === "tree" ? (
          tree.length === 0 ? (
            <p className="empty">No categories found.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Slug</th>
                  <th>Prompts</th>
                  <th>Subcategories</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                <TreeBody
                  nodes={tree}
                  depth={0}
                  canEdit={can("edit")}
                  canStatus={can("manage-status")}
                  canDelete={can("delete")}
                  busy={busy}
                  onEdit={(n) => void editById(n.id)}
                  onStatus={(n) =>
                    void run(
                      () =>
                        api.patch("admin/categories/" + n.id + "/status", {
                          is_active: !n.is_active,
                        }),
                      n.is_active
                        ? "Category deactivated."
                        : "Category activated.",
                    )
                  }
                  onDelete={(n) =>
                    confirm("Delete " + n.name + "?") &&
                    void run(
                      () => api.delete("admin/categories/" + n.id),
                      "Category deleted.",
                    )
                  }
                />
              </tbody>
            </table>
          )
        ) : !rows.length ? (
          <p className="empty">No categories found.</p>
        ) : (
          <table className={view === "grid" ? "category-grid" : ""}>
            <thead>
              <tr>
                {can("manage-status") || can("manage-featured") ? (
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all categories"
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                  </th>
                ) : null}
                <th>Name</th>
                <th>Slug</th>
                <th>Parent</th>
                <th>Status</th>
                <th>Featured</th>
                <th>Prompts</th>
                <th>Sort</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const Icon =
                  r.icon && isCategoryIcon(r.icon) ? ICON_MAP[r.icon] : null;
                const actionItems: ActionMenuItem[] = r.trashed
                  ? can("restore")
                    ? [
                        {
                          label: "Restore",
                          icon: RotateCcw,
                          disabled: busy,
                          onClick: () =>
                            void run(
                              () =>
                                api.post(
                                  "admin/categories/" + r.id + "/restore",
                                ),
                              "Category restored.",
                            ),
                        },
                      ]
                    : []
                  : [
                      ...(can("create")
                        ? [
                            {
                              label: "Add subcategory",
                              icon: FolderPlus,
                              onClick: () => open(undefined, r.id),
                            },
                          ]
                        : []),
                      ...(can("edit")
                        ? [
                            {
                              label: "Edit",
                              icon: Pencil,
                              onClick: () => open(r),
                            },
                          ]
                        : []),
                      ...(can("manage-status")
                        ? [
                            {
                              label: r.is_active ? "Deactivate" : "Activate",
                              icon: r.is_active ? Ban : CheckCircle2,
                              disabled: busy,
                              onClick: () =>
                                void run(
                                  () =>
                                    api.patch(
                                      "admin/categories/" + r.id + "/status",
                                      { is_active: !r.is_active },
                                    ),
                                  r.is_active
                                    ? "Category deactivated."
                                    : "Category activated.",
                                ),
                            },
                          ]
                        : []),
                      ...(can("manage-featured")
                        ? [
                            {
                              label: r.is_featured ? "Unfeature" : "Feature",
                              icon: r.is_featured ? StarOff : Star,
                              disabled: busy,
                              onClick: () =>
                                void run(
                                  () =>
                                    api.patch(
                                      "admin/categories/" + r.id + "/featured",
                                      { is_featured: !r.is_featured },
                                    ),
                                  r.is_featured
                                    ? "Category unfeatured."
                                    : "Category featured.",
                                ),
                            },
                          ]
                        : []),
                      ...(can("delete")
                        ? [
                            {
                              label: "Delete",
                              icon: Trash2,
                              danger: true,
                              disabled: busy,
                              onClick: () =>
                                confirm("Delete " + r.name + "?") &&
                                void run(
                                  () => api.delete("admin/categories/" + r.id),
                                  "Category deleted.",
                                ),
                            },
                          ]
                        : []),
                    ];
                return (
                  <tr
                    key={r.id}
                    {...(allowOrder && !r.trashed
                      ? dropTarget((id) => move(id, r.id))
                      : {})}
                  >
                    {r.trashed &&
                      (can("manage-status") || can("manage-featured")) && (
                        <td />
                      )}
                    {!r.trashed &&
                    (can("manage-status") || can("manage-featured")) ? (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Select " + r.name}
                          checked={selected.includes(r.id)}
                          onChange={() => toggle(r.id)}
                        />
                      </td>
                    ) : null}
                    <td>
                      <span className="category-name inline-flex items-center gap-2">
                        {allowOrder && !r.trashed && <Grip item={r} />}
                        {r.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={r.image_url}
                            alt=""
                            width={28}
                            height={28}
                            className="h-7 w-7 rounded object-cover"
                          />
                        ) : Icon ? (
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        ) : null}
                        <span>
                          {r.name}
                          <small>{r.creator ?? "—"}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <code>{r.slug}</code>
                    </td>
                    <td data-label="Parent">{r.parent?.name ?? "—"}</td>
                    <td>
                      {r.trashed ? (
                        <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold text-red-500">
                          Deleted
                        </span>
                      ) : r.is_active ? (
                        <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold text-[#71717A]">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td data-label="Featured">{r.is_featured ? "Yes" : "—"}</td>
                    <td data-label="Prompts">{r.prompt_count}</td>
                    <td data-label="Order">{r.sort_order}</td>
                    <td data-label="Created">{date(r.created_at)}</td>
                    <td>
                      <ActionMenu
                        label={"Actions for " + r.name}
                        items={actionItems}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {view !== "tree" && pages > 1 && (
        <div className="bar">
          <button
            disabled={page === 1}
            onClick={() => {
              setSelected([]);
              go(page - 1);
            }}
          >
            Previous
          </button>
          {page} / {pages}
          <button
            disabled={page >= pages}
            onClick={() => {
              setSelected([]);
              go(page + 1);
            }}
          >
            Next
          </button>
        </div>
      )}

      <dialog
        ref={dialog}
        onChangeCapture={() => {
          dirty.current = true;
        }}
        onCancel={(e) => {
          if (!discard()) e.preventDefault();
        }}
        onClose={() => {
          setRow(undefined);
          setFieldErrors({});
          fail("");
        }}
      >
        <form key={row?.id ?? "new"} onSubmit={save}>
          <h2>{row ? row.name : "New category"}</h2>
          {error && (
            <p role="alert" className="mb-3 text-red-500">
              {error}
            </p>
          )}
          <label>
            Name
            <input
              required
              minLength={2}
              maxLength={100}
              value={form.name}
              onChange={(e) =>
                setForm({
                  ...form,
                  name: e.target.value,
                  slug: customSlug.current
                    ? form.slug
                    : taxonomySlug(e.target.value),
                })
              }
            />
          </label>
          {fieldErrors.name && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.name}
            </p>
          )}
          <label>
            Slug{" "}
            <small>
              {row
                ? "Leave unchanged to keep the current slug"
                : "Optional — generated from the name"}
            </small>
            <input
              value={form.slug}
              readOnly={!!row}
              placeholder="auto-generated"
              maxLength={140}
              onChange={(e) => {
                customSlug.current = true;
                set("slug", e.target.value);
              }}
            />
          </label>
          {fieldErrors.slug && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.slug}
            </p>
          )}
          <label>
            Description
            <textarea
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          {fieldErrors.description && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.description}
            </p>
          )}
          <label>
            Parent category
            <select
              value={form.parent_id}
              onChange={(e) => set("parent_id", e.target.value)}
            >
              <option value="">Root (no parent)</option>
              {parentOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {"\u00a0".repeat(o.depth * 3) + o.name}
                </option>
              ))}
            </select>
          </label>
          {fieldErrors.parent_id && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.parent_id}
            </p>
          )}
          <IconPicker
            key={row?.id ?? "new"}
            value={form.icon}
            choose={(v) => {
              dirty.current = true;
              set("icon", v);
            }}
          />
          {fieldErrors.icon && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.icon}
            </p>
          )}
          {can("reorder") && (
            <label>
              Sort order
              <input
                type="number"
                min={0}
                max={100000}
                value={form.sort_order}
                onChange={(e) => set("sort_order", e.target.value)}
              />
            </label>
          )}
          {can("manage-status") && (
            <div className="mb-4 flex items-center gap-2">
              <input
                id="cat-active"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => set("is_active", e.target.checked)}
              />
              <label htmlFor="cat-active" className="mb-0">
                Active (visible on the website)
              </label>
            </div>
          )}
          {can("manage-featured") && (
            <div className="mb-4 flex items-center gap-2">
              <input
                id="cat-featured"
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => set("is_featured", e.target.checked)}
              />
              <label htmlFor="cat-featured" className="mb-0">
                Featured
              </label>
            </div>
          )}
          {can("edit") && (
            <>
              <CoverPicker
                existing={row?.image_url}
                file={imageFile}
                choose={(f) => {
                  dirty.current = true;
                  setImageFile(f);
                }}
              />
              {row?.image_url && !imageFile && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeImage(row)}
                >
                  Remove image
                </button>
              )}
            </>
          )}
          <div className="bar">
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (discard()) dialog.current?.close();
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </article>
  );
}

function TreeBody({
  nodes,
  depth,
  canEdit,
  canStatus,
  canDelete,
  busy,
  onEdit,
  onStatus,
  onDelete,
}: {
  nodes: CategoryTreeNode[];
  depth: number;
  canEdit: boolean;
  canStatus: boolean;
  canDelete: boolean;
  busy: boolean;
  onEdit: (n: CategoryTreeNode) => void;
  onStatus: (n: CategoryTreeNode) => void;
  onDelete: (n: CategoryTreeNode) => void;
}) {
  const [collapsed, collapse] = useState<number[]>([]);
  return (
    <>
      {nodes.map((n) => {
        const Icon = n.icon && isCategoryIcon(n.icon) ? ICON_MAP[n.icon] : null;
        return (
          <Fragment key={n.id}>
            <tr>
              <td>
                <span
                  className="inline-flex items-center gap-2"
                  style={{ paddingLeft: depth * 22 }}
                >
                  {!!n.children.length && (
                    <button
                      aria-label={"Toggle " + n.name}
                      aria-expanded={!collapsed.includes(n.id)}
                      onClick={() =>
                        collapse((v) =>
                          v.includes(n.id)
                            ? v.filter((id) => id !== n.id)
                            : [...v, n.id],
                        )
                      }
                    >
                      {collapsed.includes(n.id) ? "+" : "−"}
                    </button>
                  )}
                  {Icon ? (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <span aria-hidden="true">•</span>
                  )}
                  <span>
                    {n.name}
                    <small>{n.description ?? ""}</small>
                  </span>
                </span>
              </td>
              <td>
                <code>{n.slug}</code>
              </td>
              <td>{n.prompt_count}</td>
              <td>{n.children.length}</td>
              <td>
                {n.is_active ? (
                  <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold">
                    Active
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold text-[#71717A]">
                    Inactive
                  </span>
                )}
              </td>
              <td>
                <ActionMenu
                  label={"Actions for " + n.name}
                  items={[
                    ...(canEdit
                      ? [
                          {
                            label: "Edit",
                            icon: Pencil,
                            onClick: () => onEdit(n),
                          },
                        ]
                      : []),
                    ...(canStatus
                      ? [
                          {
                            label: n.is_active ? "Deactivate" : "Activate",
                            icon: n.is_active ? Ban : CheckCircle2,
                            disabled: busy,
                            onClick: () => onStatus(n),
                          },
                        ]
                      : []),
                    ...(canDelete
                      ? [
                          {
                            label: "Delete",
                            icon: Trash2,
                            danger: true,
                            disabled: busy,
                            onClick: () => onDelete(n),
                          },
                        ]
                      : []),
                  ]}
                />
              </td>
            </tr>
            {!collapsed.includes(n.id) && n.children.length > 0 && (
              <TreeBody
                nodes={n.children}
                depth={depth + 1}
                canEdit={canEdit}
                canStatus={canStatus}
                canDelete={canDelete}
                busy={busy}
                onEdit={onEdit}
                onStatus={onStatus}
                onDelete={onDelete}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}
