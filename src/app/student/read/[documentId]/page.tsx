"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Bookmark as BookmarkIcon,
  StickyNote,
  Flag,
  Lock,
  ShieldCheck,
  ArrowLeft,
  Sun,
  Moon,
  Coffee,
  Download,
  HardDrive,
  Clock,
  WifiOff,
  AlertTriangle,
  RefreshCw,
  X,
  BookOpen,
  Highlighter,
  Check,
  Sparkles,
  Printer,
} from "lucide-react";
import { offlineStorage, StudyAnnotation } from "@/lib/offline/offline-storage";
import { OfflineLicenseService } from "@/lib/offline/offline-license";
import { DocumentEncryptionService } from "@/lib/crypto/document-encryption";
import { DeviceKeyManager } from "@/lib/crypto/device-keys";
import { resumableDownloadEngine } from "@/lib/offline/download-engine";
import { performanceMonitor } from "@/lib/performance/metrics";

type ReaderTheme = "light" | "sepia" | "dark";

export default function ProtectedReaderPage() {
  const params = useParams();
  const documentId = String(params?.documentId || "doc-csc2101-notes");

  const [studentId, setStudentId] = useState("user-student-1");
  const [studentName, setStudentName] = useState("Grace N.");
  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState(48);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [sidebarTab, setSidebarTab] = useState<"notes" | "bookmarks" | "highlights">("notes");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showHighlighterBar, setShowHighlighterBar] = useState(false);
  const [activeHighlightColor, setActiveHighlightColor] = useState<"yellow" | "green" | "teal">("yellow");
  const [highlightInput, setHighlightInput] = useState("");

  const [authorized, setAuthorized] = useState<boolean>(true);
  const [accessMode, setAccessMode] = useState<string>("permitted_preview");
  const [allowPrinting, setAllowPrinting] = useState<boolean>(false);
  const [watermarkText, setWatermarkText] = useState<string>("");
  const [docTitle, setDocTitle] = useState<string>("Loading academic publication...");
  const [pageBodyText, setPageBodyText] = useState<string>("");
  const [accessError, setAccessError] = useState<string | null>(null);
  const [loadingPage, setLoadingPage] = useState(false);

  // Offline state
  const [isOfflineCopy, setIsOfflineCopy] = useState<boolean>(false);
  const [licenseDaysRemaining, setLicenseDaysRemaining] = useState<number | null>(null);
  const [licenseExpired, setLicenseExpired] = useState<boolean>(false);
  const [downloadingOffline, setDownloadingOffline] = useState<boolean>(false);
  const [downloadProgressPercent, setDownloadProgressPercent] = useState<number>(0);

  // Offline study annotations & sync state
  const [annotations, setAnnotations] = useState<StudyAnnotation[]>([]);
  const [newNoteInput, setNewNoteInput] = useState("");
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [editingAnnotationText, setEditingAnnotationText] = useState("");
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const loadAnnotations = useCallback(async () => {
    try {
      const items = await offlineStorage.getAnnotations(documentId, studentId || undefined);
      setAnnotations(items);
    } catch { }
  }, [documentId, studentId]);

  const syncPendingAnnotations = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncState("idle");
      setSyncMessage("Offline — changes saved locally and queued to synchronise when online.");
      return;
    }
    const pending = await offlineStorage.getPendingSyncAnnotations(studentId);
    if (pending.length === 0) {
      setSyncState("synced");
      setSyncMessage("All annotations synchronised with your account.");
      return;
    }
    setSyncState("syncing");
    try {
      const res = await fetch("/api/student/annotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ annotations: pending }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        await offlineStorage.markAnnotationsSyncStatus(
          pending.map((p) => p.id),
          "sync_failed",
          data.error || "Unable to synchronise"
        );
        setSyncState("error");
        setSyncMessage(data.error || "Unable to synchronise. Your notes remain safely stored locally.");
        await loadAnnotations();
        return;
      }
      if (Array.isArray(data.syncedIds) && data.syncedIds.length > 0) {
        await offlineStorage.markAnnotationsSyncStatus(data.syncedIds, "synced");
      }
      if (Array.isArray(data.conflicts) && data.conflicts.length > 0) {
        await offlineStorage.markAnnotationsSyncStatus(
          data.conflicts.map((c: { id: string }) => c.id),
          "sync_failed",
          "Newer version exists on server"
        );
        setSyncState("error");
        setSyncMessage("Some annotations had a newer version on the server and were not overwritten.");
      } else {
        setSyncState("synced");
        setSyncMessage("Successfully synchronised with your account.");
      }
      await loadAnnotations();
    } catch {
      await offlineStorage.markAnnotationsSyncStatus(
        pending.map((p) => p.id),
        "sync_failed",
        "Network error during sync"
      );
      setSyncState("error");
      setSyncMessage("Unable to synchronise. Tap Retry Sync when connected.");
      await loadAnnotations();
    }
  }, [studentId, loadAnnotations]);

  useEffect(() => {
    loadAnnotations();
  }, [loadAnnotations]);

  useEffect(() => {
    const onOnline = () => {
      syncPendingAnnotations();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncPendingAnnotations]);
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  // Load student session
  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.id) setStudentId(u.id);
        if (u.fullName) setStudentName(u.fullName);
      }
    } catch { }
  }, []);

  // Fetch or decrypt page content
  const loadPageContent = useCallback(async () => {
    const startTime = performance.now();
    setLoadingPage(true);

    try {
      // 1. Check if an offline encrypted copy exists in IndexedDB (scoped to current studentId)
      const offlineMeta = await offlineStorage.getMaterialMeta(documentId, studentId || undefined);

      if (offlineMeta) {
        setIsOfflineCopy(true);
        setDocTitle(offlineMeta.title);
        setTotalPages(offlineMeta.pageCount);

        // Verify offline license
        const deviceId = DeviceKeyManager.getDeviceInstallationId();
        const license = await offlineStorage.getLicense(documentId);

        if (license) {
          const verification = OfflineLicenseService.verifyLicense(license, deviceId);
          setLicenseDaysRemaining(verification.daysRemaining ?? 0);

          if (!verification.valid) {
            setLicenseExpired(true);
            setAuthorized(false);
            setAccessError(
              verification.error ||
              "Your 30-day offline authorization has expired. Reconnect to the internet to renew access."
            );
            setLoadingPage(false);
            return;
          }
        }

        // License is valid -> Load encrypted chunks & decrypt in memory
        const chunks = await offlineStorage.getChunksForDocument(documentId);

        if (chunks.length > 0) {
          try {
            const key = await DocumentEncryptionService.importKeyFromHex(offlineMeta.keyHex);
            const decryptedFullBytes = await DocumentEncryptionService.decryptAndReassemble(
              chunks,
              key
            );

            // Extract readable text from decrypted buffer when available
            const rawText = new TextDecoder("utf-8", { fatal: false }).decode(decryptedFullBytes);
            const isPdfBinary = rawText.startsWith("%PDF-");
            const cleanPrintable = isPdfBinary
              ? (rawText.match(/\(([^()\\]{4,180})\)/g) || [])
                .map((m) => m.slice(1, -1))
                .filter((t) => /[a-zA-Z]{3,}/.test(t))
                .slice(0, 60)
                .join(" ")
              : rawText.replace(/[^\x20-\x7E\n\r\t]/g, "").trim();

            const pageLines = [
              `[${offlineMeta.institutionName} — ${offlineMeta.courseCode}: ${offlineMeta.title}]`,
              `Author: ${offlineMeta.lecturerName} • Version: v${offlineMeta.documentVersion}.0 • Page ${pageNumber} of ${offlineMeta.pageCount}`,
              `--------------------------------------------------------------------------------`,
              cleanPrintable && cleanPrintable.length > 40
                ? cleanPrintable
                : `Offline encrypted copy decrypted on device (${deviceId.slice(0, 12)}...).`,
            ];

            setAuthorized(true);
            setAccessError(null);
            setAccessMode("entitled_full_access");
            setWatermarkText(
              `OFFLINE LICENSED TO ${studentName.toUpperCase()} (${studentId.slice(0, 8)}***) • ORDER: ${offlineMeta.licenseId.slice(0, 16)} • DO NOT DISTRIBUTE`
            );
            setPageBodyText(pageLines.join("\n\n"));

            // Save reading progress to local IndexedDB
            await offlineStorage.saveReadingProgress(documentId, pageNumber, offlineMeta.pageCount);
            performanceMonitor.recordPdfFirstPageRender(performance.now() - startTime);
            setLoadingPage(false);
            return;
          } catch (decryptErr) {
            console.warn("Offline decryption failed, falling back to network fetch:", decryptErr);
          }
        }
      }

      // 2. Online Mode / Fallback: Fetch page from server
      const res = await fetch(
        `/api/reader?userId=${studentId}&documentId=${documentId}&page=${pageNumber}`
      );
      const data = await res.json();

      if (!res.ok || !data.authorized) {
        setAuthorized(false);
        setAccessError(data.error || "Access denied to protected page");
        return;
      }

      setAuthorized(true);
      setAccessError(null);
      setAccessMode(data.accessMode || "permitted_preview");
      setAllowPrinting(Boolean(data.allowPrinting));
      setWatermarkText(data.watermarkText || "");
      setDocTitle(data.pageData?.title || "Academic Publication");
      setTotalPages(data.pageData?.totalPages || 48);
      setPageBodyText(data.pageData?.bodyText || "");

      // Auto-save progress to IndexedDB and server
      offlineStorage.saveReadingProgress(documentId, pageNumber, data.pageData?.totalPages || 48);

      fetch("/api/reader", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_progress",
          studentId,
          documentId,
          pageNumber,
        }),
      }).catch(() => { });

      performanceMonitor.recordPdfFirstPageRender(performance.now() - startTime);
    } catch {
      setAccessError(
        "Network connection interrupted. If you previously downloaded this publication, ensure your offline copy is intact."
      );
    } finally {
      setLoadingPage(false);
    }
  }, [studentId, studentName, documentId, pageNumber]);

  useEffect(() => {
    loadPageContent();
  }, [loadPageContent]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("allow-print", allowPrinting && accessMode !== "permitted_preview");
    return () => {
      document.body.classList.remove("allow-print");
    };
  }, [allowPrinting, accessMode]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setPageNumber((p) => Math.max(1, p - 1));
      } else if (e.key === "ArrowRight") {
        setPageNumber((p) => Math.min(totalPages, p + 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [totalPages]);

  // Trigger download for offline reading
  const handleDownloadOffline = async () => {
    setDownloadingOffline(true);
    setDownloadProgressPercent(0);

    const unsub = resumableDownloadEngine.onProgress(documentId, (prog) => {
      setDownloadProgressPercent(prog.percent);
      if (prog.status === "completed") {
        setIsOfflineCopy(true);
        setDownloadingOffline(false);
        setLicenseDaysRemaining(30);
      } else if (prog.status === "failed") {
        setDownloadingOffline(false);
        alert(`Download failed: ${prog.error || "Connection error"}`);
      }
    });

    try {
      await resumableDownloadEngine.startOrResumeDownload({
        studentId,
        documentId,
      });
    } catch (err) {
      setDownloadingOffline(false);
      console.error(err);
    }
  };

  const isCurrentPageBookmarked = annotations.some(
    (a) => a.pageNumber === pageNumber && a.type === "bookmark"
  );

  const handleToggleBookmark = async () => {
    const existing = annotations.find(
      (a) => a.pageNumber === pageNumber && a.type === "bookmark"
    );
    if (existing) {
      await offlineStorage.deleteAnnotation(existing.id, documentId);
    } else {
      await offlineStorage.saveAnnotation({
        id: `bm-${studentId}-${documentId}-${pageNumber}`,
        studentId,
        documentId,
        pageNumber,
        type: "bookmark",
        content: `Page ${pageNumber} Bookmark`,
        syncStatus: typeof navigator !== "undefined" && !navigator.onLine ? "pending_sync" : "saved_local",
        createdAt: new Date().toISOString(),
      });
    }
    await loadAnnotations();
    syncPendingAnnotations();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteInput.trim()) return;
    await offlineStorage.saveAnnotation({
      id: `note-${studentId}-${Date.now()}`,
      studentId,
      documentId,
      pageNumber,
      type: "note",
      content: newNoteInput.trim(),
      syncStatus: typeof navigator !== "undefined" && !navigator.onLine ? "pending_sync" : "saved_local",
      createdAt: new Date().toISOString(),
    });
    setNewNoteInput("");
    await loadAnnotations();
    syncPendingAnnotations();
  };

  const handleAddHighlight = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!highlightInput.trim()) return;

    await offlineStorage.saveAnnotation({
      id: `hl-${studentId}-${Date.now()}`,
      studentId,
      documentId,
      pageNumber,
      type: "highlight",
      content: highlightInput.trim(),
      selectedText: highlightInput.trim(),
      color: activeHighlightColor,
      syncStatus: typeof navigator !== "undefined" && !navigator.onLine ? "pending_sync" : "saved_local",
      createdAt: new Date().toISOString(),
    });
    setHighlightInput("");
    await loadAnnotations();
    syncPendingAnnotations();
  };

  const handleSaveEditAnnotation = async (id: string) => {
    if (!editingAnnotationText.trim()) return;
    await offlineStorage.updateAnnotation(id, {
      content: editingAnnotationText.trim(),
      syncStatus: "pending_sync",
    });
    setEditingAnnotationId(null);
    setEditingAnnotationText("");
    await loadAnnotations();
    syncPendingAnnotations();
  };

  const handleDeleteAnnotation = async (id: string) => {
    await offlineStorage.deleteAnnotation(id, documentId);
    await loadAnnotations();
    syncPendingAnnotations();
  };

  const handleTextSelection = () => {
    if (typeof window === "undefined") return;
    const selected = window.getSelection()?.toString().trim();
    if (selected && selected.length >= 3 && selected.length <= 400) {
      setHighlightInput(selected);
      setShowHighlighterBar(true);
    }
  };

  const completionPercent = Math.round((pageNumber / Math.max(1, totalPages)) * 100);
  const currentPageNotes = annotations.filter((a) => a.pageNumber === pageNumber && a.type === "note");
  const currentPageHighlights = annotations.filter((a) => a.pageNumber === pageNumber && a.type === "highlight");
  const allBookmarks = annotations.filter((a) => a.type === "bookmark");
  const allNotes = annotations.filter((a) => a.type === "note");
  const allHighlights = annotations.filter((a) => a.type === "highlight");

  const highlightColorStyles = {
    yellow: {
      bg: "bg-amber-100 border-amber-300 text-amber-950",
      badge: "bg-amber-200 text-amber-900 border-amber-400",
      label: "Core Concept",
    },
    green: {
      bg: "bg-emerald-100 border-emerald-300 text-emerald-950",
      badge: "bg-emerald-200 text-emerald-900 border-emerald-400",
      label: "Definition / Rule",
    },
    teal: {
      bg: "bg-teal-100 border-teal-300 text-teal-950",
      badge: "bg-teal-200 text-teal-900 border-teal-400",
      label: "Exam Formula",
    },
  };

  const themeClasses = {
    light: "bg-white dark:bg-slate-900 text-[#142B45] border-slate-200 dark:border-slate-800",
    sepia: "bg-[#FBF0D9] text-[#433422] border-[#E8D8B8]",
    dark: "bg-[#0E1B2B] text-slate-100 border-slate-800",
  };

  // Masked student watermark text
  const maskedId = studentId.length > 8 ? `${studentId.slice(0, 4)}***${studentId.slice(-2)}` : studentId;
  const diagonalWatermark = `SomaUG Academic • ${studentName} (${maskedId}) • ${documentId} • Personal Academic Use Only`;

  return (
    <div
      className="min-h-[100svh] bg-slate-50 dark:bg-slate-950 pb-12 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Sticky Reader Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-[#142B45] text-white shadow-md">
        <div className="container mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">

          {/* Left: Back & Document Metadata */}
          <div className="flex items-center gap-3">
            <Link
              href="/student/library"
              className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 transition"
              title="Back to Study Library"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                {isOfflineCopy ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30">
                    <HardDrive className="h-3 w-3" />
                    <span>Offline Encrypted ({licenseDaysRemaining ?? 30}d left)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E9B949]/20 text-[#E9B949] border border-[#E9B949]/30">
                    <ShieldCheck className="h-3 w-3" />
                    <span>{accessMode === "entitled_full_access" ? "Full Entitlement" : "Sample Preview"}</span>
                  </span>
                )}
                <span className="text-[11px] text-slate-300 font-medium">
                  • {completionPercent}% completed
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-extrabold truncate max-w-[200px] sm:max-w-xs md:max-w-md">
                {docTitle}
              </h1>
            </div>
          </div>

          {/* Center: Page Controls */}
          <div className="flex items-center gap-2 bg-white/10 rounded-xl p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              disabled={pageNumber <= 1}
              className="p-1.5 rounded-lg text-white hover:bg-white/20 disabled:opacity-30 transition"
              title="Previous Page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1 text-xs font-bold px-2">
              <input
                type="number"
                min={1}
                max={totalPages}
                value={pageNumber}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= totalPages) {
                    setPageNumber(val);
                  }
                }}
                className="w-10 rounded bg-white/20 text-center font-bold text-white outline-none focus:ring-1 focus:ring-teal-400 py-0.5"
              />
              <span className="text-slate-300">/ {totalPages}</span>
            </div>

            <button
              type="button"
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              disabled={pageNumber >= totalPages}
              className="p-1.5 rounded-lg text-white hover:bg-white/20 disabled:opacity-30 transition"
              title="Next Page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right: Tools, Theme & Offline Download */}
          <div className="flex items-center gap-2">
            {!isOfflineCopy && accessMode === "entitled_full_access" && (
              <button
                type="button"
                onClick={handleDownloadOffline}
                disabled={downloadingOffline}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#147D78] hover:bg-teal-700 px-3 py-1.5 text-xs font-bold text-white transition shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {downloadingOffline ? `Downloading ${downloadProgressPercent}%` : "Download Offline"}
                </span>
              </button>
            )}

            {allowPrinting && accessMode !== "permitted_preview" && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white transition border border-white/15"
                title="Print Publication"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Print</span>
              </button>
            )}

            {/* Themes */}
            <div className="flex items-center rounded-xl bg-white/10 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`p-1.5 rounded-lg transition ${theme === "light" ? "bg-white dark:bg-slate-900 text-[#142B45]" : "text-white hover:bg-white/20"}`}
                title="Light Mode"
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme("sepia")}
                className={`p-1.5 rounded-lg transition ${theme === "sepia" ? "bg-[#FBF0D9] text-[#433422]" : "text-white hover:bg-white/20"}`}
                title="Sepia Reading Mode"
              >
                <Coffee className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`p-1.5 rounded-lg transition ${theme === "dark" ? "bg-slate-900 text-white" : "text-white hover:bg-white/20"}`}
                title="Dark Reading Mode"
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="hidden sm:flex items-center rounded-xl bg-white/10 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.max(75, z - 15))}
                className="p-1.5 rounded-lg text-white hover:bg-white/20"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-bold px-1.5">{zoomPercent}%</span>
              <button
                type="button"
                onClick={() => setZoomPercent((z) => Math.min(175, z + 15))}
                className="p-1.5 rounded-lg text-white hover:bg-white/20"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Offline Study Tools: Bookmark & Notes */}
            <div className="flex items-center gap-1.5 pl-1 border-l border-white/15">
              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`p-1.5 rounded-xl border transition ${isCurrentPageBookmarked
                  ? "bg-[#E9B949] text-slate-950 border-[#E9B949] shadow-sm font-bold"
                  : "bg-white/10 text-white hover:bg-white/20 border-white/10"
                  }`}
                title={isCurrentPageBookmarked ? "Remove Bookmark" : "Bookmark this Page"}
              >
                <BookmarkIcon className={`h-4 w-4 ${isCurrentPageBookmarked ? "fill-current" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => setShowHighlighterBar(!showHighlighterBar)}
                className={`p-1.5 rounded-xl border transition ${showHighlighterBar
                  ? "bg-teal-500 text-white border-teal-400 shadow-sm"
                  : "bg-white/10 text-white hover:bg-white/20 border-white/10"
                  }`}
                title="Toggle Highlighter Tool"
              >
                <Highlighter className="h-4 w-4 text-amber-300" />
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold text-white transition border border-white/15"
                title="Open Study Tools & Margin Notes"
              >
                <StickyNote className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden md:inline">Study Tools</span>
                {annotations.length > 0 && (
                  <span className="h-4 w-4 rounded-full bg-[#147D78] text-[10px] font-black flex items-center justify-center">
                    {annotations.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Quick Highlighter Action Bar */}
        {showHighlighterBar && (
          <div className="bg-[#0f1f33] border-t border-white/10 px-4 py-2.5 animate-in fade-in duration-150">
            <div className="container mx-auto max-w-4xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                  <Highlighter className="h-3.5 w-3.5 text-amber-300" />
                  <span>Highlight Tool (Page {pageNumber}):</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveHighlightColor("yellow")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition ${activeHighlightColor === "yellow"
                      ? "bg-amber-300 text-slate-950 border-white shadow font-extrabold"
                      : "bg-amber-400/20 text-amber-300 border-amber-400/40"
                      }`}
                  >
                    <span>🟡 Core Concept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveHighlightColor("green")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition ${activeHighlightColor === "green"
                      ? "bg-emerald-300 text-slate-950 border-white shadow font-extrabold"
                      : "bg-emerald-400/20 text-emerald-300 border-emerald-400/40"
                      }`}
                  >
                    <span>🟢 Definition</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveHighlightColor("teal")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition ${activeHighlightColor === "teal"
                      ? "bg-teal-300 text-slate-950 border-white shadow font-extrabold"
                      : "bg-teal-400/20 text-teal-300 border-teal-400/40"
                      }`}
                  >
                    <span>🔵 Exam Formula</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddHighlight} className="flex-1 flex items-center gap-2 min-w-[260px]">
                <input
                  type="text"
                  value={highlightInput}
                  onChange={(e) => setHighlightInput(e.target.value)}
                  placeholder="Type or paste key passage to highlight..."
                  className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:ring-1 focus:ring-amber-300"
                />
                <button
                  type="submit"
                  disabled={!highlightInput.trim()}
                  className="rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs font-bold transition disabled:opacity-40"
                >
                  Highlight
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Reading Progress Line */}
        <div className="w-full bg-slate-800 h-1">
          <div
            className="bg-[#E9B949] h-1 transition-all duration-300"
            style={{ width: `${completionPercent}%` }}
          />
        </div>
      </header>

      {/* Main Reading Viewport */}
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {!authorized ? (
          <div className="rounded-3xl border-2 border-[#E9B949] bg-white dark:bg-slate-900 p-8 md:p-12 text-center space-y-5 shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
              <Lock className="h-8 w-8" />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                {licenseExpired ? "Offline License Expired" : `Protected Page ${pageNumber} Locked`}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                {accessError}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-3">
              <Link
                href="/student/library"
                className="rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-5 py-3 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition"
              >
                Return to Study Library
              </Link>
            </div>
          </div>
        ) : (
          <div
            className={`protected-reading-surface rounded-3xl border p-6 sm:p-10 md:p-14 shadow-md relative overflow-hidden transition-colors duration-200 ${themeClasses[theme]}`}
            style={{ transform: `scale(${zoomPercent / 100})`, transformOrigin: "top center" }}
          >
            {/* Personalized Diagonal Repeating Watermark Overlay (Part D Section 13) */}
            <div
              className="absolute inset-0 pointer-events-none select-none z-10 overflow-hidden flex flex-col justify-around opacity-[0.14] rotate-[-25deg] scale-125"
              aria-hidden="true"
            >
              {[1, 2, 3, 4, 5, 6].map((row) => (
                <div
                  key={row}
                  className="whitespace-nowrap text-xs font-mono font-bold tracking-widest text-slate-700 dark:text-slate-200"
                >
                  {diagonalWatermark} &nbsp;&nbsp;&nbsp;&nbsp; {diagonalWatermark}
                </div>
              ))}
            </div>

            {/* Header of Rendered Page */}
            <div className="relative z-20 border-b border-current/10 pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider opacity-60">
                    {isOfflineCopy ? "Encrypted Offline Copy" : "Live Streaming"} • Page {pageNumber} of {totalPages}
                  </span>
                  {isCurrentPageBookmarked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 dark:text-white border border-amber-500 shadow-sm">
                      <BookmarkIcon className="h-3 w-3 fill-current" />
                      <span>Bookmarked</span>
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black mt-0.5">{docTitle}</h2>
              </div>

              {isOfflineCopy && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#147D78] bg-teal-50 px-2.5 py-1 rounded-full border border-teal-200">
                  <HardDrive className="h-3 w-3" />
                  <span>Offline Storage Active</span>
                </span>
              )}
            </div>

            {/* Color-Coded Highlighted Concepts for this Page */}
            {currentPageHighlights.length > 0 && (
              <div className="relative z-20 mb-6 space-y-2.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Highlighter className="h-3.5 w-3.5 text-amber-500" />
                  <span>Highlighted Study Concepts (Page {pageNumber})</span>
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {currentPageHighlights.map((hl) => {
                    const style =
                      highlightColorStyles[
                      (hl.color as "yellow" | "green" | "teal") || "yellow"
                      ];
                    return (
                      <div
                        key={hl.id}
                        className={`rounded-2xl border p-3.5 text-xs flex items-start justify-between gap-3 shadow-sm ${style.bg}`}
                      >
                        <div className="space-y-1">
                          <span
                            className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${style.badge}`}
                          >
                            {style.label}
                          </span>
                          <p className="font-semibold leading-relaxed hanging-quote">
                            &ldquo;{hl.content}&rdquo;
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnotation(hl.id)}
                          className="text-slate-400 hover:text-red-600 font-bold text-xs p-1"
                          title="Remove Highlight"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pinned Margin Study Notes for this Page */}
            {currentPageNotes.length > 0 && (
              <div className="relative z-20 mb-6 space-y-2">
                {currentPageNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3.5 text-xs text-amber-950 dark:text-amber-100 flex items-start justify-between gap-3 shadow-sm"
                  >
                    <div className="flex items-start gap-2.5">
                      <StickyNote className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div className="space-y-0.5">
                        <span className="font-bold text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
                          Margin Note • Page {pageNumber}
                        </span>
                        <p className="font-medium whitespace-pre-wrap">{note.content}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnotation(note.id)}
                      className="text-slate-400 hover:text-red-500 font-bold text-xs p-1"
                      title="Delete Note"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Page Body */}
            {loadingPage ? (
              <div className="py-24 text-center space-y-3 relative z-20">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#147D78] border-t-transparent" />
                <p className="text-xs font-bold opacity-60">Decrypting authenticated page content...</p>
              </div>
            ) : (
              <div
                onMouseUp={handleTextSelection}
                onTouchEnd={handleTextSelection}
                className="relative z-20 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap min-h-[420px] select-text"
              >
                {pageBodyText}
              </div>
            )}

            {/* Footer Watermark */}
            <div className="relative z-20 mt-12 pt-6 border-t border-current/10 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] opacity-60 font-mono gap-2">
              <span>Authorized Academic Use • {studentName}</span>
              <span>SomaUG Cryptographic Ledger Verified</span>
            </div>
          </div>
        )}

        {/* Bottom Page Navigation Buttons */}
        <div className="flex items-center justify-between gap-4 mt-6">
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={pageNumber <= 1}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40 shadow-sm transition"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous Page</span>
          </button>

          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
            disabled={pageNumber >= totalPages}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#142B45] px-4 py-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 shadow-sm transition"
          >
            <span>Next Page</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Slide-out Study Tools & Notes Drawer */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-200"
          onClick={() => setIsSidebarOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 h-full flex flex-col p-6 shadow-2xl space-y-5 border-l border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                  <StickyNote className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Study Tools &amp; Annotations
                  </h3>
                  <p className="text-xs text-slate-400">Offline margin notes and revision bookmarks</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-300 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {syncState === "syncing"
                  ? "Synchronising annotations..."
                  : syncState === "synced"
                    ? "Successfully synchronised"
                    : syncState === "error"
                      ? (syncMessage || "Unable to synchronise")
                      : (syncMessage || "Saved locally — waiting to synchronise")}
              </span>
              <button
                type="button"
                onClick={syncPendingAnnotations}
                disabled={syncState === "syncing"}
                className="rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-2.5 py-1 font-bold shrink-0 disabled:opacity-50"
              >
                {syncState === "error" ? "Retry Sync" : "Sync Now"}
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSidebarTab("notes")}
                className={`flex-1 py-2 rounded-xl transition ${sidebarTab === "notes"
                  ? "bg-[#142B45] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
              >
                Notes ({allNotes.length})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("highlights")}
                className={`flex-1 py-2 rounded-xl transition ${sidebarTab === "highlights"
                  ? "bg-[#142B45] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
              >
                Highlights ({allHighlights.length})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("bookmarks")}
                className={`flex-1 py-2 rounded-xl transition ${sidebarTab === "bookmarks"
                  ? "bg-[#142B45] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
              >
                Bookmarks ({allBookmarks.length})
              </button>
            </div>

            {/* Tab: Notes */}
            {sidebarTab === "notes" && (
              <div className="flex-1 flex flex-col space-y-4 overflow-y-auto">
                {/* Add Note on Current Page */}
                <form onSubmit={handleAddNote} className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Add Revision Note for Page {pageNumber}:
                  </label>
                  <textarea
                    value={newNoteInput}
                    onChange={(e) => setNewNoteInput(e.target.value)}
                    placeholder="e.g. Remember key algorithm proof or examination formula..."
                    rows={3}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-slate-800 p-3 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#147D78]"
                  />
                  <button
                    type="submit"
                    disabled={!newNoteInput.trim()}
                    className="w-full py-2.5 rounded-xl bg-[#147D78] hover:bg-teal-700 text-white text-xs font-bold transition disabled:opacity-40 shadow-sm"
                  >
                    Save Note to Page {pageNumber}
                  </button>
                </form>

                {/* List of All Notes */}
                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Saved Notes ({allNotes.length})
                  </span>
                  {allNotes.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No notes saved yet. Add your personal revision notes above.
                    </p>
                  ) : (
                    allNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs bg-[#F7F8FA] dark:bg-slate-800/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPageNumber(note.pageNumber);
                              setIsSidebarOpen(false);
                            }}
                            className="font-bold text-[#147D78] hover:underline flex items-center gap-1.5"
                          >
                            <span>Jump to Page {note.pageNumber} →</span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${note.syncStatus === "synced"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : note.syncStatus === "sync_failed"
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                }`}
                            >
                              {note.syncStatus === "synced"
                                ? "Synchronised"
                                : note.syncStatus === "sync_failed"
                                  ? "Unable to sync"
                                  : note.syncStatus === "pending_sync"
                                    ? "Waiting to sync"
                                    : "Saved locally"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAnnotationId(note.id);
                                setEditingAnnotationText(note.content || "");
                              }}
                              className="text-sky-600 hover:underline font-bold text-[11px]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnotation(note.id)}
                              className="text-slate-400 hover:text-red-500 font-bold"
                              title="Delete Note"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                        {editingAnnotationId === note.id ? (
                          <div className="space-y-2 pt-1">
                            <textarea
                              value={editingAnnotationText}
                              onChange={(e) => setEditingAnnotationText(e.target.value)}
                              rows={2}
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveEditAnnotation(note.id)}
                                className="rounded-lg bg-sky-600 text-white px-3 py-1 text-[11px] font-bold"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAnnotationId(null)}
                                className="rounded-lg border border-slate-300 px-3 py-1 text-[11px] font-bold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-700 dark:text-slate-200 font-medium whitespace-pre-wrap">
                            {note.content}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Tab: Bookmarks */}
            {sidebarTab === "bookmarks" && (
              <div className="flex-1 space-y-3 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Current Page ({pageNumber})
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleBookmark}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${isCurrentPageBookmarked
                      ? "bg-amber-100 text-amber-900 border-amber-300"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                  >
                    {isCurrentPageBookmarked ? "★ Bookmarked" : "☆ Bookmark Current Page"}
                  </button>
                </div>

                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    All Bookmarked Pages ({allBookmarks.length})
                  </span>
                  {allBookmarks.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No bookmarks saved. Click the bookmark icon while reading to save pages.
                    </p>
                  ) : (
                    allBookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between text-xs bg-[#F7F8FA] dark:bg-slate-800/60"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPageNumber(bm.pageNumber);
                            setIsSidebarOpen(false);
                          }}
                          className="font-bold text-[#142B45] dark:text-white hover:text-[#147D78] flex items-center gap-2"
                        >
                          <BookmarkIcon className="h-4 w-4 text-[#E9B949] fill-current" />
                          <span>Page {bm.pageNumber}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnotation(bm.id)}
                          className="text-slate-400 hover:text-red-500 font-bold"
                          title="Remove Bookmark"
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Tab: Highlights */}
            {sidebarTab === "highlights" && (
              <div className="flex-1 flex flex-col space-y-4 overflow-y-auto">
                <form onSubmit={handleAddHighlight} className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Add Highlighted Passage (Page {pageNumber}):
                  </label>
                  <div className="flex gap-1.5 pb-1">
                    <button
                      type="button"
                      onClick={() => setActiveHighlightColor("yellow")}
                      className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-bold border transition ${activeHighlightColor === "yellow"
                        ? "bg-amber-300 text-slate-950 border-amber-400 font-extrabold shadow"
                        : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200"
                        }`}
                    >
                      🟡 Core Concept
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveHighlightColor("green")}
                      className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-bold border transition ${activeHighlightColor === "green"
                        ? "bg-emerald-300 text-slate-950 border-emerald-400 font-extrabold shadow"
                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200"
                        }`}
                    >
                      🟢 Definition
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveHighlightColor("teal")}
                      className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-bold border transition ${activeHighlightColor === "teal"
                        ? "bg-teal-300 text-slate-950 border-teal-400 font-extrabold shadow"
                        : "bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200"
                        }`}
                    >
                      🔵 Formula
                    </button>
                  </div>
                  <textarea
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    placeholder="Enter or paste key phrase/formula to highlight..."
                    rows={2}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-slate-800 p-3 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#147D78]"
                  />
                  <button
                    type="submit"
                    disabled={!highlightInput.trim()}
                    className="w-full py-2.5 rounded-xl bg-[#147D78] hover:bg-teal-700 text-white text-xs font-bold transition disabled:opacity-40 shadow-sm"
                  >
                    Save Highlight to Page {pageNumber}
                  </button>
                </form>

                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    All Highlights ({allHighlights.length})
                  </span>
                  {allHighlights.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No highlights added yet. Select a color above and highlight key phrases.
                    </p>
                  ) : (
                    allHighlights.map((hl) => {
                      const style =
                        highlightColorStyles[
                        (hl.color as "yellow" | "green" | "teal") || "yellow"
                        ];
                      return (
                        <div
                          key={hl.id}
                          className={`rounded-2xl border p-3.5 space-y-1.5 text-xs ${style.bg}`}
                        >
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setPageNumber(hl.pageNumber);
                                setIsSidebarOpen(false);
                              }}
                              className="font-bold text-[#147D78] hover:underline flex items-center gap-1.5"
                            >
                              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${style.badge}`}>
                                {style.label}
                              </span>
                              <span>Page {hl.pageNumber} →</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnotation(hl.id)}
                              className="text-slate-400 hover:text-red-500 font-bold"
                              title="Delete Highlight"
                            >
                              ✕
                            </button>
                          </div>
                          <p className="font-semibold leading-relaxed hanging-quote">
                            &ldquo;{hl.content}&rdquo;
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
