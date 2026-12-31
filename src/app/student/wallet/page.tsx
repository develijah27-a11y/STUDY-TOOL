"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { formatUGX, formatWalletAccountNumber } from "@/lib/utils";
import { SuccessRingCheck } from "@/components/common/success-ring-check";
import { resilientFetch } from "@/lib/performance/resilient-fetch";
import {
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  CheckCircle2,
  Smartphone,
  BookOpen,
  AlertCircle,
  X,
} from "lucide-react";

interface DepositItem {
  id: string;
  reference: string;
  phoneNumber: string;
  provider: "MTN" | "AIRTEL";
  amountUGX: number;
  status: string;
  createdAt: string;
}

interface OrderItem {
  id: string;
  orderNumber: string;
  documentId: string;
  grossAmountUGX: number;
  receiptReference: string;
  status: string;
  createdAt: string;
}

interface UnifiedTransaction {
  id: string;
  type: "deposit" | "purchase" | "withdrawal";
  reference: string;
  description: string;
  amountUGX: number;
  status: string;
  provider?: string;
  createdAt: string;
}

export default function StudentWalletPage() {
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentName, setStudentName] = useState("Student");
  const [spendableBalance, setSpendableBalance] = useState<number | null>(null);
  const [balanceUnavailable, setBalanceUnavailable] = useState(false);
  const [deposits, setDeposits] = useState<DepositItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Active Action: "deposit" or "withdraw" or null
  const [activeAction, setActiveAction] = useState<"deposit" | "withdraw">("deposit");

  // Deposit State
  const [depositPhone, setDepositPhone] = useState("");
  const [depositAmount, setDepositAmount] = useState(10000);
  const [detectedProvider, setDetectedProvider] = useState<"MTN" | "AIRTEL">("MTN");
  const [depositMessage, setDepositMessage] = useState<string | null>(null);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositing, setDepositing] = useState(false);

  // USSD Handset Prompt Modal
  const [activeUssdPrompt, setActiveUssdPrompt] = useState<{
    reference: string;
    phoneNumber: string;
    provider: "MTN" | "AIRTEL";
    amountUGX: number;
  } | null>(null);
  const [ussdProcessing, setUssdProcessing] = useState(false);

  // Withdrawal State
  const [withdrawPhone, setWithdrawPhone] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState(5000);
  const [withdrawPin, setWithdrawPin] = useState("");
  const [withdrawMessage, setWithdrawMessage] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  // Filter for transactions
  const [historyFilter, setHistoryFilter] = useState<"all" | "deposit" | "purchase">("all");

  // 1. Initialize user from session
  useEffect(() => {
    async function initUser() {
      try {
        const res = await fetch("/api/auth/profile");
        if (res.ok) {
          const data = await res.json();
          if (data?.user?.id) {
            setSelectedStudentId(data.user.id);
            if (data.user.fullName) setStudentName(data.user.fullName);
            return;
          }
        }
      } catch { }

      try {
        const cached = localStorage.getItem("somaug_user_session");
        if (cached) {
          const u = JSON.parse(cached);
          if (u.id) setSelectedStudentId(u.id);
          if (u.fullName) setStudentName(u.fullName);
        }
      } catch { }
    }
    initUser();
  }, []);

  // 2. Detect provider from Ugandan mobile prefixes
  useEffect(() => {
    const clean = depositPhone.replace(/\s+/g, "");
    if (
      clean.startsWith("077") ||
      clean.startsWith("078") ||
      clean.startsWith("076") ||
      clean.startsWith("+25677") ||
      clean.startsWith("+25678")
    ) {
      setDetectedProvider("MTN");
    } else if (
      clean.startsWith("070") ||
      clean.startsWith("075") ||
      clean.startsWith("074") ||
      clean.startsWith("+25670") ||
      clean.startsWith("+25675")
    ) {
      setDetectedProvider("AIRTEL");
    }
  }, [depositPhone]);

  // 3. Load wallet data
  const loadWalletData = useCallback(async () => {
    if (!selectedStudentId) return;
    setLoading(true);
    try {
      const res = await resilientFetch(
        `/api/wallet?userId=${encodeURIComponent(selectedStudentId)}&targetUserId=${encodeURIComponent(selectedStudentId)}&walletType=student`,
        { cache: "no-store", timeoutMs: 10000, retries: 1 }
      );
      if (res.ok) {
        const data = await res.json();
        setSpendableBalance(data.wallet?.spendableBalanceUGX ?? 0);
        setDeposits(data.deposits || []);
        setOrders(data.orders || []);
        setBalanceUnavailable(false);
      } else {
        setBalanceUnavailable(true);
      }
    } catch (err) {
      console.error("Failed to load wallet data:", err);
      setBalanceUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [selectedStudentId]);

  useEffect(() => {
    loadWalletData();
  }, [loadWalletData]);

  // Deposit handler
  const handleInitiateDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depositing) return;
    setDepositError(null);
    setDepositMessage(null);
    setDepositing(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deposit_initiate",
          studentId: selectedStudentId,
          phoneNumber: depositPhone,
          amountUGX: Number(depositAmount),
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await res.json();
      if (!res.ok || !data.success) {
        setDepositError(data.error || "Failed to initiate deposit.");
        return;
      }

      setActiveUssdPrompt({
        reference: data.deposit.reference,
        phoneNumber: depositPhone,
        provider: data.deposit.provider,
        amountUGX: Number(depositAmount),
      });

      setDepositMessage(
        data.instructions ||
        `A ${data.deposit.provider} Mobile Money prompt has been sent to ${depositPhone}. Approve it on your phone.`
      );
      await loadWalletData();
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        setDepositError("Request timed out due to slow network. Check your transaction history before retrying.");
      } else {
        setDepositError("Network error. Please try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      setDepositing(false);
    }
  };

  const handleCheckDepositStatus = useCallback(async (isAutoPoll = false) => {
    if (!activeUssdPrompt) return;
    if (!isAutoPoll) setUssdProcessing(true);

    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deposit_check_status",
          reference: activeUssdPrompt.reference,
          studentId: selectedStudentId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (data.status === "completed") {
        setDepositMessage(`${formatUGX(activeUssdPrompt.amountUGX)} added to your wallet!`);
        setActiveUssdPrompt(null);
        await loadWalletData();
      } else if (data.status === "failed") {
        setDepositError(data.error || "Mobile Money prompt was declined or cancelled.");
        setActiveUssdPrompt(null);
        await loadWalletData();
      } else if (!isAutoPoll) {
        setDepositMessage(
          `Still waiting for approval on ${activeUssdPrompt.phoneNumber}. Please enter your Mobile Money PIN on your phone.`
        );
      }
    } catch {
      if (!isAutoPoll) setDepositError("Network error checking payment status.");
    } finally {
      if (!isAutoPoll) setUssdProcessing(false);
    }
  }, [activeUssdPrompt, loadWalletData, selectedStudentId]);

  useEffect(() => {
    if (!activeUssdPrompt) return;
    const interval = setInterval(() => {
      handleCheckDepositStatus(true);
    }, 3500);
    return () => clearInterval(interval);
  }, [activeUssdPrompt, handleCheckDepositStatus]);

  // Withdraw handler
  const handleStudentWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    setWithdrawMessage(null);
    setWithdrawing(true);

    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "student_withdraw",
          studentId: selectedStudentId,
          destinationPhone: withdrawPhone,
          amountUGX: Number(withdrawAmount),
          pin: withdrawPin,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setWithdrawError(data.error || "Withdrawal failed.");
        return;
      }

      setWithdrawMessage(`${formatUGX(withdrawAmount)} withdrawn successfully.`);
      await loadWalletData();
    } catch {
      setWithdrawError("Network error during withdrawal.");
    } finally {
      setWithdrawing(false);
    }
  };

  // Merge and sort transactions
  const unifiedTransactions = useMemo<UnifiedTransaction[]>(() => {
    const list: UnifiedTransaction[] = [];

    deposits.forEach((d) => {
      list.push({
        id: `dep-${d.id}`,
        type: "deposit",
        reference: d.reference,
        description: `${d.provider} Mobile Money Top Up`,
        amountUGX: d.amountUGX,
        status: d.status,
        provider: d.provider,
        createdAt: d.createdAt,
      });
    });

    orders.forEach((o) => {
      list.push({
        id: `ord-${o.id}`,
        type: "purchase",
        reference: o.orderNumber,
        description: "Course Notes Purchase",
        amountUGX: o.grossAmountUGX,
        status: o.status,
        createdAt: o.createdAt,
      });
    });

    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [deposits, orders]);

  const filteredTransactions = useMemo(() => {
    return unifiedTransactions.filter((tx) => {
      if (historyFilter === "deposit") return tx.type === "deposit";
      if (historyFilter === "purchase") return tx.type === "purchase";
      return true;
    });
  }, [unifiedTransactions, historyFilter]);

  // Wallet account number formatted cleanly
  const walletAccountNumber = useMemo(
    () => formatWalletAccountNumber(selectedStudentId),
    [selectedStudentId]
  );

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl space-y-6">
      {/* 1. Header: "Your Balance" & Big Number (Matching Reference) */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <h2 className="text-sm sm:text-base font-semibold text-slate-500 dark:text-slate-400">
            Your Balance
          </h2>
          <div className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight flex items-baseline gap-2">
            <span>
              {spendableBalance === null
                ? balanceUnavailable
                  ? "Balance unavailable"
                  : "Loading..."
                : formatUGX(spendableBalance)}
            </span>
          </div>
          {balanceUnavailable && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
              Could not refresh live balance. Connect to the internet to check your wallet or transact.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={loadWalletData}
          disabled={loading}
          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition shadow-2xs"
          title="Refresh Balance"
          aria-label="Refresh Balance"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-sky-600" : ""}`} />
        </button>
      </div>

      {/* 2. Sleek Digital Card (Pixel-Matched to Reference Image in App Colours) */}
      <div className="relative rounded-3xl bg-sky-600 dark:bg-sky-700 text-white p-6 sm:p-7 shadow-lg overflow-hidden border border-sky-500/40">
        {/* Subtle Decorative Arc Overlay in bottom right corner (like in reference image) */}
        <div className="absolute -bottom-14 -right-14 w-52 h-52 rounded-full bg-sky-500/35 dark:bg-sky-400/20 pointer-events-none" />

        <div className="relative z-10 flex flex-col justify-between h-44 sm:h-48">
          {/* Top Row: Card Balance & Brand Logo */}
          <div className="flex items-start justify-between">
            <div>
              <span className="block text-xs font-medium text-sky-100/90 tracking-wide">
                Card Balance
              </span>
              <span className="block text-xl sm:text-2xl font-black text-white mt-0.5 tracking-tight">
                {spendableBalance === null
                  ? balanceUnavailable
                    ? "Unavailable"
                    : "—"
                  : `${spendableBalance.toLocaleString()} UGX`}
              </span>
            </div>

            {/* Brand Logo styled cleanly like m°netta */}
            <div className="flex items-center gap-1">
              <span className="text-lg sm:text-xl font-black tracking-tight text-white">
                Soma<span className="text-orange-400">UG</span>
              </span>
            </div>
          </div>

          {/* Middle Row: Wallet Account Number */}
          <div>
            <span className="block text-[10px] font-medium text-sky-200 uppercase tracking-wider">
              Wallet Account Number
            </span>
            <span className="text-sm sm:text-base font-mono tracking-widest text-white font-bold">
              {walletAccountNumber}
            </span>
          </div>

          {/* Bottom Row: Account Holder & Active Status */}
          <div className="flex items-end justify-between">
            <div>
              <span className="block text-[10px] sm:text-[11px] font-medium text-sky-200 uppercase tracking-wider">
                Account Holder
              </span>
              <span className="block text-xs sm:text-sm font-bold text-white mt-0.5 truncate max-w-[180px]">
                {studentName}
              </span>
            </div>

            {/* Active Status Badge */}
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sm font-bold text-white tracking-wide">Active</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Action Switcher (Top Up vs Withdraw) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveAction("deposit")}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-bold transition shadow-xs ${activeAction === "deposit"
            ? "bg-orange-500 text-white"
            : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
            }`}
        >
          <ArrowDownLeft className="h-4 w-4" />
          <span>Top Up (MTN / Airtel)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveAction("withdraw")}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-bold transition shadow-xs ${activeAction === "withdraw"
            ? "bg-sky-600 text-white"
            : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
            }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>Withdraw</span>
        </button>
      </div>

      {/* 4. Concise Operation Form (Limited Words, iPhone Glassmorphism) */}
      <div className="rounded-2xl glass-card p-5 space-y-4">
        {activeAction === "deposit" ? (
          <form onSubmit={handleInitiateDeposit} className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Mobile Money Top Up
              </span>
              <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 px-2 py-0.5 rounded-full border border-orange-200 dark:border-orange-800">
                {detectedProvider} Prompt
              </span>
            </div>

            {depositMessage && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5">
                <SuccessRingCheck size="sm" />
                <span>{depositMessage}</span>
              </div>
            )}

            {depositError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{depositError}</span>
              </div>
            )}

            {/* Quick Amount Chips */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Select Amount (UGX)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[2000, 5000, 10000, 20000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepositAmount(amt)}
                    className={`py-2 rounded-xl text-xs font-bold transition border ${depositAmount === amt
                      ? "bg-sky-50 dark:bg-sky-950 border-sky-500 text-sky-700 dark:text-sky-300"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                      }`}
                  >
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  name="depositPhone"
                  autoComplete="tel"
                  required
                  value={depositPhone}
                  onChange={(e) => setDepositPhone(e.target.value)}
                  placeholder="077XXXXXXX or 070XXXXXXX"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Amount (UGX)
                </label>
                <input
                  type="number"
                  required
                  min={500}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500 font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={depositing}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-bold transition shadow-xs"
            >
              <Smartphone className="h-4 w-4" />
              <span>{depositing ? "Sending Prompt..." : "Send Mobile Money Prompt"}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleStudentWithdraw} className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Withdraw to Mobile Money
              </span>
              <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                Available: {spendableBalance === null ? "Unavailable" : formatUGX(spendableBalance)}
              </span>
            </div>

            {withdrawMessage && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5">
                <SuccessRingCheck size="sm" />
                <span>{withdrawMessage}</span>
              </div>
            )}

            {withdrawError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{withdrawError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Destination Phone
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  name="withdrawPhone"
                  autoComplete="tel"
                  required
                  value={withdrawPhone}
                  onChange={(e) => setWithdrawPhone(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Amount (UGX)
                </label>
                <input
                  type="number"
                  required
                  min={1000}
                  max={spendableBalance ?? 0}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Wallet PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  name="walletPin"
                  autoComplete="one-time-code"
                  required
                  maxLength={4}
                  value={withdrawPin}
                  onChange={(e) => setWithdrawPin(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500 font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={withdrawing || spendableBalance === null || spendableBalance <= 0}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-xs"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>{withdrawing ? "Processing..." : "Withdraw Funds"}</span>
            </button>
          </form>
        )}
      </div>

      {/* 5. Concise Transaction History */}
      <div className="rounded-2xl glass-card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Recent Transactions
          </h3>

          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "deposit", label: "Top Ups" },
                { id: "purchase", label: "Purchases" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${historyFilter === tab.id
                  ? "bg-sky-500 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No transactions found yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTransactions.slice(0, 8).map((tx) => {
              const isDeposit = tx.type === "deposit";

              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${isDeposit
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600"
                        : "bg-sky-50 dark:bg-sky-950/60 text-sky-600"
                        }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <BookOpen className="h-4 w-4" />
                      )}
                    </div>

                    <div>
                      <span className="block font-bold text-slate-900 dark:text-white">
                        {tx.description}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {new Date(tx.createdAt).toLocaleDateString()} • Ref: {tx.reference}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`block font-bold font-mono ${isDeposit
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-900 dark:text-white"
                        }`}
                    >
                      {isDeposit ? `+${formatUGX(tx.amountUGX)}` : `-${formatUGX(tx.amountUGX)}`}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                      Completed
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Handset Prompt Modal */}
      {activeUssdPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ussd-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl liquid-glass-modal animate-liquid-enter p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-orange-500" aria-hidden="true" />
                <h2 id="ussd-modal-title" className="text-xs font-bold text-slate-900 dark:text-white">
                  {activeUssdPrompt.provider} Mobile Money
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveUssdPrompt(null)}
                aria-label="Close mobile money prompt"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-slate-100 rounded-xl"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5 text-center py-2">
              <span className="text-xs text-slate-500">Approve on your phone:</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatUGX(activeUssdPrompt.amountUGX)}
              </div>
              <span className="inline-block text-xs text-slate-700 dark:text-slate-200 font-mono font-bold bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                {activeUssdPrompt.phoneNumber}
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pt-2">
                Check your phone (<strong className="font-mono">{activeUssdPrompt.phoneNumber}</strong>) for the{" "}
                <strong>{activeUssdPrompt.provider}</strong> USSD push prompt and enter your PIN on your handset to complete the deposit.
              </p>
              <p className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                Checking payment status automatically...
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveUssdPrompt(null)}
                className="py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleCheckDepositStatus(false)}
                disabled={ussdProcessing}
                className="py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-bold transition shadow-xs"
              >
                {ussdProcessing ? "Checking..." : "Check Status"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
