"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, RefreshCw, Search, X } from "lucide-react";
import type { AdminTag } from "@/lib/taxonomy";

export function PromptTagSelector({
  tags,
  loading,
  error,
  selectedIds,
  disabled,
  canManageTags,
  fieldError,
  onRetry,
  onChange,
}: {
  tags: AdminTag[];
  loading: boolean;
  error: string;
  selectedIds: number[];
  disabled: boolean;
  canManageTags: boolean;
  fieldError?: string;
  onRetry: () => void;
  onChange: (ids: number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => {
    const map = new Map<number, AdminTag>();
    tags.forEach((t) => map.set(t.id, t));
    return map;
  }, [tags]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tags
      .filter((t) => !t.trashed)
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.slug.includes(q));
  }, [tags, query]);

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

  function toggle(id: number) {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  return (
    <div className="pe-field" ref={containerRef}>
      <div className="pe-label-row">
        <label htmlFor="prompt-tag-search">Tags</label>
        {canManageTags && (
          <Link
            href="/admin/tags"
            target="_blank"
            rel="noopener noreferrer"
            className="pe-inline-link"
          >
            Manage <ExternalLink size={12} aria-hidden="true" />
          </Link>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="pe-chip-list" aria-label="Selected tags">
          {selectedIds.map((id) => {
            const tag = byId.get(id);
            return (
              <span key={id} className="pe-chip">
                <span>{tag?.name ?? `Tag #${id}`}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${tag?.name ?? `tag ${id}`}`}
                  onClick={() => toggle(id)}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="pe-search-input-wrap">
        <Search size={14} aria-hidden="true" />
        <input
          id="prompt-tag-search"
          type="search"
          disabled={disabled || loading}
          placeholder={loading ? "Loading tags..." : "Search & select tags..."}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <div className="pe-dropdown" role="listbox" aria-multiselectable="true">
          <div className="pe-dropdown-list">
            {filtered.map((tag) => {
              const isSelected = selectedIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`pe-dropdown-item${isSelected ? " is-selected" : ""}`}
                  onClick={() => toggle(tag.id)}
                >
                  <span className="pe-cat-option">
                    <span>{tag.name}</span>
                    {!tag.is_active && (
                      <em className="pe-tag-inactive">Inactive</em>
                    )}
                  </span>
                  {isSelected && <Check size={14} aria-hidden="true" />}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="pe-dropdown-empty">No matching tags.</p>
            )}
          </div>
        </div>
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
