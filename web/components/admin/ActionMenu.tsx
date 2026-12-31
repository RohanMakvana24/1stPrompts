"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, type LucideIcon } from "lucide-react";

export type ActionMenuItem = {
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
};

export function ActionMenu({
  items,
  label = "Row actions",
}: {
  items: ActionMenuItem[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; flip: boolean }>(
    { top: 0, left: 0, flip: false },
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleItems = items.filter(Boolean);

  useEffect(() => {
    if (!open) return;

    const close = () => setOpen(false);
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!visibleItems.length) return null;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 180;
      const estimatedHeight = visibleItems.length * 36 + 16;
      const spaceBelow = window.innerHeight - rect.bottom;
      const flip = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
      const left = Math.max(
        8,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
      );
      const top = flip ? rect.top - 6 : rect.bottom + 6;
      setPos({ top, left, flip });
    }
    setOpen(true);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="cb-action-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        <MoreVertical size={16} aria-hidden="true" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="cb-action-menu"
            style={{
              top: pos.top,
              left: pos.left,
              transform: pos.flip ? "translateY(-100%)" : undefined,
            }}
          >
            {visibleItems.map((item, i) => {
              const Icon = item.icon;
              const needsDivider =
                item.danger && i > 0 && !visibleItems[i - 1].danger;
              return (
                <div key={item.label}>
                  {needsDivider && <div className="cb-action-divider" />}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    className={`cb-action-item${item.danger ? " is-danger" : ""}`}
                    onClick={() => {
                      setOpen(false);
                      item.onClick();
                    }}
                  >
                    {Icon && (
                      <Icon
                        size={15}
                        className="shrink-0 opacity-75"
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
