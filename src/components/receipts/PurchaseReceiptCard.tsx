"use client";

import React, { useState } from "react";
import Link from "next/link";
import { formatUGX } from "@/lib/utils";
import {
  CheckCircle2,
  Copy,
  Check,
  BookOpen,
  Printer,
  ShieldCheck,
  Receipt,
} from "lucide-react";

export interface PurchaseReceiptData {
  orderNumber: string;
  receiptReference: string;
  grossAmountUGX: number;
  purchasedAt: string;
  documentId: string;
  documentTitle: string;
  institutionShortCode?: string;
  courseName?: string;
  lecturerName?: string;
  studentName?: string;
  studentEmail?: string;
}

export function PurchaseReceiptCard({ receipt }: { receipt: PurchaseReceiptData }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const text = [
      "SomaUG Academic — Official Purchase Receipt",
      `Receipt Ref: ${receipt.receiptReference}`,
      `Order Number: ${receipt.orderNumber}`,
      `Material: ${receipt.documentTitle}`,
      `Amount Paid: ${formatUGX(receipt.grossAmountUGX)}`,
      `Payment Method: SomaUG Wallet (Mobile Money)`,
      `Date: ${receipt.purchasedAt}`,
      "Status: PAID • Personal Academic License",
    ].join("\n");

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
      {/* Header Strip */}
      <div className="bg-gradient-to-r from-sky-600 to-sky-700 px-5 py-4 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center">
            <Receipt className="h-4 w-4 text-orange-300" />
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-sky-100">
              Official Payment Receipt
            </span>
            <h3 className="text-sm font-extrabold">SomaUG Academic</h3>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-300/40 px-2.5 py-1 text-[11px] font-bold text-emerald-100">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
          Paid
        </span>
      </div>

      {/* Receipt Body */}
      <div className="p-5 space-y-4 text-xs">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Unlocked Study Material
          </span>
          <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
            {receipt.documentTitle}
          </p>
          {(receipt.courseName || receipt.institutionShortCode || receipt.lecturerName) && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {[receipt.institutionShortCode, receipt.courseName, receipt.lecturerName]
                .filter(Boolean)
                .join(" • ")}
            </p>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Receipt Reference</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {receipt.receiptReference}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Order Number</span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {receipt.orderNumber}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Payment Method</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              SomaUG Wallet (Mobile Money)
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Date &amp; Time</span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {receipt.purchasedAt}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
            <span className="font-bold text-slate-700 dark:text-slate-200">Total Paid</span>
            <span className="text-base font-black text-orange-600 dark:text-orange-400">
              {formatUGX(receipt.grossAmountUGX)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 px-3 py-2 text-[11px] text-sky-900 dark:text-sky-200">
          <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <span>
            Personal Academic License granted. A copy of this receipt has been sent to your email.
          </span>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <Link
            href={`/student/read/${receipt.documentId}`}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2.5 text-xs font-bold text-white transition shadow-xs"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Open &amp; Study Now</span>
          </Link>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  );
}
