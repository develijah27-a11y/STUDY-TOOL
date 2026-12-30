"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  UploadCloud,
  PlusCircle,
  Layers,
  Tag,
  BarChart3,
  Wallet,
  Receipt,
  ArrowDownToLine,
  ShieldCheck,
  Lock,
  LogOut,
  Menu,
  X,
  User,
  LifeBuoy,
  Bell,
} from "lucide-react";
import { formatUGX } from "@/lib/utils";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { DailyVerificationReminder } from "@/components/verification/DailyVerificationReminder";
import { NotificationBell } from "@/components/notifications/NotificationBell";

function LecturerLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentTab = searchParams?.get("tab") || "overview";

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [lecturer, setLecturer] = useState<{
    id: string;
    fullName: string;
    email: string;
    institutionName?: string;
    department?: string;
    avatarUrl?: string;
    verificationStatus?: string;
  }>({
    id: "lecturer",
    fullName: "Lecturer",
    email: "lecturer@somaug.ac.ug",
    institutionName: "Makerere University",
    department: "Academic Faculty",
  });
  const [earningsBalance, setEarningsBalance] = useState<number>(0);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname, currentTab]);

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

  // Load active lecturer session & fast balance
  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        setLecturer({
          id: u.id || "lecturer",
          fullName: u.fullName || "Lecturer",
          email: u.email || "",
          institutionName: u.institutionName || "Makerere University",
          department: u.department || "Academic Faculty",
          avatarUrl: u.avatarUrl,
          verificationStatus: u.verificationStatus,
        });
      }
    } catch { }

    async function fetchLecturerData() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            if (data.user.role === "admin" || data.user.role === "co_admin") {
              window.location.replace("/admin/dashboard");
              return;
            }
            if (data.user.role !== "lecturer") {
              window.location.replace("/student/dashboard");
              return;
            }
            setLecturer((prev) => ({
              id: data.user.id,
              fullName: data.user.fullName || "Lecturer",
              email: data.user.email || "",
              institutionName: data.user.institutionName || "Makerere University",
              department: data.user.department || "Academic Faculty",
              avatarUrl: data.user.avatarUrl || prev.avatarUrl,
              verificationStatus: data.user.verificationStatus,
            }));
            localStorage.setItem("somaug_user_session", JSON.stringify(data.user));

            // Fast Balance-Only fetch
            const walRes = await fetch(
              `/api/wallet?userId=${data.user.id}&targetUserId=${data.user.id}&walletType=lecturer&type=balance`
            );
            if (walRes.ok) {
              const walData = await walRes.json();
              if (walData.wallet) {
                setEarningsBalance(walData.wallet.spendableBalanceUGX ?? 0);
              }
            }
          } else {
            localStorage.removeItem("somaug_user_session");
            window.location.replace(`/sign-in?redirect=${encodeURIComponent(pathname)}`);
            return;
          }
        } else {
          localStorage.removeItem("somaug_user_session");
          window.location.replace(`/sign-in?redirect=${encodeURIComponent(pathname)}`);
          return;
        }
      } catch { }
    }
    fetchLecturerData();
  }, []);

  const handleSignOut = async () => {
    localStorage.removeItem("somaug_user_session");
    setIsMobileMenuOpen(false);
    try {
      await fetch("/api/auth/sign-out", { method: "POST" });
    } catch { }
    window.location.replace("/sign-in");
  };

  const navGroups = [
    {
      heading: "WORKSPACE",
      items: [
        {
          href: "/lecturer/dashboard?tab=overview",
          label: "Overview",
          icon: LayoutDashboard,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "overview",
        },
        {
          href: "/lecturer/dashboard?tab=publications",
          label: "My Materials",
          icon: UploadCloud,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "publications",
        },
        {
          href: "/lecturer/dashboard?tab=publish",
          label: "Publish Material",
          icon: PlusCircle,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "publish",
        },
        {
          href: "/lecturer/dashboard?tab=bundles",
          label: "Collections & Bundles",
          icon: Layers,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "bundles",
        },
        {
          href: "/lecturer/dashboard?tab=promotions",
          label: "Promotions & Discounts",
          icon: Tag,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "promotions",
        },
        {
          href: "/lecturer/dashboard?tab=analytics",
          label: "Analytics & Reports",
          icon: BarChart3,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "analytics",
        },
      ],
    },
    {
      heading: "FINANCES",
      items: [
        {
          href: "/lecturer/dashboard?tab=earnings",
          label: "Wallet & Earnings",
          icon: Wallet,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "earnings",
        },
        {
          href: "/lecturer/dashboard?tab=transactions",
          label: "Transactions",
          icon: Receipt,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "transactions",
        },
        {
          href: "/lecturer/dashboard?tab=withdrawals",
          label: "Withdrawals",
          icon: ArrowDownToLine,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "withdrawals",
        },
      ],
    },
    {
      heading: "ACCOUNT",
      items: [
        {
          href: "/lecturer/dashboard?tab=profile",
          label: "My Profile",
          icon: User,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "profile",
        },
        {
          href: "/lecturer/verify",
          label: "Verification",
          icon: ShieldCheck,
          isActive: pathname === "/lecturer/verify",
        },
        {
          href: "/lecturer/dashboard?tab=settings",
          label: "Settings & Security",
          icon: Lock,
          isActive: pathname === "/lecturer/dashboard" && currentTab === "settings",
        },
      ],
    },
    {
      heading: "SUPPORT",
      items: [
        {
          href: "/lecturer/notifications",
          label: "Notifications",
          icon: Bell,
          isActive: pathname === "/lecturer/notifications",
        },
        {
          href: "/lecturer/support",
          label: "Support Tickets",
          icon: LifeBuoy,
          isActive: pathname === "/lecturer/support",
        },
      ],
    },
  ];

  return (
    <div className="h-[100dvh] max-h-[100dvh] bg-transparent flex flex-col md:flex-row overflow-hidden">
      {/* Desktop Sidebar (Matches App Sky Blue & Radiant Orange Palette with Liquid Glass) */}
      <aside className="hidden md:flex flex-col w-64 liquid-glass-nav text-slate-900 dark:text-slate-100 border-r border-slate-200/70 dark:border-white/[0.08] shrink-0 h-full max-h-full overflow-hidden">
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between gap-2">
          <Link href="/lecturer/dashboard" className="flex items-center gap-3 min-w-0">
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
                Lecturer Workspace
              </span>
            </div>
          </Link>
          <ThemeToggle className="h-8 w-8 shrink-0" />
        </div>

        {/* Navigation Items (Independent Scrolling) */}
        <nav className="flex-1 min-h-0 px-3 py-2 space-y-4 dashboard-sidebar-scroll overscroll-contain">
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <div className="px-3 text-[10px] font-extrabold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                {group.heading}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition ${item.isActive
                      ? "bg-[#0B192C] dark:bg-sky-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-700 dark:hover:text-sky-300"
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${item.isActive ? "text-orange-400 dark:text-white" : "text-slate-400 dark:text-slate-500"}`} />
                      <span>{item.label}</span>
                    </div>
                  </Link>
                );
              })}
              {group.heading === "SUPPORT" && (
                <a
                  href="https://chat.whatsapp.com/COl0seb1LtPFnkDlmPZMX0?s=cl&p=a&iam=2"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                >
                  <span className="h-4 w-4 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center text-[10px] font-black shrink-0">
                    W
                  </span>
                  <span className="truncate">Join SomaUG Community</span>
                </a>
              )}
            </div>
          ))}
        </nav>

        {/* Bottom User Card & Sign Out */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <Link href="/lecturer/dashboard?tab=profile" className="flex items-center gap-2.5 min-w-0 flex-1 group">
              <div className="h-8 w-8 rounded-full bg-sky-100 dark:bg-sky-900 border border-sky-300 dark:border-sky-700 flex items-center justify-center overflow-hidden shrink-0">
                {lecturer.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={lecturer.avatarUrl} alt={lecturer.fullName} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                )}
              </div>
              <div className="truncate">
                <span className="block text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-sky-600">
                  {lecturer.fullName}
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {lecturer.department || lecturer.institutionName}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0 shadow-xs"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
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
          <Link href="/lecturer/dashboard" className="flex items-center gap-2">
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
          <NotificationBell userId={lecturer.id} />
          <Link
            href="/lecturer/support"
            aria-label="Help & Support"
            className="p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Mobile Slide-out Drawer */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-white dark:bg-slate-900 text-slate-900 dark:text-white h-full flex flex-col p-5 space-y-4 border-r border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <img
                  src="/images/somaug-logo.png"
                  alt="SomaUG Academic"
                  className="h-8 w-8 rounded-lg object-cover shrink-0"
                />
                <span className="font-black text-sm text-slate-900 dark:text-white">
                  Soma<span className="text-orange-500">UG</span> Lecturer
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeToggle className="h-8 w-8" />
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-800/60 space-y-1">
              <span className="text-[10px] uppercase font-bold text-sky-800 dark:text-sky-300 tracking-wider">
                Available Earnings
              </span>
              <div className="text-lg font-black text-orange-600 dark:text-orange-400 font-mono">
                {formatUGX(earningsBalance)}
              </div>
            </div>

            <nav className="flex-1 space-y-3 dashboard-sidebar-scroll overscroll-contain min-h-0">
              {navGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <div className="px-3 text-[10px] font-extrabold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                    {group.heading}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold transition ${item.isActive
                          ? "bg-[#0B192C] dark:bg-sky-600 text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-700"
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className={`h-4 w-4 ${item.isActive ? "text-orange-400 dark:text-white" : "text-slate-400"}`} />
                          <span>{item.label}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ))}
              <a
                href="https://chat.whatsapp.com/COl0seb1LtPFnkDlmPZMX0?s=cl&p=a&iam=2"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
              >
                <span className="h-4 w-4 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center text-[10px] font-black shrink-0">
                  W
                </span>
                <span>Join SomaUG Community</span>
              </a>
            </nav>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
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

      {/* Main Content Pane (Independent Scrolling) */}
      <main className="dashboard-main-scroll overscroll-contain overflow-x-hidden pb-16 md:pb-8">
        {children}
      </main>

      <DailyVerificationReminder
        workspace="lecturer"
        userId={lecturer.id}
        verificationStatus={lecturer.verificationStatus}
      />
    </div>
  );
}

export default function LecturerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <LecturerLayoutContent>{children}</LecturerLayoutContent>
    </Suspense>
  );
}
