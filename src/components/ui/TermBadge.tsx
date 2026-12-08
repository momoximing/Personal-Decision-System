"use client";

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { resolveTermEntry } from "@/lib/term-glossary";
import { cn } from "@/lib/utils";

interface TermBadgeProps {
  term: string;
  children: React.ReactNode;
  className?: string;
  titleOverride?: string;
  descOverride?: string;
}

interface PopoverCoords {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  arrowLeft: number;
  placement: "above" | "below";
}

const OPEN_EVENT = "termbadge:open";

export function TermBadge({
  term,
  children,
  className,
  titleOverride,
  descOverride,
}: TermBadgeProps) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const entry = resolveTermEntry(term, titleOverride);
  const displayTitle = titleOverride ?? entry.title;
  const displayDesc = descOverride ?? entry.desc;

  const computeCoords = () => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;

    const rect = el.getBoundingClientRect();
    const shellEl = el.closest("[data-mobile-shell]");
    const container = shellEl
      ? shellEl.getBoundingClientRect()
      : {
          left: 0,
          right: window.innerWidth,
          top: 0,
          bottom: window.innerHeight,
          width: window.innerWidth,
        };

    const margin = 12;
    const width = Math.min(264, Math.max(180, container.width - margin * 2));
    const center = rect.left + rect.width / 2;
    let left = center - width / 2;
    left = Math.max(container.left + margin, Math.min(left, container.right - width - margin));

    const arrowLeft = Math.max(14, Math.min(width - 14, center - left));
    const spaceBelow = container.bottom - rect.bottom;
    const spaceAbove = rect.top - container.top;
    const placeAbove = spaceBelow < 128 && spaceAbove > 120;

    setCoords({
      left,
      top: placeAbove ? undefined : rect.bottom + 8,
      bottom: placeAbove ? window.innerHeight - rect.top + 8 : undefined,
      width,
      arrowLeft,
      placement: placeAbove ? "above" : "below",
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleOtherOpen = (e: Event) => {
      const custom = e as CustomEvent<string>;
      if (custom.detail !== id) {
        setOpen(false);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    const handleScrollOrResize = () => {
      setOpen(false);
    };

    window.addEventListener(OPEN_EVENT, handleOtherOpen);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      window.removeEventListener(OPEN_EVENT, handleOtherOpen);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, id]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const next = !open;
    if (next) {
      window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    }
    setOpen(next);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-label={`${displayTitle}（点击查看说明）`}
        className={cn(
          "cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 active:scale-[0.97] transition-transform",
          className
        )}
      >
        {children}
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              width: `${coords.width}px`,
              zIndex: 80,
            }}
            className="rounded-2xl border border-zinc-200/90 dark:border-zinc-600/80 bg-zinc-50/98 dark:bg-zinc-800/98 p-3 shadow-lg backdrop-blur-md text-left"
          >
            <div
              style={{ left: `${coords.arrowLeft - 5}px` }}
              className={cn(
                "absolute h-2.5 w-2.5 rotate-45 border-zinc-200/90 dark:border-zinc-600/80 bg-zinc-50 dark:bg-zinc-800",
                coords.placement === "below"
                  ? "-top-1.5 border-l border-t"
                  : "-bottom-1.5 border-r border-b"
              )}
            />
            <div className="relative space-y-1">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {displayTitle}
              </div>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                {displayDesc}
              </p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
