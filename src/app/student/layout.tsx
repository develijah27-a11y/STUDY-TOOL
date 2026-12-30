"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Compass,
  BookOpen,
  Wallet,
  User,
  LogOut,
  GraduationCap,
  Menu,
  X,
  QrCode,
  ShieldCheck,
  Camera,
  ArrowRight,
  HardDrive,
  Highlighter,
  LifeBuoy,
  Bell,
  BarChart3,
  Timer,
  Layers,
  WifiOff,
} from "lucide-react";
import { formatUGX } from "@/lib/utils";
import { offlineStorage } from "@/lib/offline/offline-storage";
import { getInstitutionName, getProgrammeName } from "@/lib/constants/academic";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { DailyVerificationReminder } from "@/components/verification/DailyVerificationReminder";
import { NotificationBell } from "@/components/notifications/NotificationBell";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [student, setStudent] = useState<{
    id: string;
    fullName: string;
    email: string;
    institutionName?: string;
    avatarUrl?: string;
    verificationStatus?: string;
  }>({
    id: "student",
    fullName: "Student",
    email: "student@somaug.ac.ug",
    institutionName: "Makerere University",
  });
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [offlineCount, setOfflineCount] = useState<number>(0);
  const [notesCount, setNotesCount] = useState<number>(0);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [offlineSessionOnly, setOfflineSessionOnly] = useState<boolean>(false);

  // Close mobile drawer on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  // Load student session, wallet, offline materials & revision notes count
  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine);
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    let cachedStudentId = "";
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.id) cachedStudentId = u.id;
        const resolvedInst = getInstitutionName(u.institutionName || u.institutionId);
        setStudent({
          id: u.id || "student",
          fullName: u.fullName || "Student",
          email: u.email || "",
          institutionName: resolvedInst,
          avatarUrl: u.avatarUrl,
          verificationStatus: u.verificationStatus,
        });
      }
    } catch { }

    const isOfflineCapableRoute =
      pathname === "/student/offline" ||
      pathname.startsWith("/student/read/") ||
      pathname === "/student/revision" ||
      pathname === "/student/progress";

    async function fetchSessionData() {
      let activeStudentId = cachedStudentId;
      const browserOnline = typeof navigator === "undefined" ? true : navigator.onLine;

      if (!browserOnline) {
        setOfflineSessionOnly(true);
      } else {
        try {
          const res = await fetch("/api/auth/session", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data?.user) {
              setOfflineSessionOnly(false);
              if (data.user.role === "lecturer") {
                window.location.replace("/lecturer/dashboard");
                return;
              }
              if (data.user.role === "admin" || data.user.role === "co_admin") {
                window.location.replace("/admin/dashboard");
                return;
              }
              activeStudentId = data.user.id;
              const resolvedInst = getInstitutionName(data.user.institutionName || data.user.institutionId);
              setStudent((prev) => ({
                id: data.user.id,
                fullName: data.user.fullName || "Student",
                email: data.user.email || "",
                institutionName: resolvedInst,
                avatarUrl: data.user.avatarUrl || prev.avatarUrl,
                verificationStatus: data.user.verificationStatus,
              }));

              // Merge with existing localStorage without overwriting student details
              try {
                const existingStr = localStorage.getItem("somaug_user_session");
                const existing = existingStr ? JSON.parse(existingStr) : {};
                const merged = {
                  ...existing,
                  ...data.user,
                  institutionName: resolvedInst,
                  programme: getProgrammeName(data.user.programme || data.user.programmeId || existing.programme || existing.programmeId),
                };
                localStorage.setItem("somaug_user_session", JSON.stringify(merged));
              } catch { }

              const walRes = await fetch(
                `/api/wallet?userId=${data.user.id}&targetUserId=${data.user.id}&walletType=student`
              );
              if (walRes.ok) {
                const walData = await walRes.json();
                if (walData.wallet) {
                  setWalletBalance(walData.wallet.spendableBalanceUGX ?? 0);
                }
              }
            } else {
              // Server session expired or absent
              localStorage.removeItem("somaug_user_session");
              if (isOfflineCapableRoute) {
                setOfflineSessionOnly(true);
              } else {
                window.location.replace(`/sign-in?redirect=${encodeURIComponent(pathname)}`);
                return;
              }
            }
          } else {
            localStorage.removeItem("somaug_user_session");
            if (isOfflineCapableRoute) {
              setOfflineSessionOnly(true);
            } else {
              window.location.replace(`/sign-in?redirect=${encodeURIComponent(pathname)}`);
              return;
            }
          }
        } catch {
          // Network unreachable: preserve local offline access without kicking to /sign-in
          setOfflineSessionOnly(true);
        }
      }

      try {
        const [offlineDocs, annotations] = await Promise.all([
          offlineStorage.getAllOfflineMaterials(activeStudentId || undefined).catch(() => []),
          offlineStorage.getAllAnnotations(activeStudentId || undefined).catch(() => []),
        ]);
        setOfflineCount(offlineDocs.length);
        setNotesCount(annotations.length);
      } catch { }
    }
    fetchSessionData();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [pathname]);

  const handleSignOut = async () => {
    localStorage.removeItem("somaug_user_session");
    setIsMobileMenuOpen(false);
    try {
      await fetch("/api/auth/sign-out", { method: "POST" });
    } catch { }
    window.location.replace("/sign-in");
  };

  const navItems = [
    { href: "/student/dashboard", label: "Dashboard", icon: Home },
    { href: "/student/courses", label: "Course Units", icon: Layers },
    { href: "/catalogue", label: "Explore", icon: Compass },
    { href: "/student/library", label: "My Library", icon: BookOpen },
    {
      href: "/student/revision",
      label: "Personal Revision",
      icon: Highlighter,
      badge: notesCount > 0 ? notesCount : undefined,
    },
    { href: "/student/progress", label: "Revision Progress", icon: BarChart3 },
    { href: "/student/focus", label: "Focus Mode", icon: Timer },
    {
      href: "/student/offline",
      label: "Stored Notes",
      icon: HardDrive,
      badge: offlineCount > 0 ? offlineCount : undefined,
    },
    { href: "/student/wallet", label: "Wallet", icon: Wallet },
    { href: "/student/notifications", label: "Notifications", icon: Bell },
    { href: "/student/profile", label: "Profile", icon: User },
    { href: "/student/support", label: "Support Tickets", icon: LifeBuoy },
  ];

  return (
    <div className="h-[100dvh] max-h-[100dvh] bg-transparent flex flex-col md:flex-row overflow-hidden transition-colors">
      {/* Desktop Sidebar (Left Fixed 64 with Independent Scroll) */}
      <aside className="hidden md:flex flex-col w-64 liquid-glass-nav text-slate-800 dark:text-slate-100 border-r border-slate-200/70 dark:border-white/[0.08] shrink-0 h-full max-h-full overflow-hidden">
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between gap-2">
          <Link href="/student/dashboard" className="flex items-center gap-3 min-w-0">
            <img
              src="/images/somaug-logo.png"
              alt="SomaUG Academic"
              width={36}
              height={36}
              className="h-9 w-9 rounded-xl bg-white p-0.5 border border-slate-200/80 dark:border-slate-700 object-contain shadow-xs shrink-0"
            />
            <div className="truncate">
              <span className="block text-base font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                Soma<span className="text-orange-500">UG</span>
              </span>
              <span className="block text-[11px] font-bold text-sky-600 dark:text-sky-400 truncate">
                Student Workspace
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-1 shrink-0">
            <NotificationBell userId={student.id} />
            <ThemeToggle className="h-8 w-8 shrink-0" />
          </div>
        </div>

        {/* Quick Wallet Glance in Sidebar */}
        <div className="px-3.5 py-2.5 mx-3 my-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-800/60 space-y-1 shrink-0">
          <div className="flex items-center justify-between text-[10px] text-sky-800 dark:text-sky-300 font-bold uppercase tracking-wider">
            <span>Spendable Balance</span>
            <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
          </div>
          <div className="text-lg font-black text-orange-600 dark:text-orange-400 font-mono">
            {formatUGX(walletBalance)}
          </div>
          <Link
            href="/student/wallet"
            className="block text-[10px] text-sky-600 dark:text-sky-400 hover:text-sky-700 font-bold"
          >
            Manage Wallet →
          </Link>
        </div>

        {/* Sidebar Navigation Items */}
        <nav className="flex-1 min-h-0 px-3 py-1 space-y-3 dashboard-sidebar-scroll overscroll-contain">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== "/student/dashboard" && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold liquid-interactive ${isActive
                    ? "bg-sky-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-white/[0.06] hover:text-sky-600 dark:hover:text-sky-300"
                    }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-white" : "text-slate-400 dark:text-slate-500"}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${isActive
                        ? "bg-white/25 text-white"
                        : "bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800"
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
            <a
              href="https://chat.whatsapp.com/COl0seb1LtPFnkDlmPZMX0?s=cl&p=a&iam=2"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
            >
              <span className="h-4 w-4 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center text-[10px] font-black shrink-0">
                W
              </span>
              <span className="truncate">Join SomaUG Community</span>
            </a>
          </div>

          {/* Quick Document Access in Sidebar */}
          <div className="rounded-xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-800/40 p-3 space-y-2">
            <span className="text-[11px] font-bold text-orange-800 dark:text-orange-200 flex items-center gap-1.5">
              <QrCode className="h-3.5 w-3.5 text-orange-500" />
              Quick Document Access
            </span>
            <Link
              href="/d"
              className="flex items-center justify-between rounded-lg bg-sky-500 hover:bg-sky-600 text-white px-2.5 py-1.5 text-[11px] font-bold transition group shadow-xs"
            >
              <span className="flex items-center gap-1.5">
                <Camera className="h-3 w-3 text-white" />
                Scan QR / Enter Code
              </span>
              <ArrowRight className="h-3 w-3 text-white group-hover:translate-x-0.5 transition" />
            </Link>
          </div>
        </nav>

        {/* Bottom User Card & Sign Out */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <Link href="/student/profile" className="flex items-center gap-2.5 min-w-0 flex-1 group">
              <div className="h-8 w-8 rounded-full bg-sky-100 dark:bg-sky-900 border border-sky-300 dark:border-sky-700 flex items-center justify-center overflow-hidden shrink-0">
                {student.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={student.avatarUrl} alt={student.fullName} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                )}
              </div>
              <div className="truncate">
                <span className="block text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-sky-600">
                  {student.fullName}
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {student.institutionName}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition shrink-0 shadow-xs"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header (Single Clean Mobile Navigation) */}
      <div className="md:hidden sticky top-0 z-40 glass-nav text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle Navigation"
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/student/dashboard" className="flex items-center gap-2">
            <img
              src="/images/somaug-logo.png"
              alt="SomaUG Academic"
              className="h-7 w-7 rounded-lg object-cover shrink-0"
            />
            <span className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
              Soma<span className="text-orange-500">UG</span>
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <NotificationBell userId={student.id} />
        </div>
      </div>

      {/* Mobile Slide-out Drawer (The only mobile navigation, no duplicate bottom bar) */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-white dark:bg-slate-950 text-slate-900 dark:text-white h-full flex flex-col p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <img
                  src="/images/somaug-logo.png"
                  alt="SomaUG Academic"
                  className="h-8 w-8 rounded-lg object-cover shrink-0"
                />
                <span className="font-black text-sm">Student Workspace</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeToggle className="h-8 w-8" />
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-800/60 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-sky-800 dark:text-sky-300 tracking-wider">
                Spendable Balance
              </span>
              <div className="text-base font-black text-orange-600 dark:text-orange-400 font-mono">
                {formatUGX(walletBalance)}
              </div>
            </div>

            <nav className="flex-1 space-y-1 dashboard-sidebar-scroll overscroll-contain min-h-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/student/dashboard" && pathname.startsWith(item.href));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${isActive
                      ? "bg-sky-500 text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-600 dark:hover:text-sky-300"
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge !== undefined && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="rounded-xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-800/40 p-2.5 mt-2 space-y-1.5">
                <span className="text-[11px] font-bold text-orange-800 dark:text-orange-200 flex items-center gap-1.5">
                  <QrCode className="h-3.5 w-3.5 text-orange-500" />
                  Quick Document Access
                </span>
                <Link
                  href="/d"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-between rounded-lg bg-sky-500 hover:bg-sky-600 text-white px-2.5 py-1.5 text-[11px] font-bold"
                >
                  <span>Scan QR / Enter Code</span>
                  <ArrowRight className="h-3 w-3 text-white" />
                </Link>
              </div>
            </nav>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white py-2.5 text-xs font-bold transition shadow-xs"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Pane (Independent Scrolling, no bottom nav clutter) */}
      <main className="dashboard-main-scroll overscroll-contain overflow-x-hidden pb-8">
        {offlineSessionOnly && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>
                {!isOnline
                  ? "Offline Mode — Reading downloaded materials & local study notes. Purchases and new downloads require internet."
                  : "Online session expired — You can still read your downloaded materials. Sign in to sync notes or make purchases."}
              </span>
            </div>
            {isOnline && (
              <Link
                href={`/sign-in?redirect=${encodeURIComponent(pathname)}`}
                className="rounded-lg bg-amber-700 hover:bg-amber-800 text-white px-3 py-1 font-bold text-[11px] transition shrink-0"
              >
                Sign In to Reconnect
              </Link>
            )}
          </div>
        )}
        {children}
      </main>

      <DailyVerificationReminder
        workspace="student"
        userId={student.id}
        verificationStatus={student.verificationStatus}
      />
    </div>
  );
}
