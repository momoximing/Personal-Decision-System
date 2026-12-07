"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export function MarkdownView({ content, className }: MarkdownViewProps) {
  return (
    <div
      className={cn(
        "prose prose-sm prose-zinc dark:prose-invert max-w-none",
        "prose-p:my-1.5 prose-p:leading-relaxed",
        "prose-strong:font-semibold prose-strong:text-zinc-900 dark:prose-strong:text-zinc-50",
        "prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5",
        "prose-blockquote:my-2 prose-blockquote:border-l-2 prose-blockquote:border-zinc-400/60 dark:prose-blockquote:border-zinc-500/60 prose-blockquote:pl-3 prose-blockquote:not-italic prose-blockquote:text-zinc-600 dark:prose-blockquote:text-zinc-300",
        "prose-code:rounded prose-code:bg-zinc-200/70 dark:prose-code:bg-zinc-700/70 prose-code:px-1 prose-code:py-0.5 prose-code:text-xs prose-code:before:content-none prose-code:after:content-none",
        className
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
