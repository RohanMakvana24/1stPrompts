"use client";

import { useEffect, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import {
  fetchPromptVersionDetail,
  fetchPromptVersions,
  restorePromptVersion,
  type AdminPromptVersion,
} from "@/lib/admin-prompts";

function computeLineDiff(oldText: string, newText: string) {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const max = Math.max(oldLines.length, newLines.length);
  const rows: { type: "same" | "add" | "del"; text: string }[] = [];

  for (let i = 0; i < max; i++) {
    const a = oldLines[i];
    const b = newLines[i];
    if (a === b && a !== undefined) {
      rows.push({ type: "same", text: a });
    } else {
      if (a !== undefined) rows.push({ type: "del", text: a });
      if (b !== undefined) rows.push({ type: "add", text: b });
    }
  }
  return rows;
}

export function PromptVersionHistory({
  promptId,
  currentDraftText,
  canRestore,
  open,
  onClose,
  onRestored,
  onNotify,
}: {
  promptId: number;
  currentDraftText: string;
  canRestore: boolean;
  open: boolean;
  onClose: () => void;
  onRestored: () => void;
  onNotify: (message: string, tone?: "ok" | "error") => void;
}) {
  const [versions, setVersions] = useState<AdminPromptVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AdminPromptVersion | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetchPromptVersions(promptId, 1, 50);
        if (!alive) return;
        setVersions(res.data);
      } catch (e) {
        if (!alive) return;
        setError(
          e instanceof Error ? e.message : "Could not load version history.",
        );
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [open, promptId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  async function inspect(version: AdminPromptVersion) {
    setDetailLoading(true);
    setShowDiff(false);
    try {
      const detail = await fetchPromptVersionDetail(promptId, version.id);
      setSelected(detail);
    } catch (e) {
      setSelected(version);
      onNotify(
        e instanceof Error ? e.message : "Unable to load version content.",
        "error",
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleRestore(version: AdminPromptVersion) {
    if (
      !window.confirm(
        `Restore version #${version.version_number} as a new draft revision? This will not auto-publish it.`,
      )
    ) {
      return;
    }
    setRestoring(true);
    try {
      await restorePromptVersion(
        promptId,
        version.id,
        `Restored from version #${version.version_number}`,
      );
      onNotify(`Version #${version.version_number} restored as a new draft.`);
      onRestored();
      onClose();
    } catch (e) {
      onNotify(
        e instanceof Error ? e.message : "Could not restore version.",
        "error",
      );
    } finally {
      setRestoring(false);
    }
  }

  if (!open) return null;

  const diffRows =
    selected && showDiff && selected.template_content !== undefined
      ? computeLineDiff(selected.template_content, currentDraftText)
      : [];

  return (
    <div
      className="pe-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Prompt version history"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pe-drawer">
        <div className="pe-drawer-head">
          <div>
            <h2>Version History</h2>
            <span className="pe-hint">
              Historical versions are preserved. Restoring creates a new draft.
            </span>
          </div>
          <button
            type="button"
            className="pe-icon-btn"
            aria-label="Close version history"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pe-drawer-body">
          {loading ? (
            <p className="pe-hint p-4">Loading versions...</p>
          ) : error ? (
            <p className="pe-error p-4" role="alert">
              {error}
            </p>
          ) : versions.length === 0 ? (
            <p className="pe-hint p-4">No versions recorded yet.</p>
          ) : (
            <div className="pe-ver-list">
              {versions.map((v) => {
                const isActive = selected?.id === v.id;
                return (
                  <div
                    key={v.id}
                    className={`pe-ver-item${isActive ? " is-active" : ""}`}
                  >
                    <div className="pe-ver-head">
                      <strong>v{v.version_number}</strong>
                      {v.is_published && (
                        <span className="pe-status-pill is-published">
                          Published
                        </span>
                      )}
                      {v.is_draft && (
                        <span className="pe-status-pill is-draft">Draft</span>
                      )}
                    </div>
                    <small className="pe-subhint">
                      {v.creator?.name ?? "System"} ·{" "}
                      {v.created_at
                        ? new Date(v.created_at).toLocaleString()
                        : "—"}
                    </small>
                    {v.change_notes && (
                      <p className="pe-ver-notes">{v.change_notes}</p>
                    )}
                    <div className="flex gap-2 mt-2">
                      <button
                        type="button"
                        className="pe-tool-btn"
                        onClick={() => void inspect(v)}
                      >
                        View
                      </button>
                      {canRestore && (
                        <button
                          type="button"
                          className="pe-tool-btn"
                          disabled={restoring}
                          onClick={() => void handleRestore(v)}
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          Restore as draft
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selected && (
            <div className="pe-ver-detail">
              <div className="pe-card-head">
                <strong>Version #{selected.version_number}</strong>
                {selected.template_content !== undefined && (
                  <button
                    type="button"
                    className="pe-tool-btn"
                    aria-pressed={showDiff}
                    onClick={() => setShowDiff((v) => !v)}
                  >
                    {showDiff ? "Show Content" : "Compare with Draft"}
                  </button>
                )}
              </div>

              {detailLoading ? (
                <p className="pe-hint">Loading version details...</p>
              ) : selected.template_content === undefined ? (
                <p className="pe-hint">
                  Template content is restricted for your role.
                </p>
              ) : showDiff ? (
                <pre className="pe-diff">
                  {diffRows.map((row, idx) => (
                    <div key={idx} className={`pe-diff-line is-${row.type}`}>
                      <span>
                        {row.type === "add"
                          ? "+"
                          : row.type === "del"
                            ? "−"
                            : " "}
                      </span>
                      {row.text || " "}
                    </div>
                  ))}
                </pre>
              ) : (
                <>
                  <pre className="pe-ver-pre">
                    {selected.template_content}
                  </pre>
                  {selected.negative_prompt && (
                    <div className="mt-2">
                      <small className="pe-subhint">Negative prompt:</small>
                      <pre className="pe-ver-pre">
                        {selected.negative_prompt}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
