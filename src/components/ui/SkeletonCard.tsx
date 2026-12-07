"use client";

import React from "react";
import { motion } from "framer-motion";

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-zinc-200/60 dark:border-zinc-700/50 bg-stone-100/80 dark:bg-zinc-800/70 p-4 space-y-3 shadow-sm"
    >
      <div className="flex items-center gap-2">
        <div className="h-5 w-24 rounded-full bg-zinc-200 dark:bg-zinc-700 animate-pulse" />
        <div className="h-5 w-20 rounded-full bg-zinc-200/80 dark:bg-zinc-700/80 animate-pulse" />
      </div>
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3.5 rounded-lg bg-zinc-200/80 dark:bg-zinc-700/80 animate-pulse"
          style={{ width: idx === lines - 1 ? "68%" : "100%" }}
        />
      ))}
    </motion.div>
  );
}
