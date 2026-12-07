"use client";

import React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface TactileButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

const variantStyles: Record<NonNullable<TactileButtonProps["variant"]>, string> = {
  primary:
    "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 shadow-sm hover:bg-zinc-700 dark:hover:bg-zinc-100",
  secondary:
    "bg-stone-100 dark:bg-zinc-800/90 text-zinc-800 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/60 shadow-sm hover:bg-stone-200/70 dark:hover:bg-zinc-800",
  danger:
    "bg-rose-100/80 dark:bg-rose-900/25 text-rose-800 dark:text-rose-200 border border-rose-300/60 dark:border-rose-700/40 hover:bg-rose-200/70 dark:hover:bg-rose-900/40",
  ghost:
    "bg-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60",
};

const sizeStyles: Record<NonNullable<TactileButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-sm rounded-xl gap-1.5",
  md: "h-11 px-4 text-base rounded-2xl gap-2",
  lg: "h-12 px-5 text-base rounded-2xl gap-2",
};

export function TactileButton({
  variant = "secondary",
  size = "md",
  className,
  children,
  disabled,
  ...props
}: TactileButtonProps) {
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.96 }}
      whileHover={disabled ? undefined : { scale: 1.01 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center font-medium tracking-tight transition-colors select-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
}
