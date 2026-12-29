import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { registerUser } from "@/lib/auth/user-store";
import { MarzPayProvider } from "@/lib/payments/marzpay-adapter";
import { POST as postSignUp } from "@/app/api/auth/sign-up/route";
import { POST as postDocuments } from "@/app/api/documents/route";
import { POST as postVerify } from "@/app/api/auth/verify-account/route";
import { POST as postReconcile } from "@/app/api/wallet/reconcile/route";

describe("Pre-Launch Security & Payment Failure Hardening", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks duplicate sign-up email overwrite (account takeover protection)", async () => {
    const email = `takeover-guard-${Date.now()}@students.mak.ac.ug`;
    registerUser({
      email,
      password: "OriginalPassword123",
      fullName: "Original User",
      role: "student",
    });

    const req = new NextRequest("http://localhost:3000/api/auth/sign-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "AttackerPassword123",
        fullName: "Attacker",
        role: "admin",
      }),
    });
    const res = await postSignUp(req);
    expect(res.status).toBe(409);
  });

  it("rejects unauthenticated requests to /api/documents, /api/auth/verify-account, and /api/wallet/reconcile", async () => {
    const docRes = await postDocuments(
      new NextRequest("http://localhost:3000/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish_document", userId: "user-lecturer-1", title: "Spoof" }),
      })
    );
    expect(docRes.status).toBe(401);

    const verRes = await postVerify(
      new NextRequest("http://localhost:3000/api/auth/verify-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user-student-1", role: "student" }),
      })
    );
    expect(verRes.status).toBe(401);

    const recRes = await postReconcile(
      new NextRequest("http://localhost:3000/api/wallet/reconcile", { method: "POST" })
    );
    expect(recRes.status).toBe(401);
  });

  it("never marks HTTP 404 as completed in MarzPay status check and enforces webhook signature in production", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Not found" }), { status: 404 })
    );
    const sandboxProvider = new MarzPayProvider("MTN", { mode: "sandbox", apiKey: "k", apiSecret: "s" });
    const status = await sandboxProvider.checkTransactionStatus("non-existent-tx");
    expect(status).toBe("pending");

    const prodProvider = new MarzPayProvider("MTN", {
      mode: "production",
      apiKey: "k",
      apiSecret: "s",
      webhookSecret: "whsec_test_123",
    });
    await expect(
      prodProvider.verifyWebhook({}, JSON.stringify({ status: "SUCCESSFUL", amount: 5000 }))
    ).rejects.toThrow("Missing webhook signature");
  });
});
