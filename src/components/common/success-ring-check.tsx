"use client";

import React from "react";
import { Check } from "lucide-react";

/**
 * Animated circular checkbox with an emerald confirmation ring
 * displayed after successful actions (sign-in, payment, deposit, unlock).
 */
export function SuccessRingCheck({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims =
    size === "sm"
      ? "h-5 w-5"
      : size === "lg"
        ? "h-9 w-9"
        : "h-6 w-6";
  const iconDims =
    size === "sm"
      ? "h-3 w-3"
      : size === "lg"
        ? "h-5 w-5"
        : "h-3.5 w-3.5";

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-emerald-400/45 shadow-sm animate-success-ring ${dims} ${className}`}
    >
      <Check className={`${iconDims} stroke-[3]`} />
    </span>
  );
}
