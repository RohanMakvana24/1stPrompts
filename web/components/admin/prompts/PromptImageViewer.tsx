"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export type ViewerImageItem = {
  src: string;
  alt: string;
  meta?: string;
};

export function PromptImageViewer({
  images,
  index,
  onClose,
  onIndexChange,
}: {
  images: ViewerImageItem[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (nextIndex: number) => void;
}) {
  const isOpen = index !== null && images.length > 0 && index >= 0 && index < images.length;

  useEffect(() => {
    if (!isOpen || index === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft")
        onIndexChange((index - 1 + images.length) % images.length);
      else if (e.key === "ArrowRight")
        onIndexChange((index + 1) % images.length);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, index, images.length, onClose, onIndexChange]);

  if (!isOpen || index === null) return null;
  const current = images[index];

  return (
    <div
      className="pe-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Preview image viewer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pe-lightbox-panel">
        <div className="pe-lightbox-head">
          <span>
            {index + 1} / {images.length}
            {current.meta ? ` · ${current.meta}` : ""}
          </span>
          <button
            type="button"
            className="pe-icon-btn"
            aria-label="Close image viewer"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pe-lightbox-stage">
          {images.length > 1 && (
            <button
              type="button"
              className="pe-lightbox-nav is-prev"
              aria-label="Previous image"
              onClick={() =>
                onIndexChange((index - 1 + images.length) % images.length)
              }
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.src}
            alt={current.alt}
            className="pe-lightbox-img"
          />

          {images.length > 1 && (
            <button
              type="button"
              className="pe-lightbox-nav is-next"
              aria-label="Next image"
              onClick={() => onIndexChange((index + 1) % images.length)}
            >
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
