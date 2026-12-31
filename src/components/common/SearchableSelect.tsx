"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { Search, ChevronDown, X, Check, Loader2 } from "lucide-react";

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  keywords?: string;
  group?: string;
}

interface SearchableSelectProps {
  id?: string;
  ariaLabel?: string;
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function SearchableSelect({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  placeholder = "Select an option...",
  searchPlaceholder = "Search by code, name, or institution...",
  emptyText = "No matching options found.",
  loading = false,
  disabled = false,
  className = "",
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const haystack = `${o.label} ${o.sublabel || ""} ${o.badge || ""} ${o.keywords || ""} ${o.group || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      handleSelect(filtered[activeIndex].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-left text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2 hover:border-sky-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none disabled:opacity-50 transition"
      >
        <div className="min-w-0 flex-1">
          {selectedOption ? (
            <div className="flex items-center gap-2 min-w-0">
              {selectedOption.badge && (
                <span className="shrink-0 rounded bg-sky-100 dark:bg-sky-950 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300 font-mono">
                  {selectedOption.badge}
                </span>
              )}
              <span className="truncate">{selectedOption.label}</span>
            </div>
          ) : (
            <span className="text-slate-400 dark:text-slate-500 truncate block">{placeholder}</span>
          )}
        </div>
        {loading ? (
          <Loader2 className="h-4 w-4 text-sky-600 animate-spin shrink-0" />
        ) : (
          <ChevronDown
            className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          />
        )}
      </button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] md:hidden"
            onClick={() => setOpen(false)}
          />

          {/* Mobile Bottom Sheet + Desktop Popover */}
          <div
            role="listbox"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] rounded-t-3xl md:rounded-2xl md:inset-x-auto md:bottom-auto md:absolute md:left-0 md:top-full md:mt-1.5 md:w-full md:min-w-[300px] md:max-h-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Search Bar */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 space-y-2">
              <div className="flex items-center justify-between md:hidden">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  {ariaLabel || "Select Option"}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
              <div className="relative flex items-center">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={searchPlaceholder}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-9 text-base sm:text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Options */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
              {loading ? (
                <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                  <span>Loading options...</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {emptyText}
                </div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(opt.value)}
                      className={`w-full min-h-[44px] rounded-xl px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                        isSelected
                          ? "bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 font-bold"
                          : isHighlighted
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {opt.badge && (
                            <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 font-mono">
                              {opt.badge}
                            </span>
                          )}
                          <span className="break-words">{opt.label}</span>
                        </div>
                        {opt.sublabel && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
