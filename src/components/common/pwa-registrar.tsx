"use client";

import { useEffect } from "react";
import { performanceMonitor } from "@/lib/performance/metrics";

export default function PwaRegistrar() {
  useEffect(() => {
    performanceMonitor.init();

    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const registerSw = () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          registration.update().catch(() => { });
          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (
                  installingWorker.state === "installed" &&
                  navigator.serviceWorker.controller
                ) {
                  console.info("SomaUG PWA: New version available");
                }
              };
            }
          };
        })
        .catch((err) => {
          console.warn("SomaUG PWA: ServiceWorker registration skipped", err);
        });
    };

    if (document.readyState === "complete") {
      registerSw();
    } else {
      window.addEventListener("load", registerSw, { once: true });
      return () => window.removeEventListener("load", registerSw);
    }
  }, []);

  return null;
}
