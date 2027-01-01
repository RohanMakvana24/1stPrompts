"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, ChevronDown, ExternalLink, RefreshCw, Search } from "lucide-react";
import type { AdminCategory } from "@/lib/taxonomy";

export function PromptCategorySelector({
  categories,
  loading,
  error,
  value,
  disabled,
  canManageCategories,
  fieldError,
  onRetry,
  onChange,
}: {
  categories: AdminCategory[];
  loading: boolean;
  error: string;
  value: string;
  disabled: boolean;
  canManageCategories: boolean;
  fieldError?: string;
  onRetry: () => void;
  onChange: (categoryId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => {
    const map = new Map<number, AdminCategory>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const flatOptions = useMemo(() => {
    const getPath = (cat: AdminCategory): string => {
      const parts = [cat.name];
      let currentParentId = cat.parent_id;
      let guard = 0;
      while (currentParentId && guard < 12) {
        const parent = byId.get(currentParentId);
        if (!parent) break;
        parts.unshift(parent.name);
        currentParentId = parent.parent_id;
        guard++;
      }
      return parts.join(" / ");
    };

    const q = query.trim().toLowerCase();
    return categories
      .filter((c) => !c.trashed)
      .map((c) => ({
        category: c,
        path: getPath(c),
        depth: c.parent_id ? 1 : 0,
      }))
      .filter((item) => !q || item.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, [categories, byId, query]);

  const selected = value ? byId.get(Number(value)) : undefined;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="pe-field" ref={containerRef}>
      <div className="pe-label-row">
        <label htmlFor="prompt-category-trigger">Category</label>
        {canManageCategories && (
          <Link
            href="/admin/categories"
            target="_blank"
            rel="noopener noreferrer"
            className="pe-inline-link"
          >
            Manage <ExternalLink size={12} aria-hidden="true" />
          </Link>
        )}
      </div>

      <button
        id="prompt-category-trigger"
        type="button"
        disabled={disabled || loading}
        className="pe-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="truncate">
          {loading
            ? "Loading categories..."
            : selected
              ? selected.name
              : "Select category"}
        </span>
        <ChevronDown
          size={15}
          className={`pe-chevron${open ? " is-open" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="pe-dropdown" role="listbox" aria-label="Categories">
          <div className="pe-dropdown-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              placeholder="Search categories..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="pe-dropdown-list">
            <button
              type="button"
              role="option"
              aria-selected={!value}
              className={`pe-dropdown-item${!value ? " is-selected" : ""}`}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <span>Uncategorized</span>
              {!value && <Check size={14} aria-hidden="true" />}
            </button>

            {flatOptions.map(({ category, path }) => {
              const isSelected = String(category.id) === value;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`pe-dropdown-item${isSelected ? " is-selected" : ""}`}
                  onClick={() => {
                    onChange(String(category.id));
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span className="pe-cat-option">
                    <span>{path}</span>
                    {!category.is_active && (
                      <em className="pe-tag-inactive">Inactive</em>
                    )}
                  </span>
                  {isSelected && <Check size={14} aria-hidden="true" />}
                </button>
              );
            })}

            {flatOptions.length === 0 && (
              <p className="pe-dropdown-empty">No matching categories.</p>
            )}
          </div>
        </div>
      )}

      {selected && !selected.is_active && (
        <p className="pe-note-inline is-warn" role="status">
          <AlertTriangle size={13} aria-hidden="true" />
          This category is inactive. Publishing requires an active category and
          active parent chain.
        </p>
      )}
      {error && (
        <p className="pe-error" role="alert">
          <span>{error}</span>{" "}
          <button
            type="button"
            className="pe-inline-link inline-flex items-center gap-1"
            disabled={loading}
            onClick={onRetry}
          >
            <RefreshCw size={12} aria-hidden="true" />
            Retry
          </button>
        </p>
      )}
      {fieldError && (
        <p className="pe-error" role="alert">
          {fieldError}
        </p>
      )}
    </div>
  );
}
