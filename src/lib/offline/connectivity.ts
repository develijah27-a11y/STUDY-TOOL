/**
 * Connectivity State Manager for SomaUG Academic
 * Distinguishes browser offline, server unreachable, weak connectivity, and active sync/download states.
 */

export type NetworkStatus =
  | "online"
  | "offline"
  | "server_unreachable"
  | "weak"
  | "connecting"
  | "downloading"
  | "sync_pending";

export interface NetworkState {
  status: NetworkStatus;
  isOnline: boolean;
  serverReachable: boolean;
  saveData: boolean;
  effectiveType?: string; // "2g" | "3g" | "4g"
  rtt?: number;
  lastCheckedAt?: number;
}

const LISTENERS = new Set<(state: NetworkState) => void>();
let currentState: NetworkState = {
  status: "online",
  isOnline: true,
  serverReachable: true,
  saveData: false,
};

let initialized = false;
let lastProbeAt = 0;
let inFlightProbe: Promise<boolean> | null = null;

export function getNetworkState(): NetworkState {
  return currentState;
}

export function setApplicationNetworkStatus(status: NetworkStatus) {
  currentState = {
    ...currentState,
    status,
    isOnline: status !== "offline",
    serverReachable: status !== "offline" && status !== "server_unreachable",
  };
  notifyListeners();
}

export function reportNetworkProbeResult(ok: boolean, rttMs?: number) {
  const browserOnline = typeof navigator === "undefined" ? true : navigator.onLine;
  if (!browserOnline) {
    currentState = {
      ...currentState,
      status: "offline",
      isOnline: false,
      serverReachable: false,
      lastCheckedAt: Date.now(),
    };
  } else if (!ok) {
    currentState = {
      ...currentState,
      status: "server_unreachable",
      isOnline: true,
      serverReachable: false,
      lastCheckedAt: Date.now(),
    };
  } else {
    const isWeak =
      (typeof rttMs === "number" && rttMs > 1800) ||
      currentState.effectiveType === "slow-2g" ||
      currentState.effectiveType === "2g";
    currentState = {
      ...currentState,
      status: isWeak ? "weak" : "online",
      isOnline: true,
      serverReachable: true,
      rtt: typeof rttMs === "number" ? rttMs : currentState.rtt,
      lastCheckedAt: Date.now(),
    };
  }
  notifyListeners();
}

/**
 * Lightweight, throttled server reachability check (at most once per 30s unless forced).
 * Uses HEAD /manifest.json (excluded from Service Worker cache) to avoid false positives from navigator.onLine.
 */
export async function probeServerReachability(force = false): Promise<boolean> {
  if (typeof window === "undefined") return true;
  if (!navigator.onLine) {
    reportNetworkProbeResult(false);
    return false;
  }

  const now = Date.now();
  if (!force && now - lastProbeAt < 30_000) {
    return currentState.serverReachable;
  }
  if (inFlightProbe) return inFlightProbe;

  lastProbeAt = now;
  inFlightProbe = (async () => {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/manifest.json", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timer);
      const ok = res.ok;
      reportNetworkProbeResult(ok, Date.now() - start);
      return ok;
    } catch {
      clearTimeout(timer);
      reportNetworkProbeResult(false);
      return false;
    } finally {
      inFlightProbe = null;
    }
  })();

  return inFlightProbe;
}

function notifyListeners() {
  for (const listener of LISTENERS) {
    try {
      listener(currentState);
    } catch {
      // ignore
    }
  }
}

export function subscribeNetworkState(
  callback: (state: NetworkState) => void
): () => void {
  LISTENERS.add(callback);
  callback(getNetworkState());

  if (typeof window !== "undefined" && !initialized) {
    initialized = true;

    const updateFromBrowser = () => {
      const isOnline = navigator.onLine;
      const nav = navigator as unknown as {
        connection?: {
          saveData?: boolean;
          effectiveType?: string;
          rtt?: number;
        };
      };
      const effectiveType = nav.connection?.effectiveType;
      const rtt = nav.connection?.rtt;
      const isWeak =
        isOnline &&
        (effectiveType === "slow-2g" ||
          effectiveType === "2g" ||
          (typeof rtt === "number" && rtt > 1800));

      currentState = {
        status: !isOnline ? "offline" : isWeak ? "weak" : "online",
        isOnline,
        serverReachable: isOnline ? currentState.serverReachable : false,
        saveData: Boolean(nav.connection?.saveData),
        effectiveType,
        rtt,
      };
      notifyListeners();
    };

    window.addEventListener("online", () => {
      updateFromBrowser();
      void probeServerReachability(true);
    });
    window.addEventListener("offline", updateFromBrowser);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        updateFromBrowser();
      }
    });
    updateFromBrowser();
  }

  return () => {
    LISTENERS.delete(callback);
  };
}
