"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { SuccessRingCheck } from "@/components/common/success-ring-check";

export type ToastVariant = "success" | "info" | "warning" | "error" | "critical";

export interface ToastInput {
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastRecord extends Required<Pick<ToastInput, "message" | "variant">> {
  id: string;
  title?: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function dispatchToast(input: ToastInput) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("somaug-toast", { detail: input }));
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (ctx) return ctx;
  return {
    showToast: dispatchToast,
    dismissToast: () => {},
  };
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: React.ComponentType<{ className?: string }>; label: string }
> = {
  success: {
    container:
      "bg-emerald-600 text-white border-emerald-500 shadow-lg",
    icon: CheckCircle2,
    label: "Success",
  },
  info: {
    container:
      "bg-sky-700 text-white border-sky-600 shadow-lg",
    icon: Info,
    label: "Information",
  },
  warning: {
    container:
      "bg-amber-500 text-slate-950 border-amber-400 shadow-lg",
    icon: AlertTriangle,
    label: "Warning",
  },
  error: {
    container:
      "bg-red-600 text-white border-red-500 shadow-lg",
    icon: AlertCircle,
    label: "Error",
  },
  critical: {
    container:
      "bg-red-900 text-white border-red-400 ring-2 ring-red-400/60 shadow-2xl",
    icon: ShieldAlert,
    label: "Critical Alert",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (input: ToastInput) => {
      const variant: ToastVariant = input.variant || "info";
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title: input.title, message: input.message, variant }]);

      // Critical toasts stay persistent until acknowledged
      if (variant !== "critical") {
        const timeout = input.durationMs ?? (variant === "error" ? 6500 : 4200);
        setTimeout(() => {
          dismissToast(id);
        }, timeout);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ToastInput>).detail;
      if (detail?.message) showToast(detail);
    };
    window.addEventListener("somaug-toast", handler);
    return () => window.removeEventListener("somaug-toast", handler);
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[90] flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((t) => {
          const style = VARIANT_STYLES[t.variant];
          const Icon = style.icon;
          return (
            <div
              key={t.id}
              role={t.variant === "error" || t.variant === "critical" ? "alert" : "status"}
              className={`pointer-events-auto rounded-2xl border px-4 py-3 text-xs flex items-start gap-2.5 transition-all ${style.container}`}
            >
              {t.variant === "success" ? (
                <SuccessRingCheck size="sm" className="mt-0.5" />
              ) : (
                <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="font-extrabold tracking-tight">
                  {t.title || style.label}
                </div>
                <p className="font-medium leading-snug opacity-95">{t.message}</p>
                {t.variant === "critical" && (
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="mt-1.5 inline-flex items-center rounded-lg bg-white/20 hover:bg-white/30 px-2.5 py-1 text-[11px] font-bold"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
              {t.variant !== "critical" && (
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="p-0.5 rounded-md opacity-80 hover:opacity-100 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
