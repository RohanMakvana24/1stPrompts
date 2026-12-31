"use client";
import { useEffect, useState } from "react";
import { Check, GripVertical, ImagePlus, X } from "lucide-react";
import { ICON_MAP } from "@/components/CategoryBar";
import { CATEGORY_ICONS } from "@/lib/taxonomy";

export function IconPicker({
  value,
  choose,
}: {
  value: string;
  choose: (name: string) => void;
}) {
  const [query, search] = useState("");
  const icons = CATEGORY_ICONS.filter((k) =>
    k.includes(query.trim().toLowerCase()),
  );
  return (
    <fieldset className="mb-4">
      <legend>Icon {value && `· ${value}`}</legend>
      <input
        className="my-2 w-full"
        type="search"
        aria-label="Search icons"
        placeholder="Search icons"
        value={query}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      <div className="icon-picker">
        <button
          type="button"
          aria-label="Clear icon"
          title="No icon"
          aria-pressed={!value}
          onClick={() => choose("")}
        >
          <X size={17} />
        </button>
        {icons.map((k) => {
          const Icon = ICON_MAP[k];
          return (
            <button
              key={k}
              type="button"
              title={k}
              aria-label={k}
              aria-pressed={value === k}
              onClick={() => choose(k)}
            >
              <Icon size={18} />
              {value === k && <Check size={10} />}
            </button>
          );
        })}
      </div>
      {!icons.length && <small>No matching icons</small>}
    </fieldset>
  );
}

export function CoverPicker({
  file,
  existing,
  choose,
}: {
  file: File | null;
  existing?: string | null;
  choose: (f: File | null) => void;
}) {
  const [preview, setPreview] = useState("");
  const [error, fail] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    queueMicrotask(() => setPreview(url));
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function pick(f?: File) {
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 5242880
    ) {
      fail("Choose a JPEG, PNG or WebP up to 5 MB.");
      return;
    }
    fail("");
    choose(f);
  }
  return (
    <div className="my-3">
      <label
        className="cover-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files[0]);
        }}
      >
        {(file ? preview : existing) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="h-24 rounded-xl object-cover"
            src={file ? preview : (existing ?? "")}
            alt="Category cover preview"
          />
        ) : (
          <ImagePlus />
        )}
        <span>{file?.name || "Drop a cover here or choose a file"}</span>
        <small>JPEG, PNG or WebP · 5 MB max</small>
        <input
          type="file"
          className="sr-only"
          aria-label="Choose cover image"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {file && (
        <button type="button" onClick={() => choose(null)}>
          Discard selected file
        </button>
      )}
    </div>
  );
}

type OrderedRow = {
  id: number;
  name: string;
  parent_id?: number | null;
  sort_order: number;
  trashed: boolean;
};
export function siblings(rows: OrderedRow[], item: OrderedRow) {
  return rows.filter((r) => !r.trashed && r.parent_id === item.parent_id);
}
export function orderChange(group: OrderedRow[], from: number, to: number) {
  const a = group.findIndex((r) => r.id === from),
    b = group.findIndex((r) => r.id === to);
  if (a < 0 || b < 0 || a === b) return [];
  const ordered = group.slice();
  ordered.splice(b, 0, ...ordered.splice(a, 1));
  let previous = -1;
  return ordered.map((r, i) => {
    previous = Math.max(previous + 1, group[i].sort_order);
    return { id: r.id, sort_order: previous };
  });
}
const dragType = "application/x-taxonomy-row";
export function Grip({ item }: { item: OrderedRow }) {
  return (
    <span
      aria-hidden
      draggable
      className="inline-flex cursor-grab"
      title="Drag to reorder within this group"
      onDragStart={(e) => {
        e.dataTransfer.setData(dragType, String(item.id));
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <GripVertical size={17} />
    </span>
  );
}
export function dropTarget(move: (id: number) => void) {
  return {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes(dragType)) e.preventDefault();
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = Number(e.dataTransfer.getData(dragType));
      if (id) move(id);
    },
  };
}
