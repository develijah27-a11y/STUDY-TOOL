"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { formatUGX } from "@/lib/utils";
import { DocumentReviews } from "@/components/reviews/DocumentReviews";
import { PurchaseReceiptCard } from "@/components/receipts/PurchaseReceiptCard";
import {
  CheckCircle2,
  Building2,
  BookOpen,
  Wallet,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Share2,
  ArrowLeft,
  AlertCircle,
  Eye,
  Sparkles,
  Download,
  Copy,
  ChevronRight,
  FileText,
  Smartphone,
  QrCode,
  CreditCard,
} from "lucide-react";

interface CatalogueDoc {
  id: string;
  accessCode?: string;
  title: string;
  description: string;
  institutionName: string;
  institutionShortCode: string;
  courseCode: string;
  courseName: string;
  documentType: string;
  priceUGX: number;
  pageCount: number;
  currentVersion: number;
  topics: string[];
  allowedPreviewPages: number[];
  lecturerName: string;
  lecturerDepartment: string;
  salesCount: number;
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  lecture_notes: "Lecture Notes",
  past_paper_solution: "Past Paper Solution",
  study_guide: "Study Guide",
  lab_manual: "Lab Manual",
  curriculum_summary: "Summary / Cheat Sheet",
  textbook_supplement: "Textbook Supplement",
  assignment_guide: "Assignment Guide",
};

export default function DocumentDetailPage() {
  const params = useParams();
  const docId = String(params?.id || "doc-csc2101-notes");

  const [doc, setDoc] = useState<CatalogueDoc | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState("user-student-1");
  const [walletBalance, setWalletBalance] = useState<number>(25000);
  const [isEntitled, setIsEntitled] = useState(false);
  const [walletPin, setWalletPin] = useState("");
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [checkoutMethod, setCheckoutMethod] = useState<"wallet" | "momo">("wallet");
  const [momoPhone, setMomoPhone] = useState("");
  const [momoProvider, setMomoProvider] = useState<"MTN" | "AIRTEL">("MTN");
  const [momoProcessing, setMomoProcessing] = useState(false);
  const [momoUssdActive, setMomoUssdActive] = useState(false);
  const [momoDepositRef, setMomoDepositRef] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    orderNumber: string;
    receiptReference: string;
    grossAmountUGX: number;
    lecturerEarningsUGX: number;
    platformFeeUGX: number;
    purchasedAt: string;
  } | null>(null);

  const [previewPageNum, setPreviewPageNum] = useState<number>(1);
  const [previewContent, setPreviewContent] = useState<string>("");
  const [previewWatermark, setPreviewWatermark] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"preview" | "syllabus" | "integrity">("preview");
  const [copiedShare, setCopiedShare] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Initialize student session ID
  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.id) {
          setSelectedStudentId(u.id);
        }
      }
    } catch { }
  }, []);

  useEffect(() => {
    async function loadDetails() {
      try {
        const catRes = await fetch("/api/catalogue");
        const catData = await catRes.json();
        let found = (catData.documents || []).find((d: CatalogueDoc) => d.id === docId);

        if (!found && typeof window !== "undefined") {
          const savedRaw = localStorage.getItem("somaug_published_docs");
          if (savedRaw) {
            try {
              const savedDocs = JSON.parse(savedRaw);
              if (Array.isArray(savedDocs)) {
                found = savedDocs.find((d: CatalogueDoc) => d.id === docId);
              }
            } catch {
              // ignore malformed local cache
            }
          }
        }

        if (found) {
          setDoc(found);
          if (found.allowedPreviewPages?.length > 0) {
            setPreviewPageNum(found.allowedPreviewPages[0]);
          }
        }
      } catch (err) {
        console.error("Failed to load document details:", err);
      }
    }
    loadDetails();
  }, [docId]);

  useEffect(() => {
    if (!showCheckoutModal && !showQrModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showCheckoutModal) {
          setShowCheckoutModal(false);
          setPurchaseError(null);
          setMomoUssdActive(false);
        }
        if (showQrModal) {
          setShowQrModal(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCheckoutModal, showQrModal]);



  useEffect(() => {
    async function loadStudentWallet() {
      try {
        const res = await fetch(
          `/api/wallet?userId=${selectedStudentId}&targetUserId=${selectedStudentId}&walletType=student`
        );
        if (res.ok) {
          const data = await res.json();
          setWalletBalance(data.wallet?.spendableBalanceUGX ?? 0);
          const entitled = (data.entitlements || []).some(
            (e: { documentId: string; isActive: boolean }) =>
              e.documentId === docId && e.isActive
          );
          setIsEntitled(entitled);
        }
      } catch (err) {
        console.error("Failed to load student wallet:", err);
      }
    }
    loadStudentWallet();
  }, [selectedStudentId, docId]);



  useEffect(() => {
    async function loadPreviewPage() {
      if (!doc) return;
      setPreviewLoading(true);
      try {
        const res = await fetch(
          `/api/reader?userId=${selectedStudentId}&documentId=${doc.id}&page=${previewPageNum}`
        );
        const data = await res.json();
        if (res.ok && data.authorized) {
          setPreviewContent(data.pageData?.bodyText || "");
          setPreviewWatermark(data.watermarkText || "");
        } else {
          setPreviewContent(data.error || "Page preview restricted by platform policy.");
          setPreviewWatermark("");
        }
      } catch (err) {
        setPreviewContent("Failed to load page preview. Please try again.");
      } finally {
        setPreviewLoading(false);
      }
    }
    loadPreviewPage();
  }, [doc, previewPageNum, selectedStudentId, isEntitled]);

  const handleAtomicPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    setPurchasing(true);
    setPurchaseError(null);

    try {
      const idempotencyKey = `PUR-${selectedStudentId}-${doc.id}-V${doc.currentVersion}`;
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "purchase_document",
          studentId: selectedStudentId,
          documentId: doc.id,
          idempotencyKey,
          pin: walletPin,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setPurchaseError(
          data.error === "INSUFFICIENT_FUNDS"
            ? `Insufficient Wallet Balance! Required: ${formatUGX(
              doc.priceUGX
            )}, Available: ${formatUGX(walletBalance)}. Please deposit via MTN or Airtel Money first.`
            : data.error || "Transaction could not be completed"
        );
        return;
      }

      setWalletBalance(data.newStudentBalanceUGX ?? walletBalance);
      setIsEntitled(true);
      if (data.order) {
        setReceipt({
          orderNumber: data.order.orderNumber,
          receiptReference: data.order.receiptReference,
          grossAmountUGX: data.order.grossAmountUGX,
          lecturerEarningsUGX: data.order.lecturerEarningsUGX,
          platformFeeUGX: data.order.platformFeeUGX,
          purchasedAt: new Date().toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
        });
      }
      setShowCheckoutModal(false);
    } catch (err) {
      setPurchaseError("Network connection interrupted. Please try again.");
    } finally {
      setPurchasing(false);
    }
  };

  const handleMomoDirectPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    setMomoProcessing(true);
    setPurchaseError(null);

    try {
      const depRes = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deposit_initiate",
          studentId: selectedStudentId,
          phoneNumber: momoPhone,
          amountUGX: doc.priceUGX,
        }),
      });

      const depData = await depRes.json();
      if (!depRes.ok || !depData.success) {
        setPurchaseError(depData.error || "Mobile Money transaction initiation failed.");
        setMomoProcessing(false);
        return;
      }

      setMomoDepositRef(depData.deposit?.reference || null);
      setMomoUssdActive(true);
    } catch {
      setPurchaseError("Network error connecting to Mobile Money gateway.");
    } finally {
      setMomoProcessing(false);
    }
  };

  const handleConfirmMomoPrompt = React.useCallback(async (isAutoPoll = false) => {
    if (!doc || !momoDepositRef) return;
    if (!isAutoPoll) setMomoProcessing(true);

    try {
      const checkRes = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deposit_check_status",
          reference: momoDepositRef,
          studentId: selectedStudentId,
        }),
      });
      const checkData = await checkRes.json().catch(() => ({}));

      if (checkData.status === "failed") {
        setPurchaseError(checkData.error || "Mobile Money payment was declined on your phone.");
        setMomoUssdActive(false);
        setMomoDepositRef(null);
        return;
      }

      if (checkData.status !== "completed") {
        if (!isAutoPoll) {
          setPurchaseError("Still waiting for approval on your phone. Enter your Mobile Money PIN on your handset.");
        }
        return;
      }

      const idempotencyKey = `PUR-MOMO-${selectedStudentId}-${doc.id}-${Date.now()}`;
      const purRes = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "purchase_document",
          studentId: selectedStudentId,
          documentId: doc.id,
          idempotencyKey,
        }),
      });

      const purData = await purRes.json();
      if (purData.success) {
        setIsEntitled(true);
        if (purData.order) {
          setReceipt({
            orderNumber: purData.order.orderNumber,
            receiptReference: purData.order.receiptReference,
            grossAmountUGX: purData.order.grossAmountUGX,
            lecturerEarningsUGX: purData.order.lecturerEarningsUGX,
            platformFeeUGX: purData.order.platformFeeUGX,
            purchasedAt: new Date().toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
              day: "2-digit",
              month: "short",
              year: "numeric",
            }),
          });
        }
        setShowCheckoutModal(false);
        setMomoUssdActive(false);
        setMomoDepositRef(null);
      } else {
        setPurchaseError(purData.error || "Purchase failed after payment.");
      }
    } catch {
      if (!isAutoPoll) setPurchaseError("Failed to check Mobile Money payment status.");
    } finally {
      if (!isAutoPoll) setMomoProcessing(false);
    }
  }, [doc, momoDepositRef, selectedStudentId]);

  useEffect(() => {
    if (!momoUssdActive || !momoDepositRef) return;
    const timer = setInterval(() => {
      handleConfirmMomoPrompt(true);
    }, 3500);
    return () => clearInterval(timer);
  }, [momoUssdActive, momoDepositRef, handleConfirmMomoPrompt]);

  const handleShareToWhatsApp = () => {
    if (!doc || typeof window === "undefined") return;
    const directUrl = `${window.location.origin}/d/${doc.accessCode || doc.id}`;
    const cleanTitle = doc.title.replace(/_/g, " ").trim();
    const priceLabel = doc.priceUGX === 0 ? "Free" : formatUGX(doc.priceUGX);
    const courseLabel =
      doc.courseName ||
      (doc.courseCode && !doc.courseCode.startsWith("CRS-") ? doc.courseCode : "");
    const metaLine = [courseLabel, priceLabel].filter(Boolean).join(" • ");
    const msg = `*${cleanTitle}*\n${metaLine}\n\nRead & preview on SomaUG Academic:\n${directUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const handleCopyShareLink = () => {
    if (typeof window !== "undefined" && doc) {
      const url = `${window.location.origin}/d/${doc.accessCode || doc.id}`;
      navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  if (!doc) {
    return (
      <div className="container mx-auto px-4 py-10 max-w-6xl space-y-6">
        <div className="h-8 w-44 rounded-xl skeleton-shimmer" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-44 rounded-2xl skeleton-shimmer" />
            <div className="h-72 rounded-2xl skeleton-shimmer" />
          </div>
          <div className="h-80 rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  const hasSufficientFunds = walletBalance >= doc.priceUGX;
  const cleanDocTitle = doc.title.replace(/_/g, " ").trim();
  const displayCourseLabel =
    doc.courseName ||
    (doc.courseCode && !doc.courseCode.startsWith("CRS-") ? doc.courseCode : "Course Material");

  return (
    <div className="container mx-auto px-4 py-8 space-y-8 max-w-7xl">
      {/* Breadcrumb Navigation & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Link href="/catalogue" className="hover:text-slate-900 dark:text-white transition flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Catalogue</span>
          </Link>
          <ChevronRight className="h-3 w-3 text-slate-400" />
          <span className="text-slate-700 dark:text-slate-300 font-bold">{doc.institutionShortCode}</span>
          <ChevronRight className="h-3 w-3 text-slate-400" />
          <span className="text-slate-900 dark:text-white font-extrabold truncate max-w-[200px] sm:max-w-xs">{doc.courseCode}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition shadow-sm"
          >
            <QrCode className="h-3.5 w-3.5 text-amber-700" />
            <span>Show QR Code</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition shadow-sm"
          >
            <Copy className="h-3.5 w-3.5 text-slate-500" />
            <span>{copiedShare ? "Link Copied!" : "Copy Direct Link"}</span>
          </button>

          <button
            type="button"
            onClick={handleShareToWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold transition shadow-sm"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share to WhatsApp</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Left 2 Columns: Metadata, Lecturer Credentials & Multi-tab Reader Preview */}
        <div className="lg:col-span-2 space-y-6">

          {/* Main Document Details Card */}
          <div className="glass-card rounded-2xl p-5 sm:p-7 shadow-sm space-y-5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#0B192C] px-3 py-1 text-xs font-bold text-white shadow-sm">
                <Building2 className="h-3.5 w-3.5 text-amber-400" />
                {doc.institutionName} ({doc.institutionShortCode})
              </span>
              <span className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1 text-xs font-bold text-amber-900 dark:text-amber-300">
                {displayCourseLabel}
              </span>
              <span className="rounded-lg bg-blue-50 dark:bg-sky-950/50 border border-blue-200 dark:border-sky-800 px-2.5 py-1 text-xs font-bold text-blue-900 dark:text-sky-300">
                {DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}
              </span>
              <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                v{doc.currentVersion}.0 • {doc.pageCount} Pages
              </span>
            </div>

            <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight break-words">
              {cleanDocTitle}
            </h1>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
              {doc.description}
            </p>

            {/* Author Credentials */}
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-800/50 p-4 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#147D78] text-white font-extrabold text-base shadow-sm">
                  {doc.lecturerName.split(" ").slice(-1)[0]?.slice(0, 2) || "LC"}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white">{doc.lecturerName}</span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      Lecturer
                    </span>
                  </div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 font-medium">{doc.lecturerDepartment}</span>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="flex items-center sm:justify-end gap-1 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Sparkles className="h-3.5 w-3.5 text-[#E9B949]" />
                  <span>{doc.salesCount} Readers</span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Verified Material
                </span>
              </div>
            </div>
          </div>

          {/* Tabbed Interactive Section: Preview vs Topics vs Protection */}
          <div className="glass-card rounded-2xl shadow-sm overflow-hidden">
            <div className="flex border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-slate-900/40 px-4 pt-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("preview")}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-t-xl transition ${activeTab === "preview"
                    ? "bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border-t-2 border-[#147D78] shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                  }`}
              >
                <Eye className="h-3.5 w-3.5 text-[#147D78]" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("syllabus")}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-t-xl transition ${activeTab === "syllabus"
                    ? "bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border-t-2 border-[#147D78] shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                  }`}
              >
                <FileText className="h-3.5 w-3.5 text-sky-500" />
                <span>Topics</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("integrity")}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-t-xl transition ${activeTab === "integrity"
                    ? "bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border-t-2 border-[#147D78] shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                  }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>Protection</span>
              </button>
            </div>

            <div className="p-6">
              {activeTab === "preview" && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-white/[0.08] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Sample Page
                      </span>
                    </div>

                    {doc.allowedPreviewPages.length > 0 ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {doc.allowedPreviewPages.map((pNum) => (
                          <button
                            key={pNum}
                            type="button"
                            onClick={() => setPreviewPageNum(pNum)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${previewPageNum === pNum
                                ? "bg-sky-600 text-white shadow-sm"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                          >
                            Page {pNum}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-0.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                        Preview Unavailable
                      </span>
                    )}
                  </div>

                  {doc.allowedPreviewPages.length === 0 && !isEntitled ? (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2.5">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        <Lock className="h-5 w-5" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Full Access Required
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                        Short 1–2 page materials unlock in full upon purchase.
                      </p>
                    </div>
                  ) : (
                    <div className="relative rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-slate-900/90 p-6 md:p-8 font-sans text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-7 select-none shadow-inner min-h-[220px]">
                      {previewWatermark && (
                        <div className="mb-4 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/80 px-3.5 py-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200 text-center flex items-center justify-center gap-2">
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{previewWatermark}</span>
                        </div>
                      )}

                      {previewLoading ? (
                        <div className="space-y-3 py-4">
                          <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                          <div className="h-4 w-full rounded skeleton-shimmer" />
                          <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                          <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                        </div>
                      ) : (
                        previewContent
                      )}

                      <div className="mt-6 pt-3 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Page {previewPageNum} of {doc.pageCount}</span>
                        <span>Protected Preview</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "syllabus" && (
                <div className="space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Topics Covered
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(doc.topics || []).map((topic, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{topic}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === "integrity" && (
                <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>Protected Study Material</span>
                  </div>
                  <p>
                    Linked to your student account with instant online &amp; offline reader access.
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/[0.08] p-3.5 font-mono text-[11px] space-y-1">
                    <div>• Course: {doc.courseCode}</div>
                    <div>• Institution: {doc.institutionName} ({doc.institutionShortCode})</div>
                    <div>• Access: Phone, tablet, and laptop reader</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Checkout & Wallet Card */}
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-6 shadow-md space-y-6 sticky top-24">

            {/* Price Header */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Price
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {doc.priceUGX === 0 ? "Free" : formatUGX(doc.priceUGX)}
                </span>
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  {doc.priceUGX === 0 ? "Free Access" : "Instant Access"}
                </span>
              </div>
            </div>

            {/* Wallet Balance Status (only for paid docs) */}
            {doc.priceUGX > 0 && (
              <div className="rounded-xl bg-[#142B45] text-white p-4 flex items-center justify-between gap-2">
                <span className="text-slate-300 flex items-center gap-1.5 text-xs font-medium">
                  <Wallet className="h-3.5 w-3.5 text-[#E9B949]" />
                  Wallet Balance
                </span>
                <span className={`font-black text-sm ${hasSufficientFunds ? "text-emerald-400" : "text-[#E9B949]"}`}>
                  {formatUGX(walletBalance)}
                </span>
              </div>
            )}

            {/* Primary Action Button or Entitlement Status */}
            {doc.priceUGX === 0 ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-xs text-emerald-900 dark:text-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-sm text-emerald-950 dark:text-emerald-100">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Free Academic Publication</span>
                  </div>
                  <p className="text-emerald-800 dark:text-emerald-300 text-xs">
                    This lecturer made all {doc.pageCount} pages available free of charge.
                  </p>
                </div>

                <Link
                  href={`/student/read/${doc.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#147D78] px-4 py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#116965] active:scale-[0.99] transition"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Open Full Study Reader (Free)</span>
                </Link>
              </div>
            ) : isEntitled ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-sm text-emerald-950">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Unlocked &amp; Ready in Library</span>
                  </div>
                  <p className="text-emerald-800 text-xs">
                    You hold an active entitlement for v{doc.currentVersion}.0. All {doc.pageCount} pages are ready to read.
                  </p>
                </div>

                <Link
                  href={`/student/read/${doc.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#147D78] px-4 py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#116965] active:scale-[0.99] transition"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Open Full Study Reader ({doc.pageCount} Pages)</span>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutMethod(hasSufficientFunds ? "wallet" : "momo");
                    setShowCheckoutModal(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-3.5 text-sm font-bold text-white shadow-md active:scale-[0.99] transition"
                >
                  <Lock className="h-4 w-4 text-amber-300" />
                  <span>Unlock ({formatUGX(doc.priceUGX)})</span>
                </button>
                {!hasSufficientFunds && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutMethod("momo");
                      setShowCheckoutModal(true);
                    }}
                    className="w-full rounded-xl border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/15 hover:bg-orange-100 dark:hover:bg-orange-500/25 px-4 py-2.5 text-xs font-bold text-orange-700 dark:text-orange-300 transition"
                  >
                    Top Up with Mobile Money
                  </button>
                )}
              </div>
            )}

            {/* Official Digital Purchase Receipt */}
            {receipt && (
              <PurchaseReceiptCard
                receipt={{
                  orderNumber: receipt.orderNumber,
                  receiptReference: receipt.receiptReference,
                  grossAmountUGX: receipt.grossAmountUGX,
                  purchasedAt: receipt.purchasedAt,
                  documentId: doc.id,
                  documentTitle: doc.title,
                  institutionShortCode: doc.institutionShortCode,
                  courseName: doc.courseName,
                  lecturerName: doc.lecturerName,
                }}
              />
            )}

          </div>
        </div>
      </div>

      {/* Checkout Modal */}
      {showCheckoutModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-sm"
        >
          <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl liquid-glass-modal animate-liquid-enter p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.1] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 shrink-0">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 id="checkout-modal-title" className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">Checkout</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCheckoutModal(false);
                  setPurchaseError(null);
                  setMomoUssdActive(false);
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-white font-bold text-lg p-1 rounded-xl"
                aria-label="Close checkout"
              >
                ✕
              </button>
            </div>

            {/* Document Summary Card */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/[0.08] p-3.5 space-y-1 text-xs">
              <div className="flex justify-between items-start gap-2 font-bold text-slate-900 dark:text-white">
                <span className="break-words min-w-0 flex-1">{cleanDocTitle}</span>
                <span className="shrink-0 text-emerald-700 dark:text-emerald-400 font-mono font-black text-sm">
                  {formatUGX(doc.priceUGX)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400 font-medium">
                <span>{displayCourseLabel}</span>
                <span>{doc.pageCount} Pages</span>
              </div>
            </div>

            {/* Payment Method Selector Tabs */}
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 text-xs font-bold gap-1">
              <button
                type="button"
                onClick={() => setCheckoutMethod("wallet")}
                className={`py-2.5 px-2 rounded-lg flex items-center justify-center gap-1.5 transition ${checkoutMethod === "wallet"
                    ? "bg-sky-600 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>Wallet</span>
              </button>

              <button
                type="button"
                onClick={() => setCheckoutMethod("momo")}
                className={`py-2.5 px-2 rounded-lg flex items-center justify-center gap-1.5 transition ${checkoutMethod === "momo"
                    ? "bg-sky-600 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>Mobile Money</span>
              </button>
            </div>

            {/* TAB CONTENT: OPTION B — WALLET */}
            {checkoutMethod === "wallet" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Available Wallet Balance:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{formatUGX(walletBalance)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Document Price:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{formatUGX(doc.priceUGX)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 font-bold">
                    <span>Balance After Purchase:</span>
                    <span className={walletBalance >= doc.priceUGX ? "text-emerald-700 font-mono" : "text-red-600 font-mono"}>
                      {formatUGX(walletBalance - doc.priceUGX)}
                    </span>
                  </div>
                </div>

                {walletBalance < doc.priceUGX ? (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3 text-xs">
                    <div className="flex items-start gap-2 text-amber-950 font-semibold">
                      <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <p>Insufficient wallet balance. Please add funds or choose Mobile Money.</p>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setCheckoutMethod("momo")}
                        className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 py-2.5 font-bold transition text-center shadow-xs"
                      >
                        Switch to Mobile Money
                      </button>
                      <Link
                        href="/student/wallet"
                        className="flex-1 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 py-2.5 font-bold text-amber-950 text-center hover:bg-amber-50 transition"
                      >
                        + Top Up Wallet
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleAtomicPurchase} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Enter your 4-Digit Wallet Security PIN:
                      </label>
                      <input
                        type="password"
                        maxLength={6}
                        value={walletPin}
                        onChange={(e) => setWalletPin(e.target.value)}
                        placeholder="• • • •"
                        className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-lg font-mono tracking-widest text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-600 outline-none"
                        autoFocus
                        required
                      />
                    </div>

                    {purchaseError && (
                      <div className="animate-error-shake rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                        <p className="font-semibold">{purchaseError}</p>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setShowCheckoutModal(false)}
                        className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={purchasing}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#153F35] hover:bg-[#183D32] px-4 py-2.5 text-xs font-black text-white disabled:opacity-50 transition shadow-sm"
                      >
                        {purchasing ? "Authorizing Ledger..." : "Confirm & Unlock"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TAB CONTENT: OPTION A — MOBILE MONEY */}
            {checkoutMethod === "momo" && (
              <div className="space-y-4">
                {momoUssdActive ? (
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 text-white space-y-4 text-xs font-mono">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="font-bold text-amber-300">
                        {momoProvider === "MTN" ? "MTN MoMo USSD Push" : "Airtel Money Push"}
                      </span>
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      Approve payment of <strong>{formatUGX(doc.priceUGX)}</strong> on your handset to unlock{" "}
                      <strong>{doc.title}</strong>.
                    </p>
                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setMomoUssdActive(false)}
                        className="flex-1 rounded-xl bg-slate-800 border border-slate-700 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmMomoPrompt(false)}
                        disabled={momoProcessing}
                        className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400 transition shadow-sm"
                      >
                        {momoProcessing ? "Checking..." : "I've Approved — Check Status"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleMomoDirectPurchase} className="space-y-4 text-xs">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex-1 flex items-center gap-2.5 p-3 rounded-xl border-2 transition cursor-pointer ${momoProvider === "MTN"
                            ? "border-emerald-600 bg-emerald-50/40"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 opacity-60"
                          }`}
                        onClick={() => setMomoProvider("MTN")}
                      >
                        <span className="rounded-lg bg-amber-400 text-slate-950 font-black text-xs px-2 py-0.5">
                          MTN
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">MTN MoMo</span>
                      </div>

                      <div
                        className={`flex-1 flex items-center gap-2.5 p-3 rounded-xl border-2 transition cursor-pointer ${momoProvider === "AIRTEL"
                            ? "border-emerald-600 bg-emerald-50/40"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 opacity-60"
                          }`}
                        onClick={() => setMomoProvider("AIRTEL")}
                      >
                        <span className="rounded-lg bg-red-600 text-white font-black text-xs px-2 py-0.5">
                          Airtel
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">Airtel Money</span>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Registered Mobile Money Number:
                      </label>
                      <input
                        type="text"
                        value={momoPhone}
                        onChange={(e) => setMomoPhone(e.target.value)}
                        placeholder="e.g. 0772 123 456"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-600 outline-none"
                        required
                      />
                    </div>

                    {purchaseError && (
                      <div className="animate-error-shake rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                        <p className="font-semibold">{purchaseError}</p>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setShowCheckoutModal(false)}
                        className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={momoProcessing}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#153F35] hover:bg-[#183D32] px-4 py-2.5 text-xs font-black text-white disabled:opacity-50 transition shadow-sm"
                      >
                        {momoProcessing ? "Connecting to MoMo..." : `Pay ${formatUGX(doc.priceUGX)} via MoMo`}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Visual Scannable QR Code Modal */}
      {showQrModal && doc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl liquid-glass-modal animate-liquid-enter border-2 border-sky-500/40 p-6 sm:p-8 text-slate-900 dark:text-white space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                  <QrCode className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                    Scannable Document QR Code
                  </span>
                  <h2 id="qr-modal-title" className="text-sm font-extrabold text-white">
                    {doc.courseCode} • {doc.institutionShortCode}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-300 hover:text-white font-bold text-lg p-1 rounded-xl"
                aria-label="Close QR Modal"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 p-5 text-center space-y-4">
              <div className="space-y-1">
                <h4 className="text-sm font-black text-white line-clamp-2">
                  {doc.title.replace(/_/g, " ")}
                </h4>
                <p className="text-[11px] text-amber-300 font-bold">
                  {doc.priceUGX === 0 ? "Free Access" : `Price: ${formatUGX(doc.priceUGX)}`}
                </p>
              </div>

              {/* QR Image */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 max-w-[220px] mx-auto shadow-xl border-4 border-amber-400 space-y-2">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=${encodeURIComponent(
                    typeof window !== "undefined"
                      ? `${window.location.origin}/d/${doc.accessCode || doc.id}`
                      : `https://somaug.ac.ug/d/${doc.accessCode || doc.id}`
                  )}`}
                  alt={`QR code for ${doc.title}`}
                  className="w-full h-auto aspect-square rounded-lg"
                />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Scan With Phone Camera
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <a
                href={`https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=15&data=${encodeURIComponent(
                  typeof window !== "undefined"
                    ? `${window.location.origin}/d/${doc.accessCode || doc.id}`
                    : `https://somaug.ac.ug/d/${doc.accessCode || doc.id}`
                )}`}
                target="_blank"
                rel="noreferrer"
                download={`QR-${doc.accessCode || doc.id}.png`}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 py-2.5 text-xs font-black text-slate-950 transition shadow-md"
              >
                <Download className="h-4 w-4" />
                <span>Save QR Image</span>
              </a>

              <button
                type="button"
                onClick={handleShareToWhatsApp}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 text-xs font-black text-white transition shadow-md"
              >
                <Share2 className="h-4 w-4" />
                <span>Share WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Verified Buyer Reviews */}
      {doc && (
        <DocumentReviews
          documentId={doc.id}
          studentId={selectedStudentId}
          isEntitled={isEntitled}
        />
      )}
    </div>
  );
}
