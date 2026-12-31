import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { resilientFetch } from "@/lib/performance/resilient-fetch";
import {
  getDataSaverMode,
  setDataSaverMode,
  isDataSaverActive,
} from "@/lib/performance/data-saver";

describe("resilientFetch", () => {
  const originalFetch = global.fetch;
  const originalNavigator = global.navigator;

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(global, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    Object.defineProperty(global, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
  });

  it("deduplicates concurrent identical GET requests and clones responses", async () => {
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve(
                new Response(JSON.stringify({ ok: true }), {
                  status: 200,
                  headers: { "Content-Type": "application/json" },
                })
              ),
            15
          )
        )
    );
    global.fetch = fetchMock;

    const [r1, r2] = await Promise.all([
      resilientFetch("/api/catalogue"),
      resilientFetch("/api/catalogue"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await r1.json()).toEqual({ ok: true });
    expect(await r2.json()).toEqual({ ok: true });
  });

  it("retries transient 500 errors on GET requests", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Server Error", { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ recovered: true }), { status: 200 })
      );
    global.fetch = fetchMock;

    const res = await resilientFetch("/api/catalogue?retry=1", { retries: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recovered: true });
  });

  it("never retries non-idempotent POST requests", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("Server Error", { status: 500 }));
    global.fetch = fetchMock;

    const res = await resilientFetch("/api/payments/initiate", {
      method: "POST",
      body: JSON.stringify({ amount: 5000 }),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(500);
  });

  it("aborts slow requests when timeoutMs expires", async () => {
    const fetchMock = vi.fn().mockImplementation(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    global.fetch = fetchMock;

    await expect(
      resilientFetch("/api/slow-endpoint", { timeoutMs: 25, retries: 0 })
    ).rejects.toThrow(/Aborted/);
  });

  it("fails fast with OFFLINE error when navigator.onLine is false", async () => {
    Object.defineProperty(global, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    const fetchMock = vi.fn();
    global.fetch = fetchMock;

    await expect(resilientFetch("/api/catalogue")).rejects.toThrow(/OFFLINE/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("DataSaver preference", () => {
  it("persists and reports active state for data_saver and standard modes", () => {
    setDataSaverMode("data_saver");
    expect(getDataSaverMode()).toBe("data_saver");
    expect(isDataSaverActive()).toBe(true);

    setDataSaverMode("standard");
    expect(getDataSaverMode()).toBe("standard");
    expect(isDataSaverActive()).toBe(false);
  });
});
