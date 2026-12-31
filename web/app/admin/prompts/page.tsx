"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import {
  Files,
  CircleCheck,
  FilePenLine,
  Crown,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  RefreshCw,
  Trash2,
  ImageIcon,
  Star,
  TrendingUp,
  X,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Eye,
  Copy,
  Heart,
  Plus,
  Pencil,
  History,
} from "lucide-react";
import { api, getApiFieldErrors } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import { LiveTile } from "@/components/ui/corbel-sales-dashboard";
import "./prompts.css";

type Row = {
  id: number;
  title: string;
  slug: string;
  short_description: string | null;
  category: { name: string } | null;
  tags: { name: string }[];
  primary_image: { thumbnail_url: string | null; url: string | null } | null;
  status: string;
  is_scheduled: boolean;
  trashed: boolean;
  is_featured: boolean;
  is_trending: boolean;
  has_unpublished_changes: boolean;
  access_type: string;
  prompt_type: string;
  ai_model: string | null;
  aspect_ratio: string | null;
  language: string | null;
  creator: { name: string } | null;
  updated_at: string;
  published_at: string | null;
  view_count: number;
  copy_count: number;
  favorite_count: number;
};
type Results = {
  data: Row[];
  meta: {
    total: number;
    last_page: number;
    from: number | null;
    to: number | null;
  };
};
type Action = {
  key: string;
  label: string;
  permission: string;
  valid?: (r: Row) => boolean;
};
const actions: Action[] = [
  { key: "duplicate", label: "Duplicate as draft", permission: "duplicate" },
  {
    key: "publish",
    label: "Publish now",
    permission: "publish",
    valid: (r) =>
      r.status === "draft" ||
      (r.status === "published" &&
        (r.has_unpublished_changes || r.is_scheduled)),
  },
  {
    key: "unpublish",
    label: "Unpublish",
    permission: "publish",
    valid: (r) => r.status === "published",
  },
  {
    key: "archive",
    label: "Archive",
    permission: "archive",
    valid: (r) => r.status !== "archived",
  },
  {
    key: "unarchive",
    label: "Return to draft",
    permission: "archive",
    valid: (r) => r.status === "archived",
  },
  {
    key: "feature",
    label: "Mark featured",
    permission: "manage-featured",
    valid: (r) => !r.is_featured,
  },
  {
    key: "unfeature",
    label: "Remove featured",
    permission: "manage-featured",
    valid: (r) => r.is_featured,
  },
  {
    key: "trend",
    label: "Mark trending",
    permission: "manage-trending",
    valid: (r) => !r.is_trending,
  },
  {
    key: "untrend",
    label: "Remove trending",
    permission: "manage-trending",
    valid: (r) => r.is_trending,
  },
  { key: "set_access", label: "Change access", permission: "manage-access" },
  { key: "set_category", label: "Change category", permission: "edit" },
  { key: "delete", label: "Move to trash", permission: "delete" },
  { key: "restore", label: "Restore as draft", permission: "restore" },
];
const sorts = {
  newest: "Newest first",
  oldest: "Oldest first",
  recently_updated: "Recently updated",
  title_asc: "Title A–Z",
  title_desc: "Title Z–A",
  most_viewed: "Most viewed",
  most_copied: "Most copied",
  most_favorited: "Most saved",
  sort_order: "Custom order",
};
const endpoint = "admin/prompts";
const label = (r: Row) =>
  r.trashed ? "Trash" : r.is_scheduled ? "Scheduled" : r.status;
function Thumb({ row, large = false }: { row: Row; large?: boolean }) {
  const [failed, setFailed] = useState("");
  const url = large ? row.primary_image?.url : row.primary_image?.thumbnail_url;
  return (
    <div className={"pr-thumb " + (large ? "pr-large" : "")}>
      {url && failed !== url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" src={url} onError={() => setFailed(url)} alt="" />
      ) : (
        <ImageIcon size={large ? 32 : 20} />
      )}
    </div>
  );
}
export default function PromptList() {
  const { account, categories, catalogTags } = useApp();
  const [filters, setFilters] = useState<Record<string, string>>({}),
    [page, go] = useState(1),
    [sort, order] = useState("newest"),
    [limit, size] = useState(20);
  const [grid, layout] = useState(false),
    [advanced, expand] = useState(false),
    [version, refresh] = useState(0);
  const [results, setResults] = useState<Results>(),
    [stats, counts] = useState<Record<string, number>>({});
  const [loaded, load] = useState(""),
    [error, fail] = useState(""),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false);
  const [selected, select] = useState<number[]>([]),
    [targets, target] = useState<Row[]>([]),
    [action, choose] = useState<Action>(),
    [value, change] = useState(""),
    [problem, warn] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const trash = filters.trashed === "only";
  const options = categories.filter((c) => Number(c.id) > 0);
  const query = new URLSearchParams({
    page: String(page),
    per_page: String(limit),
    sort,
  });
  for (const [key, v] of Object.entries(filters))
    if (v) {
      if (key === "tags")
        v.split(",").forEach((id) => query.append("tag_ids[]", id));
      else query.set(key, v);
    }
  const params = query.toString();
  const requestKey = version + ":" + params;
  const loading = loaded !== requestKey;
  useEffect(() => {
    const c = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const result = await api.get<Results>(endpoint + "?" + params, {
          signal: c.signal,
        });
        if (c.signal.aborted) return;
        if (page > result.meta.last_page) {
          go(result.meta.last_page);
          return;
        }
        select([]);
        fail("");
        setResults(result);
      } catch (e) {
        if (!c.signal.aborted)
          fail(e instanceof Error ? e.message : "Unable to load prompts.");
      } finally {
        if (!c.signal.aborted) load(requestKey);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [params, requestKey, page]);
  const [statsError, statsFail] = useState(false);
  useEffect(() => {
    const c = new AbortController();

    api
      .get<{ data: Record<string, number> }>(endpoint + "/stats", {
        signal: c.signal,
      })
      .then((r) => {
        if (!c.signal.aborted) {
          counts(r.data);
          statsFail(false);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) statsFail(true);
      });
    return () => c.abort();
  }, [version]);
  const rows = results?.data ?? [],
    meta = results?.meta;
  const filtered = Object.entries(filters).some(
    ([k, v]) => v && k !== "trashed",
  );
  function filter(k: string, v: string) {
    setFilters((f) => ({ ...f, [k]: v }));
    go(1);
    tell("");
  }
  function reset() {
    setFilters(trash ? { trashed: "only" } : {});
    go(1);
  }
  function open(items: Row[]) {
    target(items);
    choose(undefined);
    warn("");
    change("");
    dialog.current?.showModal();
  }
  const row = targets.length === 1 ? targets[0] : null;
  const available = actions.filter(
    (a) =>
      account?.permissions.includes("prompts." + a.permission) &&
      targets.every(
        (r) =>
          r.trashed === (a.key === "restore") &&
          (!a.valid || a.valid(r)) &&
          (a.key !== "set_category" ||
            r.status === "draft" ||
            account.permissions.includes("prompts.publish") ||
            account.permissions.includes("prompts.archive")),
      ) &&
      (a.key !== "duplicate" || row),
  );
  async function run() {
    if (!action || busy) return;
    wait(true);
    warn("");
    try {
      if (action.key === "duplicate" && row)
        await api.post(endpoint + "/" + row.id + "/duplicate", {});
      else
        await api.post(endpoint + "/bulk-action", {
          action: action.key,
          ids: targets.map((r) => r.id),
          ...(action.key === "set_access"
            ? { access_type: value }
            : action.key === "set_category"
              ? { category_id: Number(value) }
              : {}),
        });
      dialog.current?.close();
      tell(
        action.key === "duplicate"
          ? "Draft copy created."
          : targets.length === 1
            ? "Prompt updated."
            : targets.length + " prompts updated.",
      );
      select([]);
      refresh((n) => n + 1);
    } catch (e) {
      warn(
        Object.values(getApiFieldErrors(e))[0] ||
          (e instanceof Error ? e.message : "Action failed."),
      );
    } finally {
      wait(false);
    }
  }
  function field(k: string, title: string, items: Record<string, string>) {
    return (
      <select
        aria-label={title}
        value={filters[k] || ""}
        onChange={(e) => filter(k, e.target.value)}
      >
        <option value="">{title}</option>
        {Object.entries(items).map(([v, t]) => (
          <option value={v} key={v}>
            {t}
          </option>
        ))}
      </select>
    );
  }
  const tags = filters.tags?.split(",").filter(Boolean) ?? [];
  return (
    <div className="pr">
      {!statsError ? (
        <section className="metrics">
          <LiveTile
            tone="sky"
            label="Total prompts"
            value={stats.total_prompts ?? 0}
            detail={(stats.archived_prompts ?? 0) + " archived"}
            icon={Files}
          />
          <LiveTile
            tone="mint"
            label="Published"
            value={stats.published_prompts ?? 0}
            detail={(stats.scheduled_prompts ?? 0) + " scheduled"}
            icon={CircleCheck}
          />
          <LiveTile
            tone="coral"
            label="Drafts"
            value={stats.draft_prompts ?? 0}
            detail="Awaiting publication"
            icon={FilePenLine}
          />
          <LiveTile
            tone="lemon"
            label="Premium"
            value={stats.premium_prompts ?? 0}
            detail={(stats.free_prompts ?? 0) + " free"}
            icon={Crown}
          />
        </section>
      ) : (
        <p role="alert">Statistics unavailable. Refresh to retry.</p>
      )}
      <article>
        <div className="pr-tools">
          <div className="tabs">
            <button aria-pressed={!trash} onClick={() => filter("trashed", "")}>
              Library
            </button>
            <button
              aria-pressed={trash}
              onClick={() => filter("trashed", "only")}
            >
              <Trash2 size={14} /> Trash ({stats.trashed_prompts ?? 0})
            </button>
          </div>
          <div className="pr-right">
            {account?.permissions.includes("prompts.create") && (
              <Link href="/admin/prompts/new" className="pr-link-btn primary">
                <Plus size={15} aria-hidden="true" />
                Create Prompt
              </Link>
            )}
            <button
              aria-label="Refresh"
              disabled={loading}
              onClick={() => refresh((n) => n + 1)}
            >
              <RefreshCw size={16} />
            </button>
            <div className="tabs">
              <button
                aria-pressed={!grid}
                aria-label="List view"
                onClick={() => layout(false)}
              >
                <List size={17} />
              </button>
              <button
                aria-pressed={grid}
                aria-label="Grid view"
                onClick={() => layout(true)}
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
        </div>
        <div className="pr-tools">
          <label className="pr-search">
            <Search size={16} />
            <input
              aria-label="Search prompts"
              type="search"
              placeholder="Search prompts, categories or tags"
              maxLength={200}
              value={filters.search || ""}
              onChange={(e) => filter("search", e.target.value)}
            />
          </label>
          {field("status", "All statuses", {
            draft: "Draft",
            published: "Published",
            archived: "Archived",
          })}
          {field(
            "category_id",
            "All categories",
            Object.fromEntries(options.map((c) => [c.id, c.name])),
          )}
          <select
            aria-label="Sort prompts"
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              go(1);
            }}
          >
            {Object.entries(sorts).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
          <button aria-expanded={advanced} onClick={() => expand(!advanced)}>
            <SlidersHorizontal size={15} />
            Filters
          </button>
          {filtered && <button onClick={reset}>Clear filters</button>}
        </div>
        {advanced && (
          <div className="pr-more">
            {field("access_type", "All access", {
              free: "Free",
              premium: "Premium",
            })}
            {field("prompt_type", "All types", {
              standard: "Standard",
              customizable: "Customizable",
            })}
            {field("is_featured", "Featured status", {
              1: "Featured",
              0: "Not featured",
            })}
            {field("is_trending", "Trending status", {
              1: "Trending",
              0: "Not trending",
            })}
            {Object.entries({
              ai_model: "AI model",
              aspect_ratio: "Aspect ratio",
              language: "Language",
              created_by: "Creator ID",
              date_from: "Created from",
              date_to: "Created through",
            }).map(([k, t]) => (
              <label key={k}>
                {t}
                <input
                  type={
                    k.startsWith("date")
                      ? "date"
                      : k === "created_by"
                        ? "number"
                        : "text"
                  }
                  min={k === "created_by" ? 1 : undefined}
                  value={filters[k] || ""}
                  onChange={(e) => filter(k, e.target.value)}
                />
              </label>
            ))}
            {catalogTags.length > 0 && (
              <div className="pr-tags">
                Tags{" "}
                {catalogTags.map((t) => {
                  const id = String(t.id),
                    on = tags.includes(id);
                  return (
                    <button
                      key={id}
                      aria-pressed={on}
                      onClick={() =>
                        filter(
                          "tags",
                          (on
                            ? tags.filter((n) => n !== id)
                            : [...tags, id]
                          ).join(","),
                        )
                      }
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {notice && (
          <p role="status" className="pr-note">
            {notice}
          </p>
        )}
        {error && !loading ? (
          <p role="alert">
            {error} <button onClick={() => refresh((n) => n + 1)}>Retry</button>
          </p>
        ) : loading ? (
          <p className="pr-empty" role="status">
            Loading prompts…
          </p>
        ) : !rows.length ? (
          <div className="pr-empty">
            <Files size={30} />
            <strong>
              {filtered
                ? "No matching prompts"
                : trash
                  ? "Trash is empty"
                  : "No prompts yet"}
            </strong>
            {filtered ? (
              <button onClick={reset}>Clear filters</button>
            ) : (
              !trash && (
                <span>Created and imported prompts will appear here.</span>
              )
            )}
          </div>
        ) : (
          <>
            <div className="pr-tools">
              <label>
                <input
                  type="checkbox"
                  aria-label="Select page"
                  checked={selected.length === rows.length}
                  ref={(el) => {
                    if (el)
                      el.indeterminate =
                        selected.length > 0 && selected.length < rows.length;
                  }}
                  onChange={(e) =>
                    select(e.target.checked ? rows.map((r) => r.id) : [])
                  }
                />{" "}
                {selected.length
                  ? selected.length + " selected"
                  : meta?.total + " prompts"}
              </label>
              {selected.length > 0 && (
                <button
                  className="primary"
                  onClick={() =>
                    open(rows.filter((r) => selected.includes(r.id)))
                  }
                >
                  Actions
                </button>
              )}
            </div>
            <div className={grid ? "pr-grid" : "pr-list"}>
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="pr-row"
                  data-selected={selected.includes(r.id)}
                >
                  <input
                    type="checkbox"
                    aria-label={"Select " + r.title}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, r.id]
                          : selected.filter((i) => i !== r.id),
                      )
                    }
                  />
                  <Thumb row={r} />
                  <div className="pr-name">
                    <button onClick={() => open([r])}>{r.title}</button>
                    <small>
                      {r.category?.name || "Uncategorized"} ·{" "}
                      {r.ai_model || r.prompt_type}{" "}
                      {r.is_featured && <Star size={14} />}{" "}
                      {r.is_trending && <TrendingUp size={14} />}
                    </small>
                  </div>
                  <div className="pr-state">
                    <span data-state={label(r)}>{label(r)}</span>{" "}
                    {r.access_type}
                    {r.status === "published" &&
                      r.has_unpublished_changes &&
                      " · Edited"}
                  </div>
                  <small
                    className="pr-counts"
                    aria-label={`${r.view_count} views, ${r.copy_count} copies, ${r.favorite_count} saves`}
                  >
                    <Eye size={14} />
                    {r.view_count} <Copy size={13} />
                    {r.copy_count} <Heart size={13} />
                    {r.favorite_count}
                  </small>
                  <small className="pr-date" title="Last updated">
                    {new Date(r.updated_at).toLocaleDateString()}
                  </small>
                  <button
                    className="pr-menu"
                    aria-label={"Actions for " + r.title}
                    onClick={() => open([r])}
                  >
                    <Ellipsis size={18} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="pr-tools pr-footer">
          <select
            aria-label="Page size"
            value={limit}
            onChange={(e) => {
              size(+e.target.value);
              go(1);
            }}
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} per page
              </option>
            ))}
          </select>
          <div className="pr-right">
            <button
              aria-label="Previous page"
              disabled={loading || page === 1}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            {page} / {meta?.last_page || 1}
            <button
              aria-label="Next page"
              disabled={loading || page >= (meta?.last_page ?? 1)}
              onClick={() => go(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </article>
      <dialog
        ref={dialog}
        aria-label="Prompt actions"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="pr-tools">
          <h2>{row?.title || targets.length + " selected"}</h2>
          <button
            disabled={busy}
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={16} />
          </button>
        </div>
        {row && !action && (
          <>
            <Thumb row={row} large />
            <p>{row.short_description}</p>
            <small>
              {[
                row.category?.name,
                row.ai_model,
                row.aspect_ratio,
                row.language,
                row.creator?.name,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            <p>{row.tags.map((t) => t.name).join(" · ")}</p>
            {row.is_scheduled && row.published_at && (
              <p>Scheduled for {new Date(row.published_at).toLocaleString()}</p>
            )}
          </>
        )}
        {!action ? (
          <div className="pr-actions">
            {row && (
              <>
                {account?.permissions.includes("prompts.edit") &&
                  !row.trashed &&
                  (row.status === "draft" ||
                    account.permissions.includes("prompts.publish") ||
                    account.permissions.includes("prompts.archive")) && (
                    <Link
                      href={`/admin/prompts/${row.id}/edit`}
                      className="pr-link-btn primary"
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit prompt
                    </Link>
                  )}
                <Link
                  href={`/admin/prompts/${row.id}/edit`}
                  className="pr-link-btn"
                >
                  <Eye size={14} aria-hidden="true" />
                  Preview
                </Link>
                {account?.permissions.includes("prompts.manage-images") &&
                  !row.trashed && (
                    <Link
                      href={`/admin/prompts/${row.id}/edit#pe-images-heading`}
                      className="pr-link-btn"
                    >
                      <ImageIcon size={14} aria-hidden="true" />
                      Manage images
                    </Link>
                  )}
                {account?.permissions.includes("prompts.view-versions") && (
                  <Link
                    href={`/admin/prompts/${row.id}/edit?versions=1`}
                    className="pr-link-btn"
                  >
                    <History size={14} aria-hidden="true" />
                    Version history
                  </Link>
                )}
              </>
            )}
            {available.map((a) => (
              <button
                key={a.key}
                className={a.key === "delete" ? "pr-danger" : ""}
                onClick={() => {
                  choose(a);
                  change("");
                  warn("");
                }}
              >
                {a.label}
              </button>
            ))}
            {!available.length && (
              <p>No actions available for this selection.</p>
            )}
          </div>
        ) : (
          <>
            <p>
              Confirm <b>{action.label}</b> for {targets.length}{" "}
              {row ? "prompt" : "prompts"}?
            </p>
            {action.key === "set_access" && (
              <select
                aria-label="New access"
                value={value}
                onChange={(e) => change(e.target.value)}
              >
                <option value="">Choose access</option>
                <option value="free">Free</option>
                <option value="premium">Premium</option>
              </select>
            )}
            {action.key === "set_category" && (
              <select
                aria-label="New category"
                value={value}
                onChange={(e) => change(e.target.value)}
              >
                <option value="">Choose category</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            {problem && <p role="alert">{problem}</p>}
            <div className="pr-actions">
              <button
                onClick={() => {
                  choose(undefined);
                  warn("");
                }}
                disabled={busy}
              >
                Back
              </button>
              <button
                className="primary"
                onClick={run}
                disabled={busy || (action.key.startsWith("set_") && !value)}
              >
                {busy ? "Saving…" : "Confirm"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
