"use client";

import React, { useState } from "react";
import { formatUGX, formatDate, compressProfileImage } from "@/lib/utils";
import { SEEDED_INSTITUTIONS } from "@/lib/constants/academic";
import {
  Layers,
  Tag,
  BarChart3,
  Download,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Copy,
  User,
  Camera,
} from "lucide-react";

export interface LecturerDocSummary {
  id: string;
  accessCode: string;
  title: string;
  courseCode: string;
  priceUGX: number;
  status: string;
  salesCount: number;
}

export interface LecturerBundleItem {
  id: string;
  title: string;
  description: string;
  shareCode: string;
  qrCodeDataUrl?: string;
  isPublished: boolean;
  documentIds: string[];
  individualTotalUGX: number;
  bundlePriceUGX: number;
  savingsUGX: number;
  salesCount?: number;
  revenueUGX?: number;
  documents: Array<{ id: string; title: string; priceUGX: number }>;
}

export interface LecturerPromotionItem {
  id: string;
  title: string;
  targetType: "document" | "bundle";
  targetId: string;
  targetTitle: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  originalPriceUGX: number;
  discountedPriceUGX: number;
  savingsUGX: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  computedStatus: "active" | "scheduled" | "expired";
}

export interface LecturerAnalyticsData {
  grossRevenueUGX: number;
  platformCommissionUGX: number;
  netEarningsUGX: number;
  totalOrders: number;
  averageOrderValueUGX: number;
  bestSellingMaterials: Array<{ id: string; title: string; sales: number; revenueUGX: number }>;
  bestSellingBundles: Array<{ id: string; title: string; salesCount?: number; revenueUGX?: number }>;
  salesByCourse: Array<{ courseUnitId: string; courseName: string; sales: number; revenueUGX: number }>;
  dailySeries: Array<{ date: string; grossUGX: number; netUGX: number; orders: number }>;
  transactions: Array<{
    transactionId: string;
    date: string;
    itemTitle: string;
    amountPaidUGX: number;
    discountUGX: number;
    platformCommissionUGX: number;
    lecturerEarningsUGX: number;
    status: string;
  }>;
}

export interface LecturerProfileForm {
  fullName: string;
  email: string;
  avatarUrl?: string;
  institutionId: string;
  faculty: string;
  department: string;
  teachingRole: string;
  coursesTaught: string[];
  bio: string;
  contactPhone: string;
}

export function BundlesSection({
  docs,
  bundles,
  onRefresh,
}: {
  docs: LecturerDocSummary[];
  bundles: LecturerBundleItem[];
  onRefresh: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [bundlePriceUGX, setBundlePriceUGX] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const individualTotal = docs
    .filter((d) => selectedDocIds.includes(d.id))
    .reduce((s, d) => s + (d.priceUGX || 0), 0);
  const numericBundlePrice = Number(bundlePriceUGX || 0);
  const savings = Math.max(0, individualTotal - numericBundlePrice);

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_bundle",
          title,
          description,
          documentIds: selectedDocIds,
          bundlePriceUGX: numericBundlePrice,
          isPublished: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg({ type: "err", text: data.error || "Could not create bundle." });
      } else {
        setMsg({ type: "ok", text: `Bundle "${title}" created and published!` });
        setTitle("");
        setDescription("");
        setSelectedDocIds([]);
        setBundlePriceUGX("");
        onRefresh();
      }
    } catch {
      setMsg({ type: "err", text: "Network error creating bundle." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (bundleId: string) => {
    await fetch("/api/lecturer/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_bundle_status", bundleId }),
    });
    onRefresh();
  };

  const handleDelete = async (bundleId: string) => {
    await fetch("/api/lecturer/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_bundle", bundleId }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Layers className="h-5 w-5 text-sky-600" />
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Create Academic Bundle
            </h2>
            <p className="text-xs text-slate-500">
              Combine 2 or more uploaded documents into one discounted package. Students never pay twice for items they already own.
            </p>
          </div>
        </div>

        {msg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
              msg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {msg.type === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            <span>{msg.text}</span>
          </div>
        )}

        <form onSubmit={handleCreateBundle} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Bundle Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Introduction to Computer Science Bundle"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Bundle Price (UGX) *
              </label>
              <input
                type="number"
                min={500}
                required
                value={bundlePriceUGX}
                onChange={(e) => setBundlePriceUGX(e.target.value)}
                placeholder="e.g. 12000"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 outline-none focus:border-sky-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summary of what is included in this semester pack"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700 dark:text-slate-300">
              Select Materials ({selectedDocIds.length} selected)
            </label>
            {docs.length === 0 ? (
              <p className="text-slate-500">Upload at least 2 documents first to create a bundle.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {docs.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 cursor-pointer transition ${
                        checked
                          ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/40"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDoc(d.id)}
                          className="accent-sky-600"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {d.title}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300 shrink-0">
                        {formatUGX(d.priceUGX)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {selectedDocIds.length >= 2 && (
            <div className="rounded-xl bg-[#0B192C] text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-300 block">Individual Total</span>
                <span className="font-mono font-bold">{formatUGX(individualTotal)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-300 block">Bundle Price</span>
                <span className="font-mono font-bold text-orange-400">
                  {numericBundlePrice > 0 ? formatUGX(numericBundlePrice) : "Enter price"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-300 block">Student Savings</span>
                <span className="font-mono font-bold text-emerald-400">
                  {formatUGX(savings)}
                </span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || selectedDocIds.length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white transition"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? "Creating Bundle..." : "Create & Publish Bundle"}</span>
          </button>
        </form>
      </div>

      {/* Existing Bundles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {bundles.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
            No bundles created yet. Combine related lecture notes, past papers, and revision guides above.
          </div>
        ) : (
          bundles.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold mb-1 ${
                      b.isPublished
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {b.isPublished ? "Published" : "Unpublished"}
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">{b.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{b.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-orange-600 font-mono">
                    {formatUGX(b.bundlePriceUGX)}
                  </div>
                  <div className="text-[11px] text-slate-400 line-through font-mono">
                    {formatUGX(b.individualTotalUGX)}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-600">
                    Save {formatUGX(b.savingsUGX)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {b.documents.map((d) => (
                  <span
                    key={d.id}
                    className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {d.title}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="text-slate-500">
                  Sales: <strong className="text-slate-900 dark:text-white">{b.salesCount || 0}</strong> &bull; Revenue:{" "}
                  <strong className="text-slate-900 dark:text-white">{formatUGX(b.revenueUGX || 0)}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/collections/${b.shareCode}`
                      );
                      setCopiedId(b.id);
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedId === b.id ? "Copied" : "Share"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(b.id)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    {b.isPublished ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    <span>{b.isPublished ? "Unpublish" : "Publish"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b.id)}
                    className="rounded-lg border border-red-200 text-red-600 px-2 py-1.5 hover:bg-red-50"
                    aria-label="Delete bundle"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function PromotionsSection({
  docs,
  bundles,
  promotions,
  onRefresh,
}: {
  docs: LecturerDocSummary[];
  bundles: LecturerBundleItem[];
  promotions: LecturerPromotionItem[];
  onRefresh: () => void;
}) {
  const [title, setTitle] = useState("");
  const [targetType, setTargetType] = useState<"document" | "bundle">("document");
  const [targetId, setTargetId] = useState(docs[0]?.id || "");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("20");
  const [startsAt, setStartsAt] = useState(new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16)
  );
  const [statusFilter, setStatusFilter] = useState<"active" | "scheduled" | "expired">("active");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const targets =
    targetType === "document"
      ? docs.map((d) => ({ id: d.id, label: `${d.title} (${formatUGX(d.priceUGX)})`, price: d.priceUGX }))
      : bundles.map((b) => ({ id: b.id, label: `${b.title} (${formatUGX(b.bundlePriceUGX)})`, price: b.bundlePriceUGX }));

  const selectedTarget = targets.find((t) => t.id === targetId) || targets[0];
  const basePrice = selectedTarget?.price || 0;
  const valNum = Number(discountValue || 0);
  const previewDiscounted =
    discountType === "percent"
      ? Math.max(0, Math.round(basePrice * (1 - valNum / 100)))
      : Math.max(0, basePrice - valNum);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_promotion",
          title,
          targetType,
          targetId: selectedTarget?.id || targetId,
          discountType,
          discountValue: valNum,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg({ type: "err", text: data.error || "Could not create promotion." });
      } else {
        setMsg({ type: "ok", text: `Promotion "${title}" scheduled!` });
        setTitle("");
        onRefresh();
      }
    } catch {
      setMsg({ type: "err", text: "Network error creating promotion." });
    } finally {
      setSaving(false);
    }
  };

  const filteredPromos = promotions.filter((p) => p.computedStatus === statusFilter);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Tag className="h-5 w-5 text-orange-500" />
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Create Promotion or Limited-Time Discount
            </h2>
            <p className="text-xs text-slate-500">
              Schedule percentage or fixed-amount discounts. Overlapping promotions on the same item are blocked to prevent discount stacking.
            </p>
          </div>
        </div>

        {msg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold ${
              msg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Promotion Name *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Exam Week Flash Sale"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 outline-none"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Apply To</label>
              <select
                value={targetType}
                onChange={(e) => {
                  const next = e.target.value as "document" | "bundle";
                  setTargetType(next);
                  setTargetId(next === "document" ? docs[0]?.id || "" : bundles[0]?.id || "");
                }}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              >
                <option value="document">Individual Document</option>
                <option value="bundle">Academic Bundle</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Select Item *</label>
              <select
                value={selectedTarget?.id || ""}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              >
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold mb-1">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as "percent" | "fixed")}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed Amount (UGX)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">
                {discountType === "percent" ? "Percent Off (%)" : "Amount Off (UGX)"}
              </label>
              <input
                type="number"
                min={1}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Start Date</label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Expiry Date</label>
              <input
                type="datetime-local"
                required
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
              />
            </div>
          </div>

          {basePrice > 0 && (
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-4 py-2.5 flex flex-wrap items-center gap-4 text-xs">
              <span>
                Original: <strong className="line-through">{formatUGX(basePrice)}</strong>
              </span>
              <span>
                Promo Price: <strong className="text-orange-600">{formatUGX(previewDiscounted)}</strong>
              </span>
              <span>
                Student Savings: <strong className="text-emerald-600">{formatUGX(Math.max(0, basePrice - previewDiscounted))}</strong>
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || targets.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B192C] hover:bg-sky-700 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white transition"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Launch Promotion"}</span>
          </button>
        </form>
      </div>

      {/* Promotion Status Tabs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          {(["active", "scheduled", "expired"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                statusFilter === tab
                  ? "bg-sky-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {tab} ({promotions.filter((p) => p.computedStatus === tab).length})
            </button>
          ))}
        </div>

        {filteredPromos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No {statusFilter} promotions.</p>
        ) : (
          <div className="space-y-2.5">
            {filteredPromos.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-black text-slate-900 dark:text-white">{p.title}</div>
                  <div className="text-slate-500">
                    {p.targetTitle} &bull; {p.discountType === "percent" ? `${p.discountValue}% off` : `${formatUGX(p.discountValue)} off`}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatDate(p.startsAt)} → {formatDate(p.endsAt)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right font-mono">
                    <span className="line-through text-slate-400 mr-2">{formatUGX(p.originalPriceUGX)}</span>
                    <span className="font-black text-orange-600">{formatUGX(p.discountedPriceUGX)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/lecturer/workspace", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "delete_promotion", promotionId: p.id }),
                      });
                      onRefresh();
                    }}
                    className="rounded-lg border border-red-200 text-red-600 p-1.5 hover:bg-red-50"
                    aria-label="Delete promotion"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AnalyticsReportsSection({
  analytics,
  range,
  onRangeChange,
}: {
  analytics: LecturerAnalyticsData | null;
  range: string;
  onRangeChange: (newRange: string, from?: string, to?: string) => void;
}) {
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const exportCsv = () => {
    if (!analytics) return;
    const headers = [
      "Transaction ID",
      "Date",
      "Material or Bundle",
      "Amount Paid (UGX)",
      "Discount (UGX)",
      "Platform Commission (UGX)",
      "Lecturer Earnings (UGX)",
      "Status",
    ];
    const rows = analytics.transactions.map((t) => [
      t.transactionId,
      t.date,
      `"${t.itemTitle.replace(/"/g, '""')}"`,
      t.amountPaidUGX,
      t.discountUGX,
      t.platformCommissionUGX,
      t.lecturerEarningsUGX,
      t.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `somaug-sales-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "today", label: "Today" },
            { id: "7d", label: "Last 7 days" },
            { id: "30d", label: "Last 30 days" },
            { id: "90d", label: "Last 90 days" },
            { id: "year", label: "This year" },
            { id: "custom", label: "Custom" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onRangeChange(opt.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                range === opt.id
                  ? "bg-[#0B192C] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={!analytics || analytics.transactions.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white transition"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV Report</span>
        </button>
      </div>

      {range === "custom" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block font-bold mb-1">From</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">To</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
            />
          </div>
          <button
            type="button"
            onClick={() => onRangeChange("custom", customFrom, customTo)}
            className="h-9 rounded-lg bg-sky-600 text-white px-4 font-bold"
          >
            Apply Dates
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Gross Revenue", value: formatUGX(analytics?.grossRevenueUGX || 0) },
          { label: "Platform Commission", value: formatUGX(analytics?.platformCommissionUGX || 0) },
          { label: "Net Earnings", value: formatUGX(analytics?.netEarningsUGX || 0) },
          { label: "Documents Sold", value: String(analytics?.totalOrders || 0) },
          { label: "Avg Order Value", value: formatUGX(analytics?.averageOrderValueUGX || 0) },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
          >
            <div className="text-[11px] font-bold text-slate-500 uppercase">{k.label}</div>
            <div className="text-base font-black text-slate-900 dark:text-white font-mono mt-1">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Best Sellers & Course Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-sky-600" />
            Best-Selling Materials
          </h3>
          {!analytics || analytics.bestSellingMaterials.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No completed material sales in this period.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {analytics.bestSellingMaterials.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">{m.title}</span>
                  <span className="font-mono font-bold text-sky-700 dark:text-sky-400 shrink-0">
                    {m.sales} sold &bull; {formatUGX(m.revenueUGX)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Sales by Course
          </h3>
          {!analytics || analytics.salesByCourse.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No course sales recorded in this period.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {analytics.salesByCourse.map((c) => (
                <div key={c.courseUnitId} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">{c.courseName}</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                    {c.sales} &bull; {formatUGX(c.revenueUGX)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Transaction Report */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 overflow-x-auto">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Detailed Transaction Report
        </h3>
        {!analytics || analytics.transactions.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No transactions recorded in this date range.</p>
        ) : (
          <table className="w-full text-left border-collapse text-xs min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">Transaction ID</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Material / Bundle</th>
                <th className="py-2 pr-3 text-right">Amount Paid</th>
                <th className="py-2 pr-3 text-right">Commission</th>
                <th className="py-2 pr-3 text-right">Net Earnings</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {analytics.transactions.map((t) => (
                <tr key={t.transactionId} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{t.transactionId}</td>
                  <td className="py-2.5 pr-3 text-slate-500">{formatDate(t.date)}</td>
                  <td className="py-2.5 pr-3 font-semibold">{t.itemTitle}</td>
                  <td className="py-2.5 pr-3 text-right font-mono">{formatUGX(t.amountPaidUGX)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-500">{formatUGX(t.platformCommissionUGX)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatUGX(t.lecturerEarningsUGX)}
                  </td>
                  <td className="py-2.5 text-right capitalize font-bold text-emerald-700">{t.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function LecturerProfileSection({
  initialProfile,
  onSaved,
}: {
  initialProfile: LecturerProfileForm;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(initialProfile);
  const [coursesInput, setCoursesInput] = useState(initialProfile.coursesTaught.join(", "));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProfileImage(file);
      setForm((p) => ({ ...p, avatarUrl: compressed }));
    } catch {
      setMsg({ type: "err", text: "Could not process photo." });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          ...form,
          coursesTaught: coursesInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg({ type: "err", text: data.error || "Could not update profile." });
      } else {
        try {
          const cached = JSON.parse(localStorage.getItem("somaug_user_session") || "{}");
          const parsedCourses = coursesInput
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          localStorage.setItem(
            "somaug_user_session",
            JSON.stringify({
              ...cached,
              fullName: form.fullName,
              avatarUrl: form.avatarUrl,
              institutionId: form.institutionId,
              faculty: form.faculty,
              department: form.department,
              teachingRole: form.teachingRole,
              coursesTaught: parsedCourses,
            })
          );
        } catch { }
        setMsg({ type: "ok", text: "Academic profile saved!" });
        onSaved();
      }
    } catch {
      setMsg({ type: "err", text: "Network error saving profile." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4 text-xs"
    >
      <div className="flex items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="h-14 w-14 rounded-full bg-sky-100 dark:bg-sky-900 border border-sky-300 flex items-center justify-center overflow-hidden shrink-0">
          {form.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.avatarUrl} alt={form.fullName} className="h-full w-full object-cover" />
          ) : (
            <User className="h-6 w-6 text-sky-600" />
          )}
        </div>
        <div className="space-y-1">
          <div className="text-sm font-black text-slate-900 dark:text-white">Academic Profile</div>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-bold cursor-pointer hover:bg-slate-200">
            <Camera className="h-3.5 w-3.5" />
            <span>Change Profile Picture</span>
            <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
          </label>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-3.5 py-2.5 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block font-bold mb-1">Full Name</label>
          <input
            type="text"
            required
            value={form.fullName}
            onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Contact Phone</label>
          <input
            type="tel"
            value={form.contactPhone}
            onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
            placeholder="e.g. 0772 123 456"
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Institution</label>
          <select
            value={form.institutionId}
            onChange={(e) => setForm((p) => ({ ...p, institutionId: e.target.value }))}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          >
            {SEEDED_INSTITUTIONS.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.shortCode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold mb-1">Academic Title</label>
          <select
            value={form.teachingRole}
            onChange={(e) => setForm((p) => ({ ...p, teachingRole: e.target.value }))}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          >
            <option value="Professor">Professor</option>
            <option value="Associate Professor">Associate Professor</option>
            <option value="Senior Lecturer">Senior Lecturer</option>
            <option value="Lecturer">Lecturer</option>
            <option value="Assistant Lecturer">Assistant Lecturer</option>
            <option value="Teaching Assistant">Teaching Assistant / Tutor</option>
          </select>
        </div>
        <div>
          <label className="block font-bold mb-1">Faculty / School (Optional)</label>
          <input
            type="text"
            value={form.faculty}
            onChange={(e) => setForm((p) => ({ ...p, faculty: e.target.value }))}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Department (Optional)</label>
          <input
            type="text"
            value={form.department}
            onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
          />
        </div>
      </div>

      <div>
        <label className="block font-bold mb-1">Courses Taught (Comma separated)</label>
        <input
          type="text"
          value={coursesInput}
          onChange={(e) => setCoursesInput(e.target.value)}
          placeholder="e.g. CSC 2101, SWE 2203"
          className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3"
        />
      </div>

      <div>
        <label className="block font-bold mb-1">Academic Biography (Optional)</label>
        <textarea
          rows={3}
          value={form.bio}
          onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
          placeholder="Brief academic bio and research/teaching focus..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
        />
      </div>

      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-[#0B192C] hover:bg-sky-700 disabled:opacity-50 px-5 py-2.5 font-bold text-white transition"
      >
        {saving ? "Saving..." : "Save Academic Profile"}
      </button>
    </form>
  );
}
