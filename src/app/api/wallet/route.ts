import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbStore } from "@/lib/db/in-memory-store";
import { WalletAndLedgerService, hashWalletPin } from "@/lib/financial/wallet-service";
import { AuthorizationGuard, UserAuthContext } from "@/lib/auth/roles";
import { verifyUserCredentials, findUserById } from "@/lib/auth/user-store";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { MarzPayProvider } from "@/lib/payments/marzpay-adapter";
import {
  persistDepositAttemptToSupabase,
  persistOrderAndEntitlementToSupabase,
  persistPayoutItemToSupabase,
  persistWalletStateToSupabase,
  syncDocumentsFromSupabase,
  syncWalletAndEntitlementsFromSupabase,
} from "@/lib/supabase/persistence";
import {
  sendLecturerSaleEmail,
  sendPurchaseReceiptEmail,
  sendWalletReceiptEmail,
} from "@/lib/notifications/notification-service";

function hashPin(pin: string): string {
  return hashWalletPin(pin.trim());
}

export async function GET(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json(
      { error: "UNAUTHORIZED: Please sign in to access your wallet." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const callerId = sessionUser.id;
  const targetUserId = searchParams.get("targetUserId") || callerId;
  const walletType = (searchParams.get("walletType") || "student") as "student" | "lecturer";
  const queryType = searchParams.get("type"); // "balance" | "transactions" | "full"
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.max(1, Math.min(50, parseInt(searchParams.get("limit") || "10", 10)));

  // Auto-register role in dbStore for dynamic users
  if (!dbStore.userRoles.has(callerId)) {
    dbStore.userRoles.set(callerId, [sessionUser.role === "admin" ? "admin" : walletType]);
  }

  const callerRoles = dbStore.userRoles.get(callerId) || [walletType];
  const callerContext: UserAuthContext = {
    userId: callerId,
    email: dbStore.profiles.find((p) => p.id === callerId)?.email || "",
    roles: callerRoles,
  };

  // Enforce strict wallet ownership boundary
  if (!AuthorizationGuard.canAccessWallet(callerContext, targetUserId)) {
    return NextResponse.json(
      { error: "FORBIDDEN: You cannot inspect another user's wallet or financial records" },
      { status: 403 }
    );
  }

  const targetUser = findUserById(targetUserId);
  await syncWalletAndEntitlementsFromSupabase(targetUserId, walletType, {
    email: targetUser?.email,
    fullName: targetUser?.fullName,
  });

  let wallet = dbStore.walletAccounts.find(
    (w) => w.userId === targetUserId && w.walletType === walletType
  );

  // Auto-provision wallet account if not yet created
  if (!wallet) {
    wallet = {
      id: `wal-${targetUserId}`,
      userId: targetUserId,
      walletType,
      currency: "UGX",
      ledgerAccountId: walletType === "lecturer" ? "acc-2020-lecturer-payables" : "acc-2010-student-wallets",
      spendableBalanceUGX: 0,
      reservedBalanceUGX: 0,
      pinHash: undefined,
      pinAttempts: 0,
      isLocked: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dbStore.walletAccounts.push(wallet);
  }

  // 1. Fast Balance-Only Query (Sub-5ms response for real-time header/balance updates)
  if (queryType === "balance") {
    // Calculate summary statistics for lecturer
    const lecturerProfile = dbStore.lecturerProfiles.find((l) => l.userId === targetUserId);
    const lecturerPayouts = lecturerProfile
      ? dbStore.payoutItems.filter((p) => p.lecturerId === lecturerProfile.id)
      : [];

    const totalWithdrawnUGX = lecturerPayouts
      .filter((p) => p.status === "paid")
      .reduce((sum, p) => sum + p.amountUGX, 0);

    const pendingPayoutsUGX = lecturerPayouts
      .filter((p) => p.status === "pending" || p.status === "processing")
      .reduce((sum, p) => sum + p.amountUGX, 0);

    return NextResponse.json({
      success: true,
      wallet: {
        id: wallet.id,
        walletRef: wallet.id,
        userId: wallet.userId,
        walletType: wallet.walletType,
        currency: wallet.currency,
        spendableBalanceUGX: wallet.spendableBalanceUGX,
        reservedBalanceUGX: wallet.reservedBalanceUGX,
        totalWithdrawnUGX,
        pendingPayoutsUGX,
        hasPin: Boolean(wallet.pinHash),
        isLocked: wallet.isLocked,
        updatedAt: wallet.updatedAt,
      },
    });
  }

  // 2. Paginated Transactions Query
  if (queryType === "transactions") {
    const orders = dbStore.orders.filter((o) => o.studentId === targetUserId);
    const deposits = dbStore.depositAttempts.filter((d) => d.studentId === targetUserId);
    const lecturerProfile = dbStore.lecturerProfiles.find((l) => l.userId === targetUserId);
    const lecturerPayouts = lecturerProfile
      ? dbStore.payoutItems.filter((p) => p.lecturerId === lecturerProfile.id)
      : [];

    // Unified transaction stream
    const allTxns: Array<{
      id: string;
      type: "PURCHASE" | "DEPOSIT" | "PAYOUT_WITHDRAWAL";
      reference: string;
      amountUGX: number;
      status: string;
      provider?: string;
      description?: string;
      createdAt: string;
    }> = [
      ...deposits.map((d) => ({
        id: d.id,
        type: "DEPOSIT" as const,
        reference: d.reference,
        amountUGX: d.amountUGX,
        status: d.status,
        provider: d.provider,
        description: `Mobile Money Deposit (${d.provider})`,
        createdAt: d.createdAt,
      })),
      ...orders.map((o) => ({
        id: o.id,
        type: "PURCHASE" as const,
        reference: o.orderNumber,
        amountUGX: o.grossAmountUGX,
        status: o.status,
        description: `Study Material Purchase (#${o.orderNumber})`,
        createdAt: o.createdAt,
      })),
      ...lecturerPayouts.map((p) => ({
        id: p.id,
        type: "PAYOUT_WITHDRAWAL" as const,
        reference: p.payoutReference,
        amountUGX: p.amountUGX,
        status: p.status,
        provider: p.destinationPhone.startsWith("077") || p.destinationPhone.startsWith("078") ? "MTN" : "AIRTEL",
        description: `Mobile Money Withdrawal to ${p.destinationPhone}`,
        createdAt: p.createdAt,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = allTxns.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const paginated = allTxns.slice((page - 1) * limit, page * limit);

    return NextResponse.json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      transactions: paginated,
    });
  }

  // 3. Full / Default Query (Backwards compatible)
  const orders = dbStore.orders.filter((o) => o.studentId === targetUserId);
  const entitlements = dbStore.entitlements.filter(
    (e) => e.studentId === targetUserId && e.isActive
  );
  const deposits = dbStore.depositAttempts.filter((d) => d.studentId === targetUserId);

  const lecturerProfile = dbStore.lecturerProfiles.find((l) => l.userId === targetUserId);
  const lecturerPayouts = lecturerProfile
    ? dbStore.payoutItems.filter((p) => p.lecturerId === lecturerProfile.id)
    : [];

  const totalWithdrawnUGX = lecturerPayouts
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amountUGX, 0);

  const pendingPayoutsUGX = lecturerPayouts
    .filter((p) => p.status === "pending" || p.status === "processing")
    .reduce((sum, p) => sum + p.amountUGX, 0);

  return NextResponse.json({
    wallet: {
      ...wallet,
      walletRef: wallet.id,
      totalWithdrawnUGX,
      pendingPayoutsUGX,
      hasPin: Boolean(wallet.pinHash),
    },
    orders,
    entitlements,
    deposits,
    lecturerPayouts,
    settings: dbStore.settings,
  });
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getAuthenticatedRequestUser(req);
    if (!sessionUser) {
      return NextResponse.json(
        { error: "UNAUTHORIZED: Please sign in to perform wallet operations." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { action } = body;

    // PIN Management Actions
    if (action === "set_pin") {
      const { userId, newPin, currentPassword } = body;
      if (userId && userId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot modify another user's PIN." }, { status: 403 });
      }
      const targetUserId = sessionUser.id;
      if (!newPin || !/^\d{4}$/.test(String(newPin))) {
        return NextResponse.json(
          { error: "PIN must be exactly 4 digits." },
          { status: 400 }
        );
      }

      // If user is setting a new PIN, verify account password if provided
      const user = findUserById(targetUserId);
      if (user && currentPassword) {
        const verified = verifyUserCredentials(user.email, currentPassword);
        if (!verified) {
          return NextResponse.json(
            { error: "Incorrect account password." },
            { status: 401 }
          );
        }
      }

      const wallet = dbStore.walletAccounts.find((w) => w.userId === targetUserId);
      if (wallet) {
        wallet.pinHash = hashPin(String(newPin));
        wallet.pinAttempts = 0;
        wallet.isLocked = false;
        wallet.updatedAt = new Date().toISOString();
        await persistWalletStateToSupabase(targetUserId, wallet, {
          email: user?.email,
          fullName: user?.fullName,
        });
      }

      return NextResponse.json({
        success: true,
        message: "4-digit security PIN set successfully.",
      });
    }

    if (action === "verify_pin") {
      const { userId, pin } = body;
      if (userId && userId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot verify another user's PIN." }, { status: 403 });
      }
      const targetUserId = sessionUser.id;
      const wallet = dbStore.walletAccounts.find((w) => w.userId === targetUserId);
      if (!wallet) {
        return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
      }

      if (wallet.isLocked) {
        return NextResponse.json(
          { error: "Wallet is locked due to too many incorrect PIN attempts. Contact support or reset PIN." },
          { status: 423 }
        );
      }

      const hashedInput = hashPin(String(pin || ""));
      if (wallet.pinHash && wallet.pinHash === hashedInput) {
        wallet.pinAttempts = 0;
        await persistWalletStateToSupabase(targetUserId, wallet);
        return NextResponse.json({ success: true, verified: true });
      }

      // Failed attempt
      wallet.pinAttempts = (wallet.pinAttempts || 0) + 1;
      if (wallet.pinAttempts >= 5) {
        wallet.isLocked = true;
        await persistWalletStateToSupabase(targetUserId, wallet);
        return NextResponse.json(
          { error: "PIN locked after 5 failed attempts. Please reset your PIN." },
          { status: 423 }
        );
      }

      await persistWalletStateToSupabase(targetUserId, wallet);

      return NextResponse.json(
        {
          error: `Incorrect PIN. ${5 - wallet.pinAttempts} attempts remaining before lock.`,
          attemptsRemaining: 5 - wallet.pinAttempts,
        },
        { status: 400 }
      );
    }

    if (action === "deposit_initiate") {
      if (body.studentId && body.studentId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot initiate deposit for another user." }, { status: 403 });
      }
      const targetStudentId = sessionUser.id;
      const studentUser = findUserById(targetStudentId);
      await syncWalletAndEntitlementsFromSupabase(targetStudentId, "student", {
        email: studentUser?.email,
        fullName: studentUser?.fullName,
      });
      const res = await WalletAndLedgerService.initiateDeposit({
        studentId: targetStudentId,
        phoneNumber: body.phoneNumber,
        amountUGX: Number(body.amountUGX),
        reference: body.reference,
      });
      if (res.success && res.deposit) {
        await persistDepositAttemptToSupabase(res.deposit, {
          email: studentUser?.email,
          fullName: studentUser?.fullName,
        });
      }
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === "deposit_check_status") {
      const { reference } = body;
      const dep = dbStore.depositAttempts.find((d) => d.reference === reference);
      if (!dep) {
        return NextResponse.json({ success: false, status: "not_found", error: "Deposit reference not found." }, { status: 404 });
      }
      if (dep.studentId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot inspect another student's deposit." }, { status: 403 });
      }
      if (dep.status === "completed") {
        const wallet = dbStore.walletAccounts.find((w) => w.userId === dep.studentId);
        return NextResponse.json({ success: true, status: "completed", newBalanceUGX: wallet?.spendableBalanceUGX });
      }
      if (dep.status === "failed") {
        return NextResponse.json({ success: false, status: "failed", error: dep.failureReason || "Deposit failed or cancelled on handset." });
      }

      const marz = new MarzPayProvider(dep.provider);
      const txStatus = await marz.checkTransactionStatus(dep.providerTransactionId || dep.reference);
      if (txStatus === "completed") {
        const confirmRes = WalletAndLedgerService.confirmDepositWebhook({
          eventId: `POLL-${dep.reference}`,
          reference: dep.reference,
          provider: dep.provider,
          status: "SUCCESSFUL",
          amountUGX: dep.amountUGX,
        });
        if (confirmRes.success) {
          const studentUser = findUserById(dep.studentId);
          await persistDepositAttemptToSupabase(dep, { email: studentUser?.email, fullName: studentUser?.fullName });
          const wallet = dbStore.walletAccounts.find((w) => w.userId === dep.studentId);
          if (wallet) {
            await persistWalletStateToSupabase(dep.studentId, wallet, { email: studentUser?.email, fullName: studentUser?.fullName });
          }
          return NextResponse.json({ success: true, status: "completed", newBalanceUGX: confirmRes.newBalanceUGX });
        }
      } else if (txStatus === "failed") {
        WalletAndLedgerService.confirmDepositWebhook({
          eventId: `POLL-FAIL-${dep.reference}`,
          reference: dep.reference,
          provider: dep.provider,
          status: "FAILED",
          amountUGX: dep.amountUGX,
          failureReason: "Declined or cancelled on Mobile Money handset",
        });
        await persistDepositAttemptToSupabase(dep);
        return NextResponse.json({ success: false, status: "failed", error: "Payment was declined or cancelled on your phone." });
      }

      return NextResponse.json({ success: true, status: "pending" });
    }

    if (action === "deposit_confirm_webhook") {
      if (process.env.NODE_ENV === "production" && sessionUser.role !== "admin") {
        return NextResponse.json(
          { error: "FORBIDDEN: Deposits can only be confirmed via verified payment provider webhooks." },
          { status: 403 }
        );
      }
      const res = WalletAndLedgerService.confirmDepositWebhook({
        eventId: body.eventId || `EVT-${Date.now()}`,
        reference: body.reference,
        provider: body.provider || "MTN",
        status: body.status || "SUCCESSFUL",
        amountUGX: Number(body.amountUGX),
      });
      if (res.success) {
        const dep = dbStore.depositAttempts.find((d) => d.reference === body.reference);
        if (dep) {
          const studentUser = findUserById(dep.studentId);
          await persistDepositAttemptToSupabase(dep, {
            email: studentUser?.email,
            fullName: studentUser?.fullName,
          });
          const wallet = dbStore.walletAccounts.find((w) => w.userId === dep.studentId);
          if (wallet) {
            await persistWalletStateToSupabase(dep.studentId, wallet, {
              email: studentUser?.email,
              fullName: studentUser?.fullName,
            });
          }
          if (dep.status === "completed") {
            await sendWalletReceiptEmail({
              userId: dep.studentId,
              recipientEmail: studentUser?.email,
              recipientName: studentUser?.fullName || "Student",
              type: "deposit",
              providerLabel: `${dep.provider} Mobile Money`,
              reference: dep.reference,
              amountUGX: dep.amountUGX,
              newBalanceUGX: wallet?.spendableBalanceUGX,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === "purchase_bundle") {
      const targetStudentId = sessionUser.id;
      const bundle = dbStore.collections.find(
        (c) => c.id === body.bundleId || c.shareCode === body.shareCode
      );
      if (!bundle || !bundle.isPublished) {
        return NextResponse.json({ success: false, error: "Bundle not found or unpublished." }, { status: 404 });
      }

      const ownedSet = new Set(
        dbStore.entitlements
          .filter((e) => e.studentId === targetStudentId && e.isActive)
          .map((e) => e.documentId)
      );
      const unownedIds = bundle.documentIds.filter((id) => !ownedSet.has(id));
      if (unownedIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "You already own all materials included in this bundle." },
          { status: 400 }
        );
      }

      const bundleDocs = bundle.documentIds
        .map((id) => dbStore.documents.find((d) => d.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      const fullIndividualTotal = bundleDocs.reduce((s, d) => s + (d.priceUGX || 0), 0);
      const baseBundlePrice =
        typeof bundle.bundlePriceUGX === "number"
          ? bundle.bundlePriceUGX
          : Math.round(fullIndividualTotal * 0.8);

      const finalChargeUGX = Math.max(
        500,
        Math.round((baseBundlePrice * unownedIds.length) / Math.max(1, bundle.documentIds.length))
      );

      const studentWallet = dbStore.walletAccounts.find(
        (w) => w.userId === targetStudentId && w.walletType === "student"
      );
      if (!studentWallet || studentWallet.spendableBalanceUGX < finalChargeUGX) {
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient wallet balance. Required UGX ${finalChargeUGX.toLocaleString()} for ${unownedIds.length} remaining document(s).`,
          },
          { status: 400 }
        );
      }

      studentWallet.spendableBalanceUGX -= finalChargeUGX;
      const pct = dbStore.settings.commissionPercent || 15;
      const platformFee = Math.floor((finalChargeUGX * pct) / 100);
      const lecturerNet = finalChargeUGX - platformFee;

      const lecProfile = dbStore.lecturerProfiles.find(
        (l) => l.id === bundle.lecturerId || l.userId === bundle.lecturerId
      );
      if (lecProfile) {
        const lecWallet = dbStore.walletAccounts.find((w) => w.userId === lecProfile.userId);
        if (lecWallet) {
          lecWallet.spendableBalanceUGX += lecturerNet;
        }
      }

      const now = new Date().toISOString();
      for (const docId of unownedIds) {
        const docObj = bundleDocs.find((d) => d.id === docId);
        dbStore.entitlements.push({
          id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          studentId: targetStudentId,
          documentId: docId,
          documentVersion: docObj?.currentVersion || 1,
          orderId: `ord-bnd-${Date.now()}`,
          isActive: true,
          grantedAt: now,
        });
      }

      bundle.salesCount = (bundle.salesCount || 0) + 1;
      bundle.revenueUGX = (bundle.revenueUGX || 0) + lecturerNet;

      return NextResponse.json({
        success: true,
        chargedUGX: finalChargeUGX,
        unlockedDocumentIds: unownedIds,
        skippedOwnedCount: bundle.documentIds.length - unownedIds.length,
        lecturerNetUGX: lecturerNet,
      });
    }

    if (action === "purchase_document") {
      if (body.studentId && body.studentId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot purchase on behalf of another student." }, { status: 403 });
      }
      const targetStudentId = sessionUser.id;
      const studentUser = findUserById(targetStudentId);
      dbStore.loadCustomDocuments();
      await syncDocumentsFromSupabase();
      await syncWalletAndEntitlementsFromSupabase(targetStudentId, "student", {
        email: studentUser?.email,
        fullName: studentUser?.fullName,
      });
      const res = WalletAndLedgerService.purchaseDocumentWithWallet({
        studentId: targetStudentId,
        documentId: body.documentId,
        idempotencyKey: body.idempotencyKey,
        pin: body.pin,
      });
      if (res.success && res.order && res.entitlement) {
        const studentWallet = dbStore.walletAccounts.find((w) => w.userId === targetStudentId);
        const purchasedDoc = dbStore.documents.find((d) => d.id === body.documentId);
        const lecProfile = purchasedDoc
          ? dbStore.lecturerProfiles.find((l) => l.id === purchasedDoc.lecturerId)
          : undefined;
        const lecturerWallet = lecProfile
          ? dbStore.walletAccounts.find((w) => w.userId === lecProfile.userId)
          : undefined;

        await persistOrderAndEntitlementToSupabase({
          order: res.order,
          entitlement: res.entitlement,
          studentWallet,
          lecturerUserId: lecProfile?.userId,
          lecturerWallet,
          userInfo: {
            email: studentUser?.email,
            fullName: studentUser?.fullName,
          },
        });

        const studentProfile = dbStore.profiles.find((p) => p.id === targetStudentId);
        const inst = purchasedDoc
          ? dbStore.institutions.find((i) => i.id === purchasedDoc.institutionId)
          : undefined;
        const course = purchasedDoc
          ? dbStore.courses.find((c) => c.id === purchasedDoc.courseUnitId)
          : undefined;

        await sendPurchaseReceiptEmail({
          userId: targetStudentId,
          studentName: studentUser?.fullName || studentProfile?.fullName || "Student",
          studentEmail: studentUser?.email || studentProfile?.email,
          documentId: body.documentId,
          documentTitle: purchasedDoc?.title || "Study Material",
          institutionName: inst?.name,
          courseName: course?.name,
          lecturerName: lecProfile?.fullName,
          receiptReference: res.order.receiptReference,
          orderNumber: res.order.orderNumber,
          amountUGX: res.order.grossAmountUGX,
          purchasedAt: res.order.createdAt,
        });

        if (lecProfile?.userId) {
          const lecUser = findUserById(lecProfile.userId);
          await sendLecturerSaleEmail({
            lecturerUserId: lecProfile.userId,
            lecturerEmail: lecProfile.institutionalEmail || lecUser?.email,
            lecturerName: lecProfile.fullName || lecUser?.fullName || "Lecturer",
            documentTitle: purchasedDoc?.title || "Study Material",
            orderNumber: res.order.orderNumber,
            grossAmountUGX: res.order.grossAmountUGX,
            lecturerEarningsUGX: res.order.lecturerEarningsUGX,
            newBalanceUGX: lecturerWallet?.spendableBalanceUGX,
            purchasedAt: res.order.createdAt,
          });
        }
      }
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === "student_withdraw") {
      if (body.studentId && body.studentId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot withdraw from another student's wallet." }, { status: 403 });
      }
      const targetStudentId = sessionUser.id;
      const studentUser = findUserById(targetStudentId);
      await syncWalletAndEntitlementsFromSupabase(targetStudentId, "student", {
        email: studentUser?.email,
        fullName: studentUser?.fullName,
      });
      const res = WalletAndLedgerService.initiateStudentWithdrawal({
        studentId: targetStudentId,
        destinationPhone: body.destinationPhone,
        amountUGX: Number(body.amountUGX),
        idempotencyKey: body.idempotencyKey || `WD-${Date.now()}`,
        pin: body.pin,
      });
      if (res.success) {
        const wallet = dbStore.walletAccounts.find((w) => w.userId === targetStudentId);
        if (wallet) {
          await persistWalletStateToSupabase(targetStudentId, wallet, {
            email: studentUser?.email,
            fullName: studentUser?.fullName,
          });
        }
        await sendWalletReceiptEmail({
          userId: targetStudentId,
          recipientEmail: studentUser?.email,
          recipientName: studentUser?.fullName || "Student",
          type: "withdrawal",
          providerLabel: `Mobile Money (${body.destinationPhone || "MTN/Airtel"})`,
          reference: res.withdrawalReference || `WD-${Date.now()}`,
          amountUGX: Number(body.amountUGX),
          newBalanceUGX: wallet?.spendableBalanceUGX,
          timestamp: new Date().toISOString(),
        });
      }
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === "lecturer_payout") {
      const lecForSession = dbStore.lecturerProfiles.find((l) => l.userId === sessionUser.id);
      const targetLecturerId = body.lecturerId || lecForSession?.id || "lec-1";
      const targetLec = dbStore.lecturerProfiles.find((l) => l.id === targetLecturerId);
      if (targetLec && targetLec.userId !== sessionUser.id && sessionUser.role !== "admin") {
        return NextResponse.json({ error: "FORBIDDEN: Cannot request payout for another lecturer." }, { status: 403 });
      }
      const res = WalletAndLedgerService.requestLecturerPayout({
        lecturerId: targetLecturerId,
        amountUGX: Number(body.amountUGX),
        idempotencyKey: body.idempotencyKey || `PAY-${Date.now()}`,
      });
      if (res.success) {
        const lec = dbStore.lecturerProfiles.find((l) => l.id === targetLecturerId);
        if (res.payoutItem) {
          await persistPayoutItemToSupabase(
            res.payoutItem,
            lec?.userId,
            lec?.institutionalEmail
          );
        }
        if (lec) {
          const wallet = dbStore.walletAccounts.find((w) => w.userId === lec.userId);
          if (wallet) {
            await persistWalletStateToSupabase(lec.userId, wallet, {
              fullName: lec.fullName,
            });
          }
          const lecUser = findUserById(lec.userId);
          await sendWalletReceiptEmail({
            userId: lec.userId,
            recipientEmail: lec.institutionalEmail || lecUser?.email,
            recipientName: lec.fullName || lecUser?.fullName || "Lecturer",
            type: "payout",
            providerLabel: `${lec.payoutNetwork || "Mobile Money"} (${lec.payoutMobileNumber || "Registered Number"})`,
            reference: res.payoutItem?.id || `PAY-${Date.now()}`,
            amountUGX: Number(body.amountUGX),
            newBalanceUGX: wallet?.spendableBalanceUGX,
            timestamp: new Date().toISOString(),
          });
        }
      }
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    return NextResponse.json({ error: "UNKNOWN_WALLET_ACTION" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unexpected wallet server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
