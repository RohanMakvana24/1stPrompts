"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export type Inputs = {
  values: Record<string, string>;
  media: Record<string, number>;
};
type Draft = {
  id: number;
  name: string;
  version: number;
  revision: number;
  inputs: Inputs;
};

export function OfferDrafts({
  base,
  version,
  inputs,
  restore,
  disabled,
}: {
  base: string;
  version: number;
  inputs: Inputs;
  restore: (data: Inputs | null) => void;
  disabled: boolean;
}) {
  const [items, setItems] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<Draft>();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get<Draft[]>(base + "/drafts", {
        signal: controller.signal,
        cache: "no-store",
      })
      .then((data) => {
        if (!controller.signal.aborted) setItems(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load drafts. Reload to retry.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [base]);
  function select(draft?: Draft) {
    setSelected(draft);
    setName(draft?.name ?? "");
    setMessage("");
    if (draft && draft.version !== version) {
      setMessage(
        "This draft belongs to an earlier template. Start a new draft or delete the old one.",
      );
      return;
    }
    restore(draft?.inputs ?? null);
  }
  async function save(asNew = false) {
    const current = asNew ? undefined : selected;
    setBusy(true);
    setMessage("");
    try {
      const result = await api.post<{ id: number }>(base + "/drafts", {
        ...inputs,
        version,
        name: name.trim(),
        draft_id: current?.id,
        revision: current?.revision,
      });
      const saved = {
        id: result.id,
        version,
        name: name.trim(),
        revision: (current?.revision ?? 0) + 1,
        inputs,
      };
      setItems([saved, ...items.filter((d) => d.id !== result.id)]);
      setSelected(saved);
      setMessage("Draft saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save draft.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!selected || !confirm("Delete this saved draft?")) return;
    setBusy(true);
    try {
      await api.delete(
        base + "/drafts/" + selected.id + "?revision=" + selected.revision,
      );
      setItems(items.filter((d) => d.id !== selected.id));
      select();
      setMessage("Draft deleted.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not delete draft.");
    } finally {
      setBusy(false);
    }
  }
  const stale = selected && selected.version !== version;
  return (
    <fieldset
      disabled={busy || disabled}
      className="min-w-0 space-y-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm"
    >
      <label className="block font-semibold">
        Saved drafts
        <select
          className="mt-1 w-full rounded-lg border p-2 font-normal"
          value={selected?.id ?? ""}
          onChange={(e) =>
            select(items.find((d) => d.id === Number(e.target.value)))
          }
        >
          <option value="">New draft</option>
          {items.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <input
        className="w-full rounded-lg border p-2"
        aria-label="Draft name"
        placeholder="Draft name, e.g. Weekend special"
        maxLength={100}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setMessage("");
        }}
      />
      <div className="flex flex-wrap gap-3 font-semibold text-blue-700 [&>button]:min-h-9 [&>button:disabled]:opacity-50">
        <button
          type="button"
          disabled={!name.trim() || stale}
          onClick={() => save()}
        >
          {selected ? "Update draft" : "Save draft"}
        </button>
        {selected && (
          <>
            <button
              type="button"
              disabled={!name.trim() || stale}
              onClick={() => save(true)}
            >
              Save as new
            </button>
            <button
              type="button"
              className="ml-auto text-red-700"
              onClick={remove}
            >
              Delete draft
            </button>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}
