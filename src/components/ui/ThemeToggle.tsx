"use client";

import React, { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? resolvedTheme === "dark" : false;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      aria-label={isDark ? "切换至日间模式" : "切换至夜间模式"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative inline-flex h-9 items-center gap-1 rounded-full border border-zinc-200/80 dark:border-zinc-700/70 bg-zinc-100/90 dark:bg-zinc-800/90 p-1 shadow-sm cursor-pointer select-none"
    >
      <span
        className={cn(
          "relative z-10 flex h-7 w-7 items-center justify-center rounded-full transition-colors",
          !isDark ? "text-amber-700" : "text-zinc-400"
        )}
      >
        {!isDark && (
          <motion.span
            layoutId="themeToggleKnob"
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
            className="absolute inset-0 rounded-full bg-stone-50 shadow-sm border border-zinc-200/70"
          />
        )}
        <motion.span
          animate={{ rotate: !isDark ? 0 : -45, scale: !isDark ? 1 : 0.9 }}
          transition={{ type: "spring", stiffness: 400, damping: 24 }}
          className="relative z-10"
        >
          <Sun className="h-4 w-4" />
        </motion.span>
      </span>

      <span
        className={cn(
          "relative z-10 flex h-7 w-7 items-center justify-center rounded-full transition-colors",
          isDark ? "text-amber-200" : "text-zinc-400"
        )}
      >
        {isDark && (
          <motion.span
            layoutId="themeToggleKnob"
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
            className="absolute inset-0 rounded-full bg-zinc-700 shadow-sm border border-zinc-600/60"
          />
        )}
        <motion.span
          animate={{ rotate: isDark ? 0 : 45, scale: isDark ? 1 : 0.9 }}
          transition={{ type: "spring", stiffness: 400, damping: 24 }}
          className="relative z-10"
        >
          <Moon className="h-4 w-4" />
        </motion.span>
      </span>
    </motion.button>
  );
}
