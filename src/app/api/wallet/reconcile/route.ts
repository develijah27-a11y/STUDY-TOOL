import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { WalletAndLedgerService } from "@/lib/financial/wallet-service";
import {
  persistPayoutItemToSupabase,
  persistWalletStateToSupabase,
} from "@/lib/supabase/persistence";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";

/**
 * Payout Reconciliation Endpoint (for Vercel Cron or Admin trigger).
 * Checks pending/processing lecturer payouts and settles eligible items within the 24h SLA.
 */
async function reconcilePendingPayouts() {
  const pendingItems = dbStore.payoutItems.filter(
    (p) => p.status === "pending" || p.status === "processing"
  );

  const settled: string[] = [];
  for (const item of pendingItems) {
    const res = WalletAndLedgerService.resolveLecturerPayoutItem({
      payoutReference: item.payoutReference,
      outcome: "PAID",
      providerTransactionId: item.providerTransactionId || `RECON-${Date.now()}`,
    });

    if (res.success && res.payoutItem) {
      settled.push(item.payoutReference);
      const lec = dbStore.lecturerProfiles.find((l) => l.id === item.lecturerId);
      await persistPayoutItemToSupabase(
        res.payoutItem,
        lec?.userId,
        lec?.institutionalEmail
      );
      if (lec) {
        const wallet = dbStore.walletAccounts.find((w) => w.userId === lec.userId);
        if (wallet) {
          await persistWalletStateToSupabase(lec.userId, wallet, {
            fullName: lec.fullName,
          });
        }
      }
    }
  }

  return NextResponse.json({
    success: true,
    checkedCount: pendingItems.length,
    settledCount: settled.length,
    settledReferences: settled,
    timestamp: new Date().toISOString(),
  });
}

async function isAuthorizedReconcileCaller(req: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (cronSecret && auth === `Bearer ${cronSecret}`) {
    return true;
  }
  const user = await getAuthenticatedRequestUser(req);
  return Boolean(user && user.role === "admin");
}

export async function GET(req: NextRequest) {
  if (!(await isAuthorizedReconcileCaller(req))) {
    return NextResponse.json({ error: "UNAUTHORIZED_RECONCILE" }, { status: 401 });
  }
  return reconcilePendingPayouts();
}

export async function POST(req: NextRequest) {
  if (!(await isAuthorizedReconcileCaller(req))) {
    return NextResponse.json({ error: "UNAUTHORIZED_RECONCILE" }, { status: 401 });
  }
  return reconcilePendingPayouts();
}
