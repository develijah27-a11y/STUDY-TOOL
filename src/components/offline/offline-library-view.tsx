"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Download,
  Trash2,
  BookOpen,
  HardDrive,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Search,
  WifiOff,
} from "lucide-react";
import {
  offlineStorage,
  OfflineMaterialMeta,
  StorageEstimateResult,
} from "@/lib/offline/offline-storage";
import {
  resumableDownloadEngine,
  DownloadProgress,
} from "@/lib/offline/download-engine";
import { OfflineLicenseService, OfflineLicense } from "@/lib/offline/offline-license";
import { DeviceKeyManager } from "@/lib/crypto/device-keys";
import { resilientFetch } from "@/lib/performance/resilient-fetch";
import { isDataSaverActive } from "@/lib/performance/data-saver";

interface OfflineItemWithLicense extends OfflineMaterialMeta {
  license?: OfflineLicense | null;
  daysRemaining?: number;
  isExpired?: boolean;
  needsUpdate?: boolean;
  latestVersion?: number;
}

export default function OfflineLibraryView({
  studentId = "",
}: {
  studentId?: string;
}) {
  const [offlineItems, setOfflineItems] = useState<OfflineItemWithLicense[]>([]);
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [activeDownloads, setActiveDownloads] = useState<Map<string, DownloadProgress>>(new Map());
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [renewingDocId, setRenewingDocId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof navigator !== "undefined") setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const loadOfflineData = useCallback(async () => {
    setLoading(true);
    try {
      const [materials, estimate] = await Promise.all([
        offlineStorage.getAllOfflineMaterials(studentId || undefined),
        offlineStorage.getStorageEstimate(),
      ]);

      const deviceId = DeviceKeyManager.getDeviceInstallationId();

      // When online (and Data Saver is off), check catalogue versions to flag outdated offline copies
      const latestVersionMap = new Map<string, number>();
      if ((typeof navigator === "undefined" || navigator.onLine) && !isDataSaverActive()) {
        try {
          const catRes = await resilientFetch("/api/catalogue", {
            cache: "no-store",
            timeoutMs: 8000,
            retries: 0,
          });
          if (catRes.ok) {
            const catData = await catRes.json();
            if (Array.isArray(catData?.documents)) {
              for (const d of catData.documents) {
                if (d?.id && typeof d.currentVersion === "number") {
                  latestVersionMap.set(d.id, d.currentVersion);
                }
              }
            }
          }
        } catch { }
      }

      const itemsWithLic: OfflineItemWithLicense[] = await Promise.all(
        materials.map(async (m) => {
          const lic = await offlineStorage.getLicense(m.documentId);
          let daysRemaining = 30;
          let isExpired = false;

          if (lic) {
            const ver = OfflineLicenseService.verifyLicense(lic, deviceId);
            daysRemaining = ver.daysRemaining ?? 0;
            isExpired = !ver.valid;
          }

          const latestVer = latestVersionMap.get(m.documentId) ?? m.availableVersion ?? m.documentVersion;
          const needsUpdate = latestVer > m.documentVersion;

          return {
            ...m,
            license: lic,
            daysRemaining,
            isExpired,
            latestVersion: latestVer,
            needsUpdate,
          };
        })
      );

      setOfflineItems(itemsWithLic);
      setStorageEstimate(estimate);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadOfflineData();
  }, [loadOfflineData]);

  const handleRetryOrUpdateDownload = async (docId: string) => {
    if (!isOnline) {
      setActionMessage("Connect to the internet to retry or update this download.");
      setTimeout(() => setActionMessage(null), 4000);
      return;
    }
    const unsub = resumableDownloadEngine.onProgress(docId, (prog) => {
      setActiveDownloads((prev) => {
        const next = new Map(prev);
        next.set(docId, prog);
        return next;
      });
      if (prog.status === "completed") {
        setActionMessage("Material downloaded and verified for offline reading.");
        loadOfflineData();
        unsub();
      } else if (prog.status === "failed") {
        setActionMessage(`Download failed: ${prog.error || "Network error"}`);
        loadOfflineData();
        unsub();
      }
    });
    try {
      await resumableDownloadEngine.startOrResumeDownload({
        studentId: studentId || "user-student-1",
        documentId: docId,
      });
    } catch { }
  };

  // Request persistent storage
  const handleRequestPersistence = async () => {
    const success = await offlineStorage.requestPersistentStorage();
    if (success) {
      setActionMessage("Persistent device storage granted by browser.");
    } else {
      setActionMessage("Browser could not grant persistent storage permission.");
    }
    loadOfflineData();
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Delete single offline copy
  const handleDeleteCopy = async (docId: string, title: string) => {
    const confirmed = window.confirm(
      `Delete offline copy of "${title}"?\n\nThis will free up device storage. Your purchase entitlement remains valid and you can re-download this material anytime when connected.`
    );
    if (!confirmed) return;

    await offlineStorage.deleteOfflineMaterial(docId);
    setActionMessage(`Deleted offline copy of "${title}".`);
    loadOfflineData();
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Clear all offline copies
  const handleClearAll = async () => {
    const confirmed = window.confirm(
      "Remove ALL offline documents from this device?\n\nYour purchase entitlements remain safe on the server."
    );
    if (!confirmed) return;

    await offlineStorage.clearAllOfflineData();
    setActionMessage("All downloaded publications removed from this device.");
    loadOfflineData();
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Renew 30-day offline license
  const handleRenewLicense = async (docId: string) => {
    setRenewingDocId(docId);
    try {
      const deviceInstallationId = DeviceKeyManager.getDeviceInstallationId();
      const res = await fetch(`/api/documents/${docId}/renew-license`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, deviceInstallationId }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to renew license");
      }

      await offlineStorage.saveLicense(data.license);
      setActionMessage("Offline authorization renewed for 30 days.");
      loadOfflineData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error renewing";
      setActionMessage(`Renewal failed: ${msg}`);
    } finally {
      setRenewingDocId(null);
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  const formatMB = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const filteredItems = offlineItems.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.courseCode.toLowerCase().includes(q) ||
      (item.courseName || "").toLowerCase().includes(q) ||
      item.institutionName.toLowerCase().includes(q) ||
      item.lecturerName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Storage Management Panel */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#147D78] dark:text-teal-400">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Downloaded Publications
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saved locally for offline study. {storageEstimate?.persistent ? "Persistent browser storage active (subject to device limits)." : "Request persistent storage to reduce browser auto-cleanup."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!storageEstimate?.persistent && (
              <button
                type="button"
                onClick={handleRequestPersistence}
                className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 px-3 py-1.5 text-xs font-bold text-[#147D78] dark:text-teal-300 transition"
              >
                Request Persistent Storage
              </button>
            )}

            {offlineItems.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 transition"
              >
                Remove All Offline Copies
              </button>
            )}
          </div>
        </div>

        {/* Storage Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>
              Total Used by SomaUG:{" "}
              <strong className="text-slate-900 dark:text-white">
                {formatMB(storageEstimate?.usedBytes || 0)}
              </strong>
              {storageEstimate?.quotaBytes ? ` of ${formatMB(storageEstimate.quotaBytes)} available` : ""}
            </span>
            <span>{offlineItems.length} Saved Document{offlineItems.length === 1 ? "" : "s"}</span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-[#147D78] h-2.5 rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(2, storageEstimate?.percentageUsed || (offlineItems.length > 0 ? 5 : 0)))}%`,
              }}
            />
          </div>
        </div>

        {/* Search Offline Materials */}
        {offlineItems.length > 0 && (
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search downloaded notes by title, course unit, or lecturer..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>
        )}

        {actionMessage && (
          <div className="rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-3.5 py-2 text-xs font-semibold text-[#147D78] dark:text-teal-300">
            {actionMessage}
          </div>
        )}
      </div>

      {/* Offline Documents List */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500">
          Loading downloaded publications...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500">
            <HardDrive className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              {offlineItems.length > 0 ? "No Downloaded Notes Match Your Search" : "No Materials Downloaded for Offline Reading"}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {offlineItems.length > 0
                ? "Try clearing your search filter to view all locally saved materials."
                : "Download your purchased study materials to read them anywhere across Uganda without mobile data or internet access."}
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/catalogue"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#142B45] hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold transition shadow-sm"
            >
              <BookOpen className="h-4 w-4" />
              <span>Browse Course Materials</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((item) => {
            const liveProgress = activeDownloads.get(item.documentId);
            const isFailed = item.downloadStatus === "failed" || liveProgress?.status === "failed";
            const isDownloading = liveProgress?.status === "downloading" || liveProgress?.status === "requesting_auth";

            return (
              <div
                key={item.documentId}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between text-[11px] gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isFailed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 font-bold">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span>Download Interrupted</span>
                        </span>
                      ) : isDownloading ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-2.5 py-0.5 font-bold">
                          <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                          <span>Downloading {liveProgress?.percent ?? 0}%</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 font-bold">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          <span>Ready Offline (v{item.documentVersion})</span>
                        </span>
                      )}

                      {item.needsUpdate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 font-bold">
                          Update v{item.latestVersion} Available
                        </span>
                      )}
                    </div>

                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {formatMB(item.fileSizeBytes)} • {item.pageCount} Pages
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wide">
                      {item.courseCode}{item.courseName ? ` — ${item.courseName}` : ""}
                    </div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.institutionName} • {item.lecturerName} • Updated {new Date(item.lastUpdatedAt || item.downloadedAt).toLocaleDateString()}
                    </p>
                  </div>

                  {isFailed && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                      {liveProgress?.error || item.downloadError || "Download did not finish. Connect to the internet and retry."}
                    </div>
                  )}

                  {/* License & Reading Progress Badges */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        <span>Last Read: Page {item.lastReadPage} of {item.pageCount}</span>
                      </span>
                      <span className="font-semibold text-[#147D78] dark:text-teal-400">
                        {Math.round((item.lastReadPage / Math.max(1, item.pageCount)) * 100)}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      {item.isExpired ? (
                        <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          <span>License Expired • Connect to Renew</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Offline Authorization:{" "}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {item.daysRemaining} Days Remaining
                          </strong>
                        </span>
                      )}

                      {item.isExpired && (
                        <button
                          type="button"
                          onClick={() => handleRenewLicense(item.documentId)}
                          disabled={renewingDocId === item.documentId || !isOnline}
                          className="text-[#147D78] dark:text-teal-400 font-bold underline hover:text-teal-900 disabled:opacity-50"
                        >
                          {renewingDocId === item.documentId ? "Renewing..." : "Renew Now"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleDeleteCopy(item.documentId, item.title)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 p-2 text-slate-500 dark:text-slate-400 transition"
                    title="Remove Offline Copy (Frees Storage)"
                    aria-label={`Remove ${item.title} from offline storage`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    {(isFailed || item.needsUpdate) && (
                      <button
                        type="button"
                        onClick={() => handleRetryOrUpdateDownload(item.documentId)}
                        disabled={isDownloading || !isOnline}
                        className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300 transition disabled:opacity-50"
                      >
                        {isFailed ? "Retry Download" : "Update Copy"}
                      </button>
                    )}

                    {!isFailed && (
                      <Link
                        href={`/student/read/${item.documentId}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#147D78] hover:bg-teal-700 text-white px-4 py-2 text-xs font-bold transition shadow-sm"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Resume Reading</span>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

