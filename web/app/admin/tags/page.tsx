"use client";
import { taxonomySlug } from "@/lib/taxonomy";
import {
  Grip,
  dropTarget,
  siblings,
  orderChange,
} from "@/components/admin/TaxonomyControls";
import { useEffect, useRef, useState } from "react";
import { api, getApiFieldErrors } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { LiveTile } from "@/components/ui/corbel-sales-dashboard";
import type { AdminTag, AdminTagListResponse, TagStats } from "@/lib/taxonomy";
import { BadgeCheck, Layers, Tag } from "lucide-react";

type FormState = {
  name: string;
  slug: string;
  description: string;
  sort_order: string;
  is_active: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  sort_order: "",
  is_active: true,
};

const date = (v?: string | null) => (v ? new Date(v).toLocaleString() : "-");

export default function TagsAdmin() {
  const { account, retryCategories: refreshCategories } = useApp();
  const dirty = useRef(false);
  const customSlug = useRef(false);
  function discard() {
    return (
      !busy && (!dirty.current || window.confirm("Discard unsaved changes?"))
    );
  }
  const can = (action: string) =>
    !!account?.permissions.includes("tags." + action);

  const [filter, setFilter] = useState<Record<string, string>>({});
  const [page, go] = useState(1);
  const [pages, setPages] = useState(1);
  const [rows, setRows] = useState<AdminTag[]>([]);
  const [stats, setStats] = useState<TagStats | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [row, setRow] = useState<AdminTag>();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [bulkText, setBulkText] = useState("");
  const [notice, setNotice] = useState("");
  const [error, fail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false);
  const [loading, pending] = useState(true);
  const [version, refresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const bulkDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const id = setTimeout(
      () =>
        api
          .get<AdminTagListResponse>(
            "admin/tags?" +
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

  function open(item?: AdminTag) {
    dirty.current = false;
    customSlug.current = !!item;
    setRow(item);
    setForm({
      name: item?.name ?? "",
      slug: item?.slug ?? "",
      description: item?.description ?? "",
      sort_order: item ? String(item.sort_order) : "",
      is_active: item?.is_active ?? true,
    });
    setFieldErrors({});
    fail("");
    dialog.current?.showModal();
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
      };
      if (form.slug) body.slug = form.slug;
      if (can("reorder") && form.sort_order !== "")
        body.sort_order = Number(form.sort_order);
      if (can("manage-status")) body.is_active = form.is_active;

      if (row) {
        await api.patch("admin/tags/" + row.id, body);
      } else {
        await api.post("admin/tags", body);
      }

      dialog.current?.close();
      refresh((n) => n + 1);
      void refreshCategories();
      setNotice(row ? "Tag updated." : "Tag created.");
      setTimeout(() => setNotice(""), 3500);
    } catch (e) {
      setFieldErrors(getApiFieldErrors(e));
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }

  const entries = bulkText
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const chips = entries.filter(
    (t, i) =>
      entries.findIndex((a) => a.toLowerCase() === t.toLowerCase()) === i,
  );
  async function saveBulk(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const names = chips;
    if (!names.length) {
      fail("Enter at least one tag name.");
      return;
    }
    let serverMessage = "";
    const ok = await run(async () => {
      const r = await api.post<{ message?: string }>("admin/tags/bulk-create", {
        names,
      });
      serverMessage = r.message ?? "";
    }, "");
    if (ok) {
      bulkDialog.current?.close();
      setBulkText("");
      setNotice(serverMessage || "Tags added.");
      setTimeout(() => setNotice(""), 4000);
    }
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
      () => api.post("admin/tags/bulk-action", { action, ids: selected }),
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
    void run(() => api.post("admin/tags/reorder", { items }), "Order updated.");
  }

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

      {stats && (
        <section className="metrics mb-5">
          <LiveTile
            tone="sky"
            label="Total tags"
            value={stats.total}
            detail={`${stats.active} active`}
            icon={Tag}
          />
          <LiveTile
            tone="mint"
            label="Active"
            value={stats.active}
            detail={`${stats.total - stats.active} inactive`}
            icon={BadgeCheck}
          />
          <LiveTile
            tone="coral"
            label="Inactive tags"
            value={stats.total - stats.active}
            detail="Hidden from visitors"
            icon={Tag}
          />
          <LiveTile
            tone="lemon"
            label="In use"
            value={stats.used}
            detail="Attached to prompts"
            icon={Layers}
          />
        </section>
      )}

      <div className="bar filters">
        <input
          type="search"
          placeholder="Search"
          aria-label="Search tags"
          onChange={(e) => change("search", e.target.value)}
        />
        <select
          aria-label="Sort by"
          onChange={(e) => change("sort", e.target.value)}
        >
          <option value="sort_order">Display order</option>
          <option value="name">Name</option>
          <option value="created_at">Created date</option>
        </select>
        <select
          aria-label="Direction"
          onChange={(e) => change("direction", e.target.value)}
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
        <select
          aria-label="Status"
          onChange={(e) => change("status", e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select
          aria-label="Usage"
          onChange={(e) => change("usage", e.target.value)}
        >
          <option value="">All tags</option>
          <option value="used">Used</option>
          <option value="unused">Unused</option>
        </select>
        <select
          aria-label="Deleted"
          onChange={(e) => change("trashed", e.target.value)}
        >
          <option value="">Hide deleted</option>
          <option value="with">Include deleted</option>
          <option value="only">Only deleted</option>
        </select>
        {can("create") && (
          <>
            <button
              className="primary ml-auto"
              onClick={() => bulkDialog.current?.showModal()}
            >
              + Bulk add
            </button>
            <button className="primary" onClick={() => open()}>
              + Add tag
            </button>
          </>
        )}
      </div>

      {selected.length > 0 && can("manage-status") && (
        <div className="bar" role="group" aria-label="Bulk actions">
          <span className="text-[13px] font-semibold">
            {selected.length} selected
          </span>
          <button disabled={busy} onClick={() => bulk("activate")}>
            Activate
          </button>
          <button disabled={busy} onClick={() => bulk("deactivate")}>
            Deactivate
          </button>
          <button onClick={() => setSelected([])}>Clear</button>
        </div>
      )}

      <div className="overflow-x-auto">
        {loading ? (
          <p className="animate-pulse p-6">Loading tags...</p>
        ) : !rows.length ? (
          <p className="empty">No tags found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                {can("manage-status") && (
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all tags"
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                  </th>
                )}
                <th>Name</th>
                <th>Slug</th>
                <th>Usage</th>
                <th>Status</th>
                <th>Sort</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const group = siblings(rows, r);
                const idx = group.findIndex((x) => x.id === r.id);
                const canUp = allowOrder && idx > 0,
                  canDown = allowOrder && idx < group.length - 1;
                return (
                  <tr
                    key={r.id}
                    {...(allowOrder && !r.trashed
                      ? dropTarget((id) => move(id, r.id))
                      : {})}
                  >
                    {r.trashed && can("manage-status") && <td />}
                    {!r.trashed && can("manage-status") && (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={"Select " + r.name}
                          checked={selected.includes(r.id)}
                          onChange={() => toggle(r.id)}
                        />
                      </td>
                    )}
                    <td>
                      <div className="flex items-center gap-2">
                        {allowOrder && !r.trashed && <Grip item={r} />}
                        <button
                          title="Copy tag name"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(r.name);
                              setNotice("Tag copied");
                              setTimeout(() => setNotice(""), 2000);
                            } catch {
                              fail(
                                "Clipboard unavailable. Select and copy the tag name.",
                              );
                            }
                          }}
                        >
                          {r.name}
                        </button>
                      </div>
                      <span>
                        <small>{r.creator ?? "—"}</small>
                      </span>
                    </td>
                    <td>
                      <code>{r.slug}</code>
                    </td>
                    <td>{r.usage_count}</td>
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
                    <td data-label="Order">{r.sort_order}</td>
                    <td data-label="Created">{date(r.created_at)}</td>
                    <td>
                      <div className="bar">
                        {r.trashed ? (
                          can("restore") && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api.post("admin/tags/" + r.id + "/restore"),
                                  "Tag restored.",
                                )
                              }
                            >
                              Restore
                            </button>
                          )
                        ) : (
                          <>
                            {can("edit") && (
                              <button onClick={() => open(r)}>Edit</button>
                            )}
                            {can("manage-status") && (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      api.patch(
                                        "admin/tags/" + r.id + "/status",
                                        { is_active: !r.is_active },
                                      ),
                                    r.is_active
                                      ? "Tag deactivated."
                                      : "Tag activated.",
                                  )
                                }
                              >
                                {r.is_active ? "Deactivate" : "Activate"}
                              </button>
                            )}
                            {can("reorder") && (
                              <>
                                <button
                                  aria-label={"Move " + r.name + " up"}
                                  disabled={busy || !canUp}
                                  onClick={() =>
                                    void move(r.id, group[idx - 1].id)
                                  }
                                >
                                  ↑
                                </button>
                                <button
                                  aria-label={"Move " + r.name + " down"}
                                  disabled={busy || !canDown}
                                  onClick={() =>
                                    void move(r.id, group[idx + 1].id)
                                  }
                                >
                                  ↓
                                </button>
                              </>
                            )}
                            {can("delete") && (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  confirm("Delete " + r.name + "?") &&
                                  void run(
                                    () => api.delete("admin/tags/" + r.id),
                                    "Tag deleted.",
                                  )
                                }
                              >
                                Delete
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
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
          <h2>{row ? row.name : "New tag"}</h2>
          {error && (
            <p role="alert" className="mb-3 text-red-500">
              {error}
            </p>
          )}
          <label>
            Name
            <input
              required
              maxLength={60}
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
            Slug <small>Leave empty to generate from the name</small>
            <input
              value={form.slug}
              readOnly={!!row?.usage_count}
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
              maxLength={500}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          {fieldErrors.description && (
            <p role="alert" className="-mt-2 mb-3 text-[13px] text-red-500">
              {fieldErrors.description}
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
                id="tag-active"
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => set("is_active", e.target.checked)}
              />
              <label htmlFor="tag-active" className="mb-0">
                Active (visible on the website)
              </label>
            </div>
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

      <dialog
        ref={bulkDialog}
        onClose={() => {
          fail("");
          setFieldErrors({});
        }}
      >
        <form onSubmit={saveBulk}>
          <h2>Bulk add tags</h2>
          {error && (
            <p role="alert" className="mb-3 text-red-500">
              {error}
            </p>
          )}
          <label>
            Tag names <small>Separate with commas or new lines (max 50)</small>
            <textarea
              rows={6}
              required
              placeholder={"sale, festive, luxury gold\nminimalist"}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />
          </label>
          <div className="bar">
            {chips.map((t) => (
              <button
                type="button"
                key={t}
                aria-label={"Remove " + t}
                onClick={() =>
                  setBulkText(chips.filter((x) => x !== t).join(", "))
                }
              >
                {t} ×
              </button>
            ))}
          </div>
          <small>
            {chips.length} unique · {entries.length - chips.length} duplicates
            skipped
          </small>
          <div className="bar">
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Adding..." : "Add tags"}
            </button>
            <button
              type="button"
              onClick={() => bulkDialog.current?.close()}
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
