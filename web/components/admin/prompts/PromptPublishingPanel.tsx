"use client";

import { useState } from "react";
import {
  Archive,
  CalendarClock,
  Copy,
  Crown,
  EyeOff,
  RotateCcw,
  Save,
  Send,
  Star,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { AdminPromptDetail, PromptFormState } from "@/lib/admin-prompts";
import {
  getLocalTimezoneLabel,
  localDateTimeToIso,
} from "@/lib/prompt-validation";

export function PromptPublishingPanel({
  prompt,
  form,
  isNew,
  dirty,
  busy,
  canEdit,
  canPublish,
  canArchive,
  canDuplicate,
  canDelete,
  canRestore,
  canManageFeatured,
  canManageTrending,
  canManageAccess,
  canReorder,
  canOpenVersions,
  onChange,
  onSaveDraft,
  onPublish,
  onSchedulePublish,
  onUnpublish,
  onArchive,
  onUnarchive,
  onDuplicate,
  onDelete,
  onRestore,
  onOpenVersions,
  onQuickToggle,
}: {
  prompt: AdminPromptDetail | null;
  form: PromptFormState;
  isNew: boolean;
  dirty: boolean;
  busy: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canDuplicate: boolean;
  canDelete: boolean;
  canRestore: boolean;
  canManageFeatured: boolean;
  canManageTrending: boolean;
  canManageAccess: boolean;
  canReorder: boolean;
  canOpenVersions: boolean;
  onChange: <K extends keyof PromptFormState>(
    key: K,
    value: PromptFormState[K],
  ) => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  onSchedulePublish: (iso: string) => void;
  onUnpublish: () => void;
  onArchive: () => void;
  onUnarchive: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onOpenVersions: () => void;
  onQuickToggle: (
    kind: "featured" | "trending" | "access",
    value: boolean | "free" | "premium",
  ) => void;
}) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("10:00");
  const [scheduleError, setScheduleError] = useState("");

  const statusLabel = prompt?.trashed
    ? "Trashed"
    : prompt?.is_scheduled
      ? "Scheduled"
      : prompt?.status === "published"
        ? "Published"
        : prompt?.status === "archived"
          ? "Archived"
          : "Draft";

  const isCustomizable = form.prompt_type === "customizable";
  const hasSchema = Boolean(
    Array.isArray(prompt?.draft_version?.customization_schema?.fields) &&
      (prompt?.draft_version?.customization_schema?.fields as unknown[]).length >
        0,
  );
  const publishBlockedBySchema = isCustomizable && !hasSchema;

  function submitSchedule() {
    setScheduleError("");
    const { iso, error } = localDateTimeToIso(scheduleDate, scheduleTime);
    if (error || !iso) {
      setScheduleError(error ?? "Invalid schedule date.");
      return;
    }
    setScheduleOpen(false);
    onSchedulePublish(iso);
  }

  return (
    <section className="pe-card" aria-labelledby="pe-pub-heading">
      <div className="pe-card-head">
        <h2 id="pe-pub-heading">Publishing & Visibility</h2>
        <span className={`pe-status-pill is-${statusLabel.toLowerCase()}`}>
          {statusLabel}
        </span>
      </div>

      {prompt?.is_scheduled && prompt.published_at && (
        <p className="pe-note-inline">
          <CalendarClock size={14} aria-hidden="true" />
          Scheduled for {new Date(prompt.published_at).toLocaleString()} (
          {getLocalTimezoneLabel()})
        </p>
      )}

      {prompt?.has_unpublished_changes && prompt.status === "published" && (
        <p className="pe-note-inline is-warn">
          You have unpublished draft changes. The live prompt remains unchanged
          until you publish.
        </p>
      )}

      {dirty && (
        <p className="pe-note-inline is-warn">Unsaved changes in this editor.</p>
      )}

      <div className="pe-action-stack">
        {canEdit && !prompt?.trashed && (
          <button
            type="button"
            className="pe-btn"
            disabled={busy}
            onClick={onSaveDraft}
          >
            <Save size={15} aria-hidden="true" />
            <span>{isNew ? "Save Draft" : "Save Changes"}</span>
          </button>
        )}

        {canPublish && !prompt?.trashed && prompt?.status !== "archived" && (
          <>
            <button
              type="button"
              className="pe-btn is-primary"
              disabled={busy || publishBlockedBySchema}
              title={
                publishBlockedBySchema
                  ? "Customizable prompts require a Phase 5 dynamic schema before publishing."
                  : undefined
              }
              onClick={onPublish}
            >
              <Send size={15} aria-hidden="true" />
              <span>
                {prompt?.status === "published"
                  ? "Publish Changes"
                  : "Publish Now"}
              </span>
            </button>

            <button
              type="button"
              className="pe-btn"
              disabled={busy || publishBlockedBySchema}
              onClick={() => {
                setScheduleError("");
                setScheduleOpen((v) => !v);
              }}
            >
              <CalendarClock size={15} aria-hidden="true" />
              <span>Schedule Publish</span>
            </button>
          </>
        )}

        {scheduleOpen && (
          <div className="pe-schedule-box">
            <div className="pe-two-col">
              <div className="pe-field">
                <label htmlFor="pe-sched-date">Date</label>
                <input
                  id="pe-sched-date"
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                />
              </div>
              <div className="pe-field">
                <label htmlFor="pe-sched-time">Time</label>
                <input
                  id="pe-sched-time"
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                />
              </div>
            </div>
            <small className="pe-subhint">
              Timezone: {getLocalTimezoneLabel()}
            </small>
            {scheduleError && (
              <p className="pe-error" role="alert">
                {scheduleError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className="pe-btn is-primary flex-1"
                disabled={busy}
                onClick={submitSchedule}
              >
                Confirm Schedule
              </button>
              <button
                type="button"
                className="pe-btn"
                onClick={() => setScheduleOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="pe-divider" />

      <div className="pe-field">
        <span className="pe-label-text">Access Type</span>
        <div className="pe-two-col">
          <button
            type="button"
            disabled={busy || !canManageAccess}
            aria-pressed={form.access_type === "free"}
            className={`pe-type-btn${form.access_type === "free" ? " is-active" : ""}`}
            onClick={() => {
              onChange("access_type", "free");
              if (!isNew && prompt) onQuickToggle("access", "free");
            }}
          >
            <strong>Free</strong>
          </button>
          <button
            type="button"
            disabled={busy || !canManageAccess}
            aria-pressed={form.access_type === "premium"}
            className={`pe-type-btn${form.access_type === "premium" ? " is-active" : ""}`}
            onClick={() => {
              onChange("access_type", "premium");
              if (!isNew && prompt) onQuickToggle("access", "premium");
            }}
          >
            <strong>
              <Crown size={13} className="inline mr-1" aria-hidden="true" />
              Premium
            </strong>
          </button>
        </div>
      </div>

      <div className="pe-toggles">
        <label className="pe-toggle-row">
          <input
            type="checkbox"
            disabled={busy || !canManageFeatured}
            checked={form.is_featured}
            onChange={(e) => {
              const next = e.target.checked;
              onChange("is_featured", next);
              if (!isNew && prompt) onQuickToggle("featured", next);
            }}
          />
          <Star size={14} aria-hidden="true" />
          <span>Featured prompt</span>
        </label>

        <label className="pe-toggle-row">
          <input
            type="checkbox"
            disabled={busy || !canManageTrending}
            checked={form.is_trending}
            onChange={(e) => {
              const next = e.target.checked;
              onChange("is_trending", next);
              if (!isNew && prompt) onQuickToggle("trending", next);
            }}
          />
          <TrendingUp size={14} aria-hidden="true" />
          <span>Trending prompt</span>
        </label>
      </div>

      {canReorder && (
        <div className="pe-field">
          <label htmlFor="pe-sort-order">Custom Sort Order</label>
          <input
            id="pe-sort-order"
            type="number"
            min={0}
            max={1000000}
            disabled={busy}
            value={form.sort_order}
            onChange={(e) => onChange("sort_order", e.target.value)}
          />
        </div>
      )}

      {!isNew && prompt && (
        <>
          <div className="pe-divider" />
          <div className="pe-secondary-actions">
            {canOpenVersions && (
              <button
                type="button"
                className="pe-btn"
                disabled={busy}
                onClick={onOpenVersions}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Version History</span>
              </button>
            )}

            {canDuplicate && !prompt.trashed && (
              <button
                type="button"
                className="pe-btn"
                disabled={busy}
                onClick={onDuplicate}
              >
                <Copy size={14} aria-hidden="true" />
                <span>Duplicate</span>
              </button>
            )}

            {canPublish && !prompt.trashed && prompt.status === "published" && (
              <button
                type="button"
                className="pe-btn"
                disabled={busy}
                onClick={onUnpublish}
              >
                <EyeOff size={14} aria-hidden="true" />
                <span>Unpublish</span>
              </button>
            )}

            {canArchive && !prompt.trashed && prompt.status !== "archived" && (
              <button
                type="button"
                className="pe-btn"
                disabled={busy}
                onClick={onArchive}
              >
                <Archive size={14} aria-hidden="true" />
                <span>Archive</span>
              </button>
            )}

            {canArchive && !prompt.trashed && prompt.status === "archived" && (
              <button
                type="button"
                className="pe-btn"
                disabled={busy}
                onClick={onUnarchive}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Return to Draft</span>
              </button>
            )}

            {canRestore && prompt.trashed && (
              <button
                type="button"
                className="pe-btn is-primary"
                disabled={busy}
                onClick={onRestore}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Restore as Draft</span>
              </button>
            )}

            {canDelete && !prompt.trashed && (
              <button
                type="button"
                className="pe-btn is-danger"
                disabled={busy}
                onClick={onDelete}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Move to Trash</span>
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
