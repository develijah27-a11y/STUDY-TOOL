import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getNetworkState,
  reportNetworkProbeResult,
  setApplicationNetworkStatus,
} from "@/lib/offline/connectivity";

describe("Connectivity State Manager", () => {
  const originalNavigator = global.navigator;

  beforeEach(() => {
    Object.defineProperty(global, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
    setApplicationNetworkStatus("online");
  });

  afterEach(() => {
    Object.defineProperty(global, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
  });

  it("distinguishes online-but-server-unreachable from browser offline", () => {
    reportNetworkProbeResult(false);
    const state = getNetworkState();
    expect(state.isOnline).toBe(true);
    expect(state.serverReachable).toBe(false);
    expect(state.status).toBe("server_unreachable");
  });

  it("marks high-latency responses as weak connectivity", () => {
    reportNetworkProbeResult(true, 2200);
    const state = getNetworkState();
    expect(state.isOnline).toBe(true);
    expect(state.serverReachable).toBe(true);
    expect(state.status).toBe("weak");
  });

  it("restores online status when probe succeeds with normal latency", () => {
    reportNetworkProbeResult(false);
    reportNetworkProbeResult(true, 120);
    const state = getNetworkState();
    expect(state.isOnline).toBe(true);
    expect(state.serverReachable).toBe(true);
    expect(state.status).toBe("online");
  });

  it("marks offline when navigator.onLine is false", () => {
    Object.defineProperty(global, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    reportNetworkProbeResult(false);
    const state = getNetworkState();
    expect(state.isOnline).toBe(false);
    expect(state.serverReachable).toBe(false);
    expect(state.status).toBe("offline");
  });
});
