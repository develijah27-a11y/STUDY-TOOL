/**
 * Resilient low-bandwidth fetch utility for SomaUG:
 * - Enforces request timeouts (never hangs indefinitely on 2G/3G)
 * - Deduplicates concurrent identical GET requests
 * - Retries transient GET failures with exponential backoff (never retries non-idempotent POSTs)
 */

const inFlightGets = new Map<string, Promise<Response>>();

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  deduplicate?: boolean;
}

export async function resilientFetch(
  input: string,
  options: ResilientFetchOptions = {}
): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxRetries = method === "GET" ? (options.retries ?? 1) : 0;
  const deduplicate = method === "GET" && (options.deduplicate ?? true);

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("OFFLINE: No active internet connection.");
  }

  if (deduplicate && inFlightGets.has(input)) {
    const existing = inFlightGets.get(input)!;
    const res = await existing;
    return res.clone();
  }

  const execute = async (): Promise<Response> => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(input, {
          ...options,
          signal: options.signal || controller.signal,
        });
        clearTimeout(timer);
        if (res.status >= 500 && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
          continue;
        }
        return res;
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
          continue;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Network request failed");
  };

  if (deduplicate) {
    const p = execute().finally(() => {
      inFlightGets.delete(input);
    });
    inFlightGets.set(input, p);
    const res = await p;
    return res.clone();
  }

  return execute();
}
