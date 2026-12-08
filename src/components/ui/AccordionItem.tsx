"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";

interface AccordionItemProps {
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

export function AccordionItem({
  title,
  badge,
  subtitle,
  children,
  defaultOpen = false,
}: AccordionItemProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/70 dark:border-zinc-600/50 bg-stone-50/90 dark:bg-zinc-700/60 shadow-sm">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className="flex w-full items-start justify-between gap-3 p-4 text-left cursor-pointer active:scale-[0.995] transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {badge}
            <h3 className="text-base font-semibold text-zinc-800 dark:text-zinc-100 leading-snug">
              {title}
            </h3>
          </div>
          {subtitle && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-1">
              {subtitle}
            </p>
          )}
        </div>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 28 }}
          className="mt-1 shrink-0 text-zinc-400"
        >
          <ChevronDown className="h-5 w-5" />
        </motion.span>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="overflow-hidden"
          >
            <div className="border-t border-zinc-200/60 dark:border-zinc-700/50 px-4 py-3.5 text-sm text-zinc-700 dark:text-zinc-200 space-y-3">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
