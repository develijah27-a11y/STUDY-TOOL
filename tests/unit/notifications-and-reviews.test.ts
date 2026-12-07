import { describe, it, expect, beforeEach } from "vitest";
import { dbStore } from "@/lib/db/in-memory-store";
import { sendTransactionalNotification } from "@/lib/notifications/notification-service";
import { WalletAndLedgerService } from "@/lib/financial/wallet-service";

describe("Transactional Notifications & Payout Reconciliation", () => {
  beforeEach(() => {
    dbStore.resetAndSeed();
  });

  it("creates an unread in-app notification for a user", async () => {
    const item = await sendTransactionalNotification({
      userId: "user-student-1",
      category: "purchase",
      title: "Study Material Unlocked",
      message: "Receipt RCP-123: You unlocked Data Structures notes.",
    });

    expect(item.id).toMatch(/^notif-/);
    expect(item.isRead).toBe(false);
    expect(dbStore.notifications[0].title).toBe("Study Material Unlocked");
  });

  it("reconciles pending lecturer payouts cleanly", () => {
    // Credit lecturer wallet so payout can be requested
    const lecWallet = dbStore.walletAccounts.find((w) => w.userId === "user-lecturer-1");
    expect(lecWallet).toBeDefined();
    lecWallet!.spendableBalanceUGX = 50000;

    const reqRes = WalletAndLedgerService.requestLecturerPayout({
      lecturerId: "lec-1",
      amountUGX: 25000,
      idempotencyKey: "PAY-RECON-TEST-1",
    });

    expect(reqRes.success).toBe(true);
    expect(reqRes.payoutItem?.status).toBe("processing");

    const settleRes = WalletAndLedgerService.resolveLecturerPayoutItem({
      payoutReference: reqRes.payoutItem!.payoutReference,
      outcome: "PAID",
      providerTransactionId: "RECON-TX-1",
    });

    expect(settleRes.success).toBe(true);
    expect(settleRes.payoutItem?.status).toBe("paid");
  });
});
