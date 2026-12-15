"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  QrCode,
  Camera,
  AlertCircle,
  ShieldCheck,
  XCircle,
} from "lucide-react";

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export default function DocumentQRResolverPage() {
  const params = useParams();
  const router = useRouter();
  const rawCode = String(params?.code || "").trim();

  const [inputCode, setInputCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live Camera QR Scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleScannedValue = useCallback(
    (rawValue: string) => {
      const value = rawValue.trim();
      if (!value) return;
      stopCamera();

      // Extract /d/<code> or /catalogue/<id> if full URL
      try {
        if (value.startsWith("http://") || value.startsWith("https://")) {
          const url = new URL(value);
          if (url.pathname.startsWith("/d/") || url.pathname.startsWith("/catalogue/")) {
            router.push(url.pathname);
            return;
          }
        }
      } catch { }

      if (value.startsWith("/d/") || value.startsWith("/catalogue/")) {
        router.push(value);
        return;
      }

      router.push(`/d/${encodeURIComponent(value)}`);
    },
    [router, stopCamera]
  );

  const startCameraScanner = async () => {
    setCameraError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported on this browser. Enter the document code manually below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      // Attach stream after render
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => { });
        }
      }, 60);

      if (typeof window !== "undefined" && window.BarcodeDetector) {
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        scanTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0]?.rawValue) {
              handleScannedValue(barcodes[0].rawValue);
            }
          } catch { }
        }, 350);
      } else {
        setCameraError(
          "Live auto-detection is unavailable on this browser. Please enter the document code below or use your phone's built-in camera app."
        );
      }
    } catch {
      setCameraError("Camera permission denied or unavailable. Please allow camera access or enter the document code below.");
      stopCamera();
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    async function resolveQrLink() {
      if (!rawCode || rawCode === "index") {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch("/api/catalogue");
        const data = await res.json();
        const docs = data.documents || [];

        const normalized = rawCode.toLowerCase().replace(/\s+/g, "");
        const matched = docs.find((d: any) => {
          const docAccessCode = (d.accessCode || "").toLowerCase().replace(/\s+/g, "");
          const docId = (d.id || "").toLowerCase().replace(/\s+/g, "");
          const courseCode = (d.courseCode || "").toLowerCase().replace(/\s+/g, "");
          return (
            docAccessCode === normalized ||
            docId === normalized ||
            courseCode === normalized
          );
        });

        if (matched) {
          router.replace(`/catalogue/${matched.id}`);
        } else {
          setLoading(false);
          setError("No academic publication found matching this QR link or code.");
        }
      } catch {
        setLoading(false);
        setError("Network error resolving document.");
      }
    }

    resolveQrLink();
  }, [rawCode, router]);

  return (
    <div className="min-h-[70svh] flex items-center justify-center container mx-auto px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xl text-center space-y-5">
        {loading ? (
          <div className="space-y-4 py-8">
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-sky-600 border-t-transparent" />
            <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
              Opening Academic Document...
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Redirecting to SomaUG Academic
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 shadow-sm">
              <QrCode className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Verified Document Access</span>
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">
                Document QR Scanner
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Scan a SomaUG QR code with your camera or enter the document code below.
              </p>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs text-red-800 dark:text-red-300 flex items-center gap-2 text-left font-semibold">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Manual Document Code Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputCode.trim()) {
                  router.push(`/d/${encodeURIComponent(inputCode.trim())}`);
                }
              }}
              className="space-y-2 text-left bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl"
            >
              <label htmlFor="qr-manual-code" className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Enter Document Code or Course Unit
              </label>
              <div className="flex gap-2">
                <input
                  id="qr-manual-code"
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder="e.g. CSC 2101 or document code"
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none"
                />
                <button
                  type="submit"
                  disabled={!inputCode.trim()}
                  className="rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-bold transition shadow-sky-soft shrink-0"
                >
                  Open
                </button>
              </div>
            </form>

            {/* Live Camera QR Viewfinder */}
            <div className="space-y-3">
              <div className="relative rounded-2xl bg-slate-950 p-4 text-center border border-slate-800 overflow-hidden">
                {cameraActive ? (
                  <div className="space-y-3">
                    <div className="relative mx-auto w-full max-w-[260px] aspect-square rounded-2xl overflow-hidden border-2 border-sky-400">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        className="w-full h-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-4 top-1/2 h-0.5 bg-sky-400/90 shadow-[0_0_12px_#38bdf8]" />
                    </div>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white transition"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Stop Camera</span>
                    </button>
                  </div>
                ) : (
                  <div className="py-4 space-y-3">
                    <div className="relative mx-auto w-36 h-36 border-2 border-sky-400/70 rounded-2xl flex items-center justify-center">
                      <Camera className="h-12 w-12 text-white/40" aria-hidden="true" />
                    </div>
                    <button
                      type="button"
                      onClick={startCameraScanner}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-700 hover:bg-orange-800 px-5 py-2.5 text-xs font-bold text-white shadow-orange-soft transition"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Start Camera Scanner</span>
                    </button>
                  </div>
                )}

                {cameraError && (
                  <p role="alert" className="text-xs text-amber-300 font-medium pt-3">
                    {cameraError}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <Link href="/catalogue" className="font-bold text-sky-600 dark:text-sky-400 hover:underline">
                Browse Catalogue →
              </Link>
              <Link href="/" className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium">
                Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
