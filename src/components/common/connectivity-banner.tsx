"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { WifiOff, RefreshCw, Download, AlertCircle } from "lucide-react";
import {
  subscribeNetworkState,
  NetworkState,
} from "@/lib/offline/connectivity";

/**
 * Discreet, non-intrusive connectivity indicator.
 * Never renders a full-width top banner or duplicates Data Saver / Offline Library promotions.
 */
export default function ConnectivityBanner() {
  const [network, setNetwork] = useState<NetworkState>({
    status: "online",
    isOnline: true,
    serverReachable: true,
    saveData: false,
  });

  useEffect(() => {
    return subscribeNetworkState((state) => {
      setNetwork(state);
    });
  }, []);

  const showOffline = !network.isOnline;
  const showUnreachable = network.isOnline && network.status === "server_unreachable";
  const showDownloading = network.status === "downloading";
  const showSyncing = network.status === "sync_pending";

  if (!showOffline && !showUnreachable && !showDownloading && !showSyncing) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-3 sm:bottom-5 sm:right-5 z-40 pointer-events-auto"
    >
      {showOffline ? (
        <Link
          href="/student/offline"
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 dark:bg-slate-800/95 text-slate-100 border border-slate-700/80 px-3 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm hover:bg-slate-800 transition"
          title="You are offline. Downloaded materials remain available."
        >
          <WifiOff className="h-3 w-3 text-amber-400 shrink-0" aria-hidden="true" />
          <span>Offline</span>
        </Link>
      ) : showUnreachable ? (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 dark:bg-slate-800/95 text-slate-100 border border-slate-700/80 px-3 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm"
          title="Connected to network, but server is currently unreachable."
        >
          <AlertCircle className="h-3 w-3 text-amber-400 shrink-0" aria-hidden="true" />
          <span>Server unreachable</span>
        </span>
      ) : showDownloading ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 text-slate-100 border border-slate-700/80 px-3 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm">
          <Download className="h-3 w-3 text-sky-400 shrink-0" aria-hidden="true" />
          <span>Downloading...</span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 text-slate-100 border border-slate-700/80 px-3 py-1.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm">
          <RefreshCw className="h-3 w-3 text-sky-400 animate-spin shrink-0" aria-hidden="true" />
          <span>Syncing...</span>
        </span>
      )}
    </div>
  );
}
