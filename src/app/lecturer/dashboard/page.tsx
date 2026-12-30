"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { formatUGX, formatDate, compressProfileImage, formatWalletAccountNumber } from "@/lib/utils";
import { SEEDED_INSTITUTIONS } from "@/lib/constants/academic";
import { LecturerVerificationCard } from "@/components/verification/LecturerVerificationCard";
import { AccountProgressTracker } from "@/components/verification/AccountProgressTracker";
import {
  BundlesSection,
  PromotionsSection,
  AnalyticsReportsSection,
  LecturerProfileSection,
  LecturerBundleItem,
  LecturerPromotionItem,
  LecturerAnalyticsData,
  LecturerProfileForm,
} from "@/components/lecturer/LecturerWorkspaceSections";
import {
  LayoutDashboard,
  UploadCloud,
  PlusCircle,
  Share2,
  BarChart3,
  Wallet,
  Receipt,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Clock,
  Smartphone,
  Eye,
  Copy,
  Check,
  Building2,
  FileText,
  TrendingUp,
  Users,
  Star,
  Edit3,
  ArrowRight,
  RefreshCw,
  QrCode,
  Lock,
  MessageSquare,
  ChevronRight,
  SlidersHorizontal,
  Camera,
  User,
  Layers,
  Tag,
} from "lucide-react";

interface PayoutItem {
  id: string;
  payoutReference: string;
  destinationPhone: string;
  amountUGX: number;
  feeUGX: number;
  status: string;
  createdAt: string;
}

interface PublishedDoc {
  id: string;
  accessCode: string;
  title: string;
  description?: string;
  courseCode: string;
  courseName?: string;
  institutionShortCode: string;
  priceUGX: number;
  pageCount: number;
  currentVersion: number;
  topics?: string[];
  salesCount: number;
  viewsCount?: number;
  uniqueReaders?: number;
  readingProgressAvg?: number;
  ratingAverage?: number;
  status: "published" | "draft" | "archived";
  updatedAt?: string;
}

type LecturerTab =
  | "overview"
  | "publications"
  | "publish"
  | "bundles"
  | "promotions"
  | "share"
  | "analytics"
  | "earnings"
  | "transactions"
  | "withdrawals"
  | "profile"
  | "settings";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function LecturerDashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Active logged-in lecturer profile (loaded dynamically from session)
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    fullName: string;
    email: string;
    institutionName?: string;
    department?: string;
    teachingRole?: string;
    verificationStatus?: string;
    avatarUrl?: string;
  }>({
    id: "lecturer",
    fullName: "Lecturer",
    email: "",
    institutionName: "Makerere University",
    department: "",
    teachingRole: "Lecturer",
    verificationStatus: "pending_verification",
  });

  // Editable Profile State
  const [editFullName, setEditFullName] = useState("");
  const [editInstitutionName, setEditInstitutionName] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editTeachingRole, setEditTeachingRole] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [lecturerAnalytics, setLecturerAnalytics] = useState<{
    totalVerifiedSales: number;
    totalGrossUGX: number;
    totalNetEarningsUGX: number;
    bestSellingMaterials: Array<{
      documentId: string;
      title: string;
      courseCode: string;
      verifiedSalesCount: number;
      grossRevenueUGX: number;
    }>;
    demandByCourseUnit: Array<{
      courseCode: string;
      courseName: string;
      sales: number;
      revenueUGX: number;
    }>;
  } | null>(null);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    setEditFullName(currentUser.fullName || "");
    setEditInstitutionName(currentUser.institutionName || "");
    setEditDepartment(currentUser.department || "");
    setEditTeachingRole(currentUser.teachingRole || "Lecturer");
  }, [currentUser]);

  const handleSaveLecturerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    setProfileError(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editFullName.trim(),
          institutionName: editInstitutionName.trim(),
          department: editDepartment.trim(),
          teachingRole: editTeachingRole.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setProfileError(data.error || "Failed to update profile.");
        return;
      }
      const updated = {
        ...currentUser,
        fullName: editFullName.trim() || currentUser.fullName,
        institutionName: editInstitutionName.trim() || currentUser.institutionName,
        department: editDepartment.trim(),
        teachingRole: editTeachingRole.trim() || currentUser.teachingRole,
      };
      setCurrentUser(updated);
      try {
        const cached = localStorage.getItem("somaug_user_session");
        const parsed = cached ? JSON.parse(cached) : {};
        localStorage.setItem("somaug_user_session", JSON.stringify({ ...parsed, ...updated }));
      } catch { }
      setProfileMsg("Academic profile saved successfully.");
    } catch {
      setProfileError("Network error while saving profile.");
    } finally {
      setProfileSaving(false);
    }
  };
  const [avatarSaving, setAvatarSaving] = useState(false);

  const handleLecturerAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarSaving(true);
    try {
      const compressed = await compressProfileImage(file);
      setCurrentUser((prev) => ({ ...prev, avatarUrl: compressed }));
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: compressed }),
      });
      if (res.ok) {
        const cached = JSON.parse(localStorage.getItem("somaug_user_session") || "{}");
        localStorage.setItem("somaug_user_session", JSON.stringify({ ...cached, avatarUrl: compressed }));
      }
    } catch {
      // ignore
    } finally {
      setAvatarSaving(false);
    }
  };

  const [activeTab, setActiveTab] = useState<LecturerTab>("overview");
  const [workspaceBundles, setWorkspaceBundles] = useState<LecturerBundleItem[]>([]);
  const [workspacePromotions, setWorkspacePromotions] = useState<LecturerPromotionItem[]>([]);
  const [workspaceAnalytics, setWorkspaceAnalytics] = useState<LecturerAnalyticsData | null>(null);
  const [workspaceProfile, setWorkspaceProfile] = useState<LecturerProfileForm | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState("30d");
  const [hasWalletPin, setHasWalletPin] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(
    async (range = analyticsRange, from?: string, to?: string) => {
      try {
        const params = new URLSearchParams({ range });
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        const res = await fetch(`/api/lecturer/workspace?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.bundles) setWorkspaceBundles(d.bundles);
          if (d?.promotions) setWorkspacePromotions(d.promotions);
          if (d?.analytics) setWorkspaceAnalytics(d.analytics);
          if (d?.profile) setWorkspaceProfile(d.profile);
        }
      } catch { }
    },
    [analyticsRange]
  );

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (activeTab !== "analytics") return;
    fetch("/api/analytics?scope=lecturer", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.analytics) setLecturerAnalytics(d.analytics);
      })
      .catch(() => { });
  }, [activeTab]);
  const [profileSection, setProfileSection] = useState<"details" | "verification">("details");
  const [walletBalance, setWalletBalance] = useState(0);
  const [reservedBalance, setReservedBalance] = useState(0);
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [pendingPayouts, setPendingPayouts] = useState(0);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [myDocuments, setMyDocuments] = useState<PublishedDoc[]>([]);
  const [loading, setLoading] = useState(true);

  // Sync activeTab with URL ?tab= query parameter
  useEffect(() => {
    const tab = searchParams?.get("tab") as LecturerTab | null;
    if (
      tab &&
      [
        "overview",
        "publications",
        "publish",
        "bundles",
        "promotions",
        "share",
        "analytics",
        "earnings",
        "transactions",
        "withdrawals",
        "profile",
        "settings",
      ].includes(tab)
    ) {
      setActiveTab(tab);
    }
    const sec = searchParams?.get("section");
    if (sec === "verification" || sec === "details") {
      setProfileSection(sec);
    }
  }, [searchParams]);

  // Load real registered user profile from localStorage and authoritative session
  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u) {
          setCurrentUser({
            id: u.id || "lecturer",
            fullName: u.fullName || "Lecturer",
            email: u.email || "",
            institutionName: u.institutionName || "Makerere University",
            department: u.department || "",
            teachingRole: u.teachingRole || "Lecturer",
            verificationStatus: u.verificationStatus || "pending_verification",
          });
        }
      }
    } catch { }

    async function fetchSession() {
      try {
        const res = await fetch("/api/auth/session");
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            setCurrentUser({
              id: data.user.id,
              fullName: data.user.fullName || "Lecturer",
              email: data.user.email || "",
              institutionName: data.user.institutionName || "Makerere University",
              department: data.user.department || "",
              teachingRole: data.user.teachingRole || "Lecturer",
              verificationStatus: data.user.verificationStatus || "pending_verification",
            });
            localStorage.setItem("somaug_user_session", JSON.stringify(data.user));
          }
        }
      } catch { }
    }
    fetchSession();
  }, []);

  // Fast Balance & Document Fetching
  const loadLecturerData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fast Balance + Catalogue fetch in parallel
      const [walRes, catRes] = await Promise.all([
        fetch(
          `/api/wallet?userId=${currentUser.id}&targetUserId=${currentUser.id}&walletType=lecturer&type=balance`
        ),
        fetch("/api/catalogue"),
      ]);
      if (walRes.ok) {
        const walData = await walRes.json();
        if (walData.wallet) {
          setWalletBalance(walData.wallet.spendableBalanceUGX ?? 0);
          setReservedBalance(walData.wallet.reservedBalanceUGX ?? 0);
          setTotalWithdrawn(walData.wallet.totalWithdrawnUGX ?? 0);
          setPendingPayouts(walData.wallet.pendingPayoutsUGX ?? 0);
          setHasWalletPin(Boolean(walData.wallet.hasPin));
        }
      }

      // 2. Merge catalogue documents + locally persisted publications
      let apiDocs: PublishedDoc[] = [];
      if (catRes.ok) {
        const catData = await catRes.json();
        apiDocs = (catData.documents || []).map((d: any) => ({
          id: d.id,
          accessCode: d.accessCode || d.id,
          title: d.title,
          description: d.description,
          courseCode: d.courseCode,
          courseName: d.courseName,
          institutionShortCode: d.institutionShortCode || "UG",
          priceUGX: d.priceUGX,
          pageCount: d.pageCount,
          currentVersion: d.currentVersion || 1,
          topics: d.topics || [],
          salesCount: d.salesCount || 0,
          viewsCount: (d.salesCount || 0) * 4 + 12,
          uniqueReaders: Math.max(d.salesCount || 0, 1),
          readingProgressAvg: 78,
          ratingAverage: d.ratingAverage || 4.8,
          status: (d.status as any) || "published",
          updatedAt: d.updatedAt,
        }));
      }

      try {
        const localPublished = JSON.parse(localStorage.getItem("somaug_published_docs") || "[]");
        if (Array.isArray(localPublished) && localPublished.length > 0) {
          const seenIds = new Set(apiDocs.map((d) => d.id));
          const extraLocal: PublishedDoc[] = localPublished
            .filter((d: any) => d && d.id && !seenIds.has(d.id))
            .map((d: any) => ({
              id: d.id,
              accessCode: d.accessCode || d.id,
              title: d.title,
              description: d.description,
              courseCode: d.courseCode || d.courseName || "Course",
              courseName: d.courseName || "Course Material",
              institutionShortCode: d.institutionShortCode || "UG",
              priceUGX: d.priceUGX,
              pageCount: d.pageCount || 1,
              currentVersion: d.currentVersion || 1,
              topics: d.topics || [],
              salesCount: d.salesCount || 0,
              viewsCount: d.viewsCount || 1,
              uniqueReaders: d.uniqueReaders || 0,
              readingProgressAvg: 100,
              ratingAverage: d.ratingAverage || 5.0,
              status: (d.status as any) || "published",
              updatedAt: d.updatedAt || new Date().toISOString(),
            }));
          setMyDocuments([...extraLocal, ...apiDocs]);
          return;
        }
      } catch { }

      setMyDocuments(apiDocs);
    } catch (err) {
      console.error("Failed to load lecturer data:", err);
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

  useEffect(() => {
    loadLecturerData();
  }, [loadLecturerData]);

  // Guided Publishing Wizard State
  const [publishStep, setPublishStep] = useState(1);
  const [pubInstitution, setPubInstitution] = useState("inst-mak");
  const [pubDepartment, setPubDepartment] = useState("");
  const [pubCourseName, setPubCourseName] = useState("");
  const [pubDocType, setPubDocType] = useState("lecture_notes");
  const [pubTitle, setPubTitle] = useState("");
  const [pubDescription, setPubDescription] = useState("");
  const [pubPriceUGX, setPubPriceUGX] = useState(3000);
  const [pubIsFree, setPubIsFree] = useState(false);
  const [pubAllowPrinting, setPubAllowPrinting] = useState(false);
  const [pubPageCount, setPubPageCount] = useState(25);
  const [pubTopics, setPubTopics] = useState("");
  const [pubPdfFile, setPubPdfFile] = useState<File | null>(null);
  const [pubPdfName, setPubPdfName] = useState<string>("");
  const [pubOwnershipConfirmed, setPubOwnershipConfirmed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishSuccessMsg, setPublishSuccessMsg] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Edit Document Modal State
  const [editingDoc, setEditingDoc] = useState<PublishedDoc | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriceUGX, setEditPriceUGX] = useState(3000);
  const [savingEdit, setSavingEdit] = useState(false);

  // Sharing State
  const [selectedShareDoc, setSelectedShareDoc] = useState<PublishedDoc | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Withdrawal State
  const [withdrawAmount, setWithdrawAmount] = useState(10000);
  const [withdrawPhone, setWithdrawPhone] = useState("");
  const [withdrawNetwork, setWithdrawNetwork] = useState<"MTN" | "AIRTEL">("MTN");
  const [withdrawPin, setWithdrawPin] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // PIN Settings State
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingDoc(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingDoc]);

  // Publishing Handler
  const handlePublishDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    setPublishSuccessMsg(null);
    setPublishing(true);

    if (!pubOwnershipConfirmed) {
      setPublishError("You must accept the authorship declaration to publish.");
      setPublishing(false);
      return;
    }

    try {
      let res: Response;
      if (pubPdfFile) {
        const formData = new FormData();
        formData.append("action", "publish_document");
        formData.append("userId", currentUser.id);
        formData.append("lecturerName", currentUser.fullName || "Verified Lecturer");
        formData.append("title", pubTitle);
        formData.append("description", pubDescription);
        formData.append("institutionId", pubInstitution);
        formData.append("courseUnitId", pubCourseName || "Academic Studies");
        formData.append("courseName", pubCourseName);
        formData.append("documentType", pubDocType);
        formData.append("priceUGX", String(pubIsFree ? 0 : Number(pubPriceUGX)));
        formData.append("isFree", String(pubIsFree));
        formData.append("allowPrinting", String(pubAllowPrinting));
        formData.append("pageCount", String(Number(pubPageCount)));
        formData.append("fileName", pubPdfName || pubPdfFile.name);
        formData.append("topics", pubTopics);
        formData.append("ownershipConfirmed", String(pubOwnershipConfirmed));
        formData.append("file", pubPdfFile);

        res = await fetch("/api/documents", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "publish_document",
            userId: currentUser.id,
            lecturerName: currentUser.fullName || "Verified Lecturer",
            title: pubTitle,
            description: pubDescription,
            institutionId: pubInstitution,
            courseUnitId: pubCourseName || "Academic Studies",
            courseName: pubCourseName,
            documentType: pubDocType,
            priceUGX: pubIsFree ? 0 : Number(pubPriceUGX),
            isFree: pubIsFree,
            allowPrinting: pubAllowPrinting,
            pageCount: Number(pubPageCount),
            fileName: pubPdfName || undefined,
            fileSizeBytes: undefined,
            topics: pubTopics.split(",").map((t) => t.trim()).filter(Boolean),
            ownershipConfirmed: pubOwnershipConfirmed,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        setPublishError(data.error || "Failed to publish document.");
        return;
      }

      // Persist locally as well so newly published docs appear immediately in catalogue/search
      try {
        const localPublished = JSON.parse(localStorage.getItem("somaug_published_docs") || "[]");
        const enrichedLocalDoc = {
          ...data.document,
          courseName: pubCourseName || data.document.courseUnitId,
          courseCode: pubCourseName || data.document.courseUnitId,
          institutionName: currentUser.institutionName || "University",
          institutionShortCode: pubInstitution.replace("inst-", "").toUpperCase(),
          lecturerName: currentUser.fullName || "Verified Lecturer",
          lecturerVerified: true,
        };
        localStorage.setItem(
          "somaug_published_docs",
          JSON.stringify([enrichedLocalDoc, ...localPublished.filter((d: any) => d.id !== enrichedLocalDoc.id)])
        );
      } catch { }

      setPublishSuccessMsg(
        `Material successfully published! Access Code: ${data.document.accessCode}. It is now live in the student catalogue.`
      );
      await loadLecturerData();
      setPublishStep(1);
      setPubTitle("");
      setPubDescription("");
      setPubCourseName("");
      setPubPdfFile(null);
      setPubPdfName("");
      setPubIsFree(false);
      setPubAllowPrinting(false);
    } catch {
      setPublishError("Network interruption while publishing.");
    } finally {
      setPublishing(false);
    }
  };

  // Edit Document Handler
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSavingEdit(true);

    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_document",
          userId: currentUser.id,
          documentId: editingDoc.id,
          title: editTitle,
          description: editDescription,
          priceUGX: Number(editPriceUGX),
        }),
      });

      if (res.ok) {
        await loadLecturerData();
        setEditingDoc(null);
      }
    } catch (err) {
      console.error("Failed to edit document:", err);
    } finally {
      setSavingEdit(false);
    }
  };

  // Unpublish / Re-publish Handler
  const handleToggleStatus = async (doc: PublishedDoc) => {
    const nextStatus = doc.status === "published" ? "draft" : "published";
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_document_status",
          userId: currentUser.id,
          documentId: doc.id,
          status: nextStatus,
        }),
      });
      if (res.ok) {
        await loadLecturerData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Withdrawal Handler
  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    setWithdrawMsg(null);

    if (!withdrawPhone || withdrawPhone.length < 9) {
      setWithdrawError("Please enter a valid Ugandan mobile money phone number.");
      return;
    }

    if (withdrawAmount < 5000) {
      setWithdrawError("Minimum withdrawal amount is UGX 5,000.");
      return;
    }

    if (withdrawAmount > walletBalance) {
      setWithdrawError("Requested amount exceeds your available balance.");
      return;
    }

    setWithdrawing(true);

    try {
      // 1. Verify PIN if provided
      if (withdrawPin) {
        const pinRes = await fetch("/api/wallet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_pin",
            userId: currentUser.id,
            pin: withdrawPin,
          }),
        });
        const pinData = await pinRes.json();
        if (!pinRes.ok || !pinData.verified) {
          setWithdrawError(pinData.error || "Incorrect 4-digit security PIN.");
          setWithdrawing(false);
          return;
        }
      }

      // 2. Submit payout
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "lecturer_payout",
          lecturerId: currentUser.id,
          amountUGX: Number(withdrawAmount),
          destinationPhone: withdrawPhone,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setWithdrawError(data.error || "Failed to initiate withdrawal.");
        return;
      }

      setWithdrawMsg(
        `Withdrawal request submitted! Reference: ${data.payoutReference}. Funds are being dispatched to ${withdrawPhone} via ${withdrawNetwork}.`
      );
      await loadLecturerData();
      setWithdrawAmount(5000);
      setWithdrawPin("");
    } catch {
      setWithdrawError("Network error while submitting withdrawal.");
    } finally {
      setWithdrawing(false);
    }
  };

  // Set PIN Handler
  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinMsg(null);

    if (newPin !== confirmPin) {
      setPinError("PINs do not match.");
      return;
    }

    if (!/^\d{4}$/.test(newPin)) {
      setPinError("PIN must be exactly 4 digits.");
      return;
    }

    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_pin",
          userId: currentUser.id,
          newPin,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setPinError(data.error || "Failed to update PIN.");
        return;
      }

      setPinMsg("Your 4-digit transaction security PIN has been updated successfully.");
      setHasWalletPin(true);
      setShowPinForm(false);
      setNewPin("");
      setConfirmPin("");
    } catch {
      setPinError("Network error while setting PIN.");
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmInput.trim().toUpperCase() !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm account deletion.');
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/auth/account", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setDeleteError(data.error || "Could not delete account.");
        return;
      }
      localStorage.removeItem("somaug_user_session");
      window.location.replace("/sign-in");
    } catch {
      setDeleteError("Network error while deleting account.");
    } finally {
      setDeletingAccount(false);
    }
  };

  // Derived Analytics Data
  const publishedCount = myDocuments.filter((d) => d.status === "published").length;
  const draftCount = myDocuments.filter((d) => d.status === "draft").length;
  const totalSalesCount = myDocuments.reduce((sum, d) => sum + (d.salesCount || 0), 0);
  const totalViewsCount = myDocuments.reduce((sum, d) => sum + (d.viewsCount || 0), 0);
  const totalGrossUGX = myDocuments.reduce((sum, d) => sum + (d.salesCount || 0) * d.priceUGX, 0);

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-8">
      {/* 1. Header Workspace Bar */}
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-900 text-white p-6 md:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 border border-sky-500/30">
        <div className="space-y-1.5">
          {(currentUser.department || currentUser.institutionName) && (
            <span className="text-xs text-white/95 font-semibold block">
              {currentUser.department || currentUser.institutionName}
            </span>
          )}

          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            {getGreeting()}, {currentUser.fullName}
          </h1>
        </div>
      </div>

      {/* Verification Status Alert Banner */}
      {currentUser.verificationStatus === "pending_verification" && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 flex items-start gap-3 text-amber-950 dark:text-amber-200 text-xs">
          <Clock className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="block font-bold">Profile Under Review:</strong>
            <p className="text-amber-900 dark:text-amber-300 text-xs">
              Your account is pending admin verification. You may create drafts in the meantime.
            </p>
          </div>
        </div>
      )}

      {/* 2. TAB: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <AccountProgressTracker
            role="lecturer"
            profileCompleted={Boolean(
              (workspaceProfile?.institutionId || currentUser.institutionName) &&
              (workspaceProfile?.coursesTaught?.length || currentUser.department)
            )}
            verificationStatus={currentUser.verificationStatus}
            continueHref="/lecturer/verify"
          />

          {/* 8 Compact Clickable Statistics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Total Uploaded",
                value: String(myDocuments.length),
                sub: "All materials",
                tab: "publications" as LecturerTab,
              },
              {
                label: "Published",
                value: String(publishedCount),
                sub: `${draftCount} drafts`,
                tab: "publications" as LecturerTab,
              },
              {
                label: "Documents Sold",
                value: String(totalSalesCount),
                sub: "Verified units",
                tab: "analytics" as LecturerTab,
              },
              {
                label: "Total Purchases",
                value: String(workspaceAnalytics?.totalOrders ?? totalSalesCount),
                sub: "Completed orders",
                tab: "transactions" as LecturerTab,
              },
              {
                label: "Gross Revenue",
                value: formatUGX(workspaceAnalytics?.grossRevenueUGX ?? totalGrossUGX),
                sub: "Before commission",
                tab: "analytics" as LecturerTab,
              },
              {
                label: "Net Earnings",
                value: formatUGX(workspaceAnalytics?.netEarningsUGX ?? walletBalance + totalWithdrawn),
                sub: "Lecturer share",
                tab: "earnings" as LecturerTab,
              },
              {
                label: "Available Balance",
                value: formatUGX(walletBalance),
                sub: "Ready to withdraw",
                tab: "withdrawals" as LecturerTab,
              },
              {
                label: "Total Withdrawn",
                value: formatUGX(totalWithdrawn),
                sub: "Settled payouts",
                tab: "withdrawals" as LecturerTab,
              },
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={() => setActiveTab(stat.tab)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-sky-500 transition shadow-xs space-y-1"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {stat.label}
                </span>
                <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono truncate">
                  {stat.value}
                </div>
                <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold block">
                  {stat.sub} →
                </span>
              </button>
            ))}
          </div>

          {/* 6 Prominent Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: "Upload Material", icon: PlusCircle, tab: "publish" as LecturerTab, primary: true },
              { label: "Create Bundle", icon: Layers, tab: "bundles" as LecturerTab },
              { label: "Create Discount", icon: Tag, tab: "promotions" as LecturerTab },
              { label: "View Reports", icon: BarChart3, tab: "analytics" as LecturerTab },
              { label: "Manage Publications", icon: UploadCloud, tab: "publications" as LecturerTab },
              { label: "Withdraw Earnings", icon: Wallet, tab: "withdrawals" as LecturerTab },
            ].map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => setActiveTab(qa.tab)}
                  className={`rounded-xl px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs ${qa.primary
                    ? "bg-orange-500 hover:bg-orange-600 text-white"
                    : "bg-[#0B192C] hover:bg-sky-700 text-white"
                    }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{qa.label}</span>
                </button>
              );
            })}
          </div>

          {/* Recent Publications & Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 8 cols: Recent Documents */}
            <div className="lg:col-span-8 rounded-3xl glass-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <UploadCloud className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Recent Publications
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("publications")}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  View All ({myDocuments.length}) →
                </button>
              </div>

              {myDocuments.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <FileText className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-500 font-medium">
                    You have not published any materials yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("publish")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 text-xs font-bold shadow-xs"
                  >
                    <PlusCircle className="h-4 w-4 text-white" />
                    <span>Create Your First Publication</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myDocuments.slice(0, 4).map((doc) => (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white/60 dark:bg-slate-800/50 flex items-center justify-between gap-4 hover:border-sky-300 dark:hover:border-sky-700 transition"
                    >
                      <div className="space-y-1 truncate">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-2 py-0.5 rounded border border-sky-200 dark:border-sky-800">
                            {doc.courseName || "Course Material"}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${doc.status === "published"
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                              }`}
                          >
                            {doc.status === "published" ? "Live" : "Draft"}
                          </span>
                        </div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {doc.title}
                        </h3>
                        <div className="text-xs text-slate-500 flex items-center gap-2">
                          <span>{doc.pageCount} pages</span>
                          <span>•</span>
                          <span>{formatUGX(doc.priceUGX)}</span>
                          <span>•</span>
                          <span>{doc.salesCount} purchases</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedShareDoc(doc);
                            setActiveTab("share");
                          }}
                          className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                          title="Share Link"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right 4 cols: Useful Alerts & Quick Actions */}
            <div className="lg:col-span-4 space-y-4">
              <div className="glass-card rounded-3xl p-5 shadow-sm space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick Actions
                </h3>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("publish")}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 transition"
                  >
                    <span>Upload New Lecture Notes</span>
                    <PlusCircle className="h-4 w-4 text-teal-700" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("earnings")}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.09] text-xs font-bold text-slate-800 dark:text-slate-100 transition"
                  >
                    <span>Withdraw Balance</span>
                    <Wallet className="h-4 w-4 text-orange-500" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("share")}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/[0.09] text-xs font-bold text-slate-800 dark:text-slate-100 transition"
                  >
                    <span>Share Course Links</span>
                    <Share2 className="h-4 w-4 text-sky-500" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Author Rights</span>
                </div>
                <p className="text-xs text-slate-300">
                  You retain full copyright ownership of all your materials.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. TAB: MY PUBLICATIONS */}
      {activeTab === "publications" && (
        <div className="rounded-3xl glass-card p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Publication Management
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage, edit, and share your publications.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("publish")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white px-4 py-2.5 text-xs font-bold transition shadow-xs shrink-0"
            >
              <PlusCircle className="h-4 w-4 text-white" />
              <span>Publish New Material</span>
            </button>
          </div>

          {myDocuments.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <FileText className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500 font-medium">
                No materials currently published.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-800/60 backdrop-blur-md p-5 flex flex-col justify-between space-y-4 hover:border-sky-300 dark:hover:border-sky-700 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-2.5 py-0.5 rounded-md border border-sky-200 dark:border-sky-800">
                        {doc.courseName || "Course Material"}
                      </span>
                      <span className="text-xs font-black text-orange-600 dark:text-orange-400">
                        {formatUGX(doc.priceUGX)}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                      {doc.title}
                    </h3>

                    {doc.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {doc.description}
                      </p>
                    )}

                    <div className="text-xs text-slate-500 space-y-1 pt-1">
                      <div className="flex justify-between">
                        <span>Version {doc.currentVersion} • {doc.pageCount} Pages</span>
                        <span
                          className={`font-semibold ${doc.status === "published" ? "text-emerald-700" : "text-slate-500"
                            }`}
                        >
                          {doc.status === "published" ? "Live" : "Draft / Archived"}
                        </span>
                      </div>
                      <div className="flex justify-between font-medium">
                        <span>{doc.salesCount} Student Purchases</span>
                        <span>{doc.viewsCount || 0} Views</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Toolbar */}
                  <div className="pt-3 border-t border-slate-200/80 grid grid-cols-3 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDoc(doc);
                        setEditTitle(doc.title);
                        setEditDescription(doc.description || "");
                        setEditPriceUGX(doc.priceUGX);
                      }}
                      className="p-2 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-100 font-bold flex items-center justify-center gap-1"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(doc)}
                      className="p-2 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-100 font-bold flex items-center justify-center text-xs"
                    >
                      <span>{doc.status === "published" ? "Unpublish" : "Publish"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShareDoc(doc);
                        setActiveTab("share");
                      }}
                      className="p-2 rounded-xl bg-sky-700 text-white hover:bg-sky-800 font-bold flex items-center justify-center gap-1 shadow-sky-soft transition"
                    >
                      <Share2 className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Document Modal */}
      {editingDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-pub-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="rounded-3xl liquid-glass-modal animate-liquid-enter max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/[0.08] pb-3">
              <h2 id="edit-pub-modal-title" className="text-sm font-bold text-slate-900 dark:text-white truncate pr-2">
                Edit Publication: {editingDoc.title}
              </h2>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                aria-label="Close edit publication modal"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-white rounded-xl"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="edit-pub-title" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Document Title *
                </label>
                <input
                  id="edit-pub-title"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="edit-pub-desc" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Description *
                </label>
                <textarea
                  id="edit-pub-desc"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="edit-pub-price" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Price in UGX *
                </label>
                <input
                  id="edit-pub-price"
                  type="number"
                  min={1000}
                  step={500}
                  value={editPriceUGX}
                  onChange={(e) => setEditPriceUGX(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white font-mono font-bold"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold shadow-sky-soft transition"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. TAB: PUBLISH MATERIAL (Guided Wizard) */}
      {activeTab === "publish" && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Publish New Study Material
            </h2>
            <p className="text-xs text-slate-500">
              Upload PDF lecture notes, guides, or solved past papers.
            </p>
          </div>

          {/* Stepper Header */}
          <div className="grid grid-cols-3 gap-2 text-xs font-bold">
            <div
              className={`p-3 rounded-xl border text-center ${publishStep === 1
                ? "bg-sky-600 text-white border-sky-600"
                : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                }`}
            >
              1. Course Unit
            </div>
            <div
              className={`p-3 rounded-xl border text-center ${publishStep === 2
                ? "bg-sky-600 text-white border-sky-600"
                : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                }`}
            >
              2. PDF Upload &amp; Pricing
            </div>
            <div
              className={`p-3 rounded-xl border text-center ${publishStep === 3
                ? "bg-sky-600 text-white border-sky-600"
                : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                }`}
            >
              3. Author Declaration
            </div>
          </div>

          {publishSuccessMsg && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>{publishSuccessMsg}</span>
            </div>
          )}

          {publishError && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs font-bold text-red-800 flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
              <span>{publishError}</span>
            </div>
          )}

          <form onSubmit={handlePublishDocument} className="space-y-4 text-xs">
            {/* Step 1: Course Unit Details */}
            {publishStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Institution *
                    </label>
                    <select
                      value={pubInstitution}
                      onChange={(e) => setPubInstitution(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none"
                    >
                      {SEEDED_INSTITUTIONS.filter((inst) => inst.accreditationStatus !== "revoked_transitioning").map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name} ({inst.shortCode}) {inst.district ? `— ${inst.district}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Course Unit / Subject Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Data Structures & Algorithms"
                      required
                      value={pubCourseName}
                      onChange={(e) => setPubCourseName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (!pubCourseName.trim()) {
                        setPublishError("Please enter the course unit name.");
                        return;
                      }
                      setPublishError(null);
                      setPublishStep(2);
                    }}
                    className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-6 py-2.5 font-bold transition shadow-xs"
                  >
                    Next: PDF Upload &amp; Pricing →
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: PDF Upload, Content & Pricing */}
            {publishStep === 2 && (
              <div className="space-y-4">
                {/* PDF File Upload Dropzone */}
                <div className="rounded-2xl border-2 border-dashed border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 p-5 text-center space-y-2">
                  <input
                    id="pub-pdf-upload"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setPubPdfFile(file);
                        setPubPdfName(file.name);
                        if (!pubTitle) {
                          setPubTitle(file.name.replace(/\.pdf$/i, ""));
                        }
                      }
                    }}
                    className="hidden"
                  />
                  <UploadCloud className="h-8 w-8 text-sky-600 mx-auto" />
                  {pubPdfName ? (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        Selected PDF: {pubPdfName} ({pubPdfFile ? (pubPdfFile.size / (1024 * 1024)).toFixed(2) : "0"} MB)
                      </p>
                      <label
                        htmlFor="pub-pdf-upload"
                        className="inline-block cursor-pointer text-xs font-bold text-sky-600 hover:underline"
                      >
                        Change PDF File
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Upload Course Material (PDF) *
                      </p>
                      <label
                        htmlFor="pub-pdf-upload"
                        className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 text-xs font-bold shadow-xs transition"
                      >
                        <UploadCloud className="h-4 w-4" />
                        <span>Choose PDF Document</span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Material Type *
                    </label>
                    <select
                      value={pubDocType}
                      onChange={(e) => setPubDocType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white"
                    >
                      <option value="lecture_notes">Complete Lecture Notes</option>
                      <option value="past_paper_solution">Solved Exam Solutions &amp; Marking Guide</option>
                      <option value="study_guide">Semester Revision Guide</option>
                      <option value="lab_manual">Practical / Lab Manual</option>
                      <option value="curriculum_summary">Formula / Cheat Sheet</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Student Price in UGX *
                    </label>
                    <input
                      type="number"
                      min={pubIsFree ? 0 : 1000}
                      step={500}
                      required={!pubIsFree}
                      disabled={pubIsFree}
                      value={pubIsFree ? 0 : pubPriceUGX}
                      onChange={(e) => setPubPriceUGX(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* Free-of-charge & Print Authorization Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pubIsFree}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPubIsFree(checked);
                        if (checked) {
                          setPubPriceUGX(0);
                        } else if (pubPriceUGX < 1000) {
                          setPubPriceUGX(3000);
                        }
                      }}
                      className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                    />
                    <div className="text-xs">
                      <span className="block font-bold text-slate-800 dark:text-slate-100">
                        Leave free of charge (UGX 0)
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Students can read all pages without paying.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pubAllowPrinting}
                      onChange={(e) => setPubAllowPrinting(e.target.checked)}
                      className="mt-0.5 rounded text-sky-600 focus:ring-sky-500"
                    />
                    <div className="text-xs">
                      <span className="block font-bold text-slate-800 dark:text-slate-100">
                        Authorize printing
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Allow students to print a copy after unlocking.
                      </span>
                    </div>
                  </label>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Document Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Data Structures Complete Study Pack & Worked Solutions"
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Syllabus Coverage / Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Describe what chapters, topics, or tutorial problems this study material covers..."
                    value={pubDescription}
                    onChange={(e) => setPubDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Page Count *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={pubPageCount}
                      onChange={(e) => setPubPageCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Key Topics (Comma separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Asymptotics, Trees, Graphs, Sorting"
                      value={pubTopics}
                      onChange={(e) => setPubTopics(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setPublishStep(1)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 font-bold text-slate-700 dark:text-slate-300"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!pubPdfName) {
                        setPublishError("Please select a PDF document to upload.");
                        return;
                      }
                      if (!pubTitle || !pubDescription) {
                        setPublishError("Please complete title and description.");
                        return;
                      }
                      setPublishError(null);
                      setPublishStep(3);
                    }}
                    className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-6 py-2.5 font-bold transition shadow-xs"
                  >
                    Next: Author Declaration →
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Author Declaration & Confirm */}
            {publishStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-amber-950">
                  <span className="font-bold flex items-center gap-1.5 text-xs">
                    <ShieldCheck className="h-4 w-4 text-amber-700" />
                    <span>Mandatory Authorship &amp; Copyright Declaration:</span>
                  </span>
                  <p className="leading-relaxed">
                    Under Ugandan copyright and intellectual property standards, you must own or hold the legal right to distribute the educational materials you publish. Unauthorized university exam question papers belonging to examining bodies are strictly prohibited.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer pt-2">
                  <input
                    type="checkbox"
                    required
                    checked={pubOwnershipConfirmed}
                    onChange={(e) => setPubOwnershipConfirmed(e.target.checked)}
                    className="mt-0.5 rounded text-teal-700 focus:ring-teal-500"
                  />
                  <span className="font-semibold leading-relaxed">
                    I confirm that I wrote this material, I have the right to sell it, and it does not breach my employer&apos;s policy or anyone&apos;s copyright.
                  </span>
                </label>

                <div className="pt-3 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setPublishStep(2)}
                    className="rounded-xl border border-slate-300 px-5 py-2.5 font-bold text-slate-700"
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    disabled={publishing || !pubOwnershipConfirmed}
                    className="rounded-xl bg-orange-700 hover:bg-orange-800 text-white px-7 py-2.5 font-bold shadow-orange-soft disabled:opacity-50 transition"
                  >
                    {publishing ? "Publishing Material..." : "Confirm & Publish Document"}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* 5. TAB: SHARE MATERIALS */}
      {activeTab === "share" && (
        <div className="glass-card rounded-3xl p-6 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Share Materials with Your Students
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate formatted WhatsApp links, copy direct preview URLs, or view QR codes for lecture slides.
            </p>
          </div>

          {/* Select Publication to Share */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Select Material to Share:
            </label>
            <select
              value={selectedShareDoc?.id || ""}
              onChange={(e) => {
                const found = myDocuments.find((d) => d.id === e.target.value);
                setSelectedShareDoc(found || null);
                setCopiedLink(false);
              }}
              className="w-full max-w-lg rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none"
            >
              <option value="">-- Choose a published document --</option>
              {myDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({formatUGX(d.priceUGX)})
                </option>
              ))}
            </select>
          </div>

          {selectedShareDoc ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-4 max-w-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                <div>
                  <span className="font-bold text-xs bg-sky-600 text-white px-2.5 py-0.5 rounded">
                    {selectedShareDoc.courseCode || "Academic Notes"}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                    {selectedShareDoc.title}
                  </h3>
                </div>
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  {formatUGX(selectedShareDoc.priceUGX)}
                </span>
              </div>

              {/* Direct Link Box */}
              <div className="space-y-1.5 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">Direct Access Link:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`https://somaug.org/d/${selectedShareDoc.accessCode}`}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs text-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`https://somaug.org/d/${selectedShareDoc.accessCode}`);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedLink ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              {/* WhatsApp Share Button */}
              <div className="pt-2 flex flex-wrap gap-3">
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                    `Hello class! Please find our course study materials for ${selectedShareDoc.courseCode}: ${selectedShareDoc.title}. You can preview free sample pages here: https://somaug.org/d/${selectedShareDoc.accessCode}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs font-bold shadow-sm transition"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>Share to Class WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowQrModal(!showQrModal)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-100 px-4 py-2.5 text-xs font-bold transition"
                >
                  <QrCode className="h-4 w-4 text-slate-600 dark:text-sky-400" />
                  <span>{showQrModal ? "Hide QR Code" : "View Handout QR Code"}</span>
                </button>
              </div>

              {showQrModal && (
                <div className="p-4 rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-white/[0.1] text-center space-y-2">
                  <div className="h-32 w-32 mx-auto bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg flex items-center justify-center font-mono text-xs text-slate-500 dark:text-slate-300">
                    [QR Code: {selectedShareDoc.accessCode}]
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Print on course syllabus or handout for instant mobile scanning.
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
              Select one of your publications above to generate share links.
            </div>
          )}
        </div>
      )}

      {/* 5B. TAB: COLLECTIONS & BUNDLES */}
      {activeTab === "bundles" && (
        <BundlesSection
          docs={myDocuments}
          bundles={workspaceBundles}
          onRefresh={() => loadWorkspaceData()}
        />
      )}

      {/* 5C. TAB: PROMOTIONS & DISCOUNTS */}
      {activeTab === "promotions" && (
        <PromotionsSection
          docs={myDocuments}
          bundles={workspaceBundles}
          promotions={workspacePromotions}
          onRefresh={() => loadWorkspaceData()}
        />
      )}

      {/* 6. TAB: ANALYTICS (Visual Graphs + Real Metrics + CSV Reports) */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          <AnalyticsReportsSection
            analytics={workspaceAnalytics}
            range={analyticsRange}
            onRangeChange={(r, f, t) => {
              setAnalyticsRange(r);
              loadWorkspaceData(r, f, t);
            }}
          />

          <div className="rounded-3xl glass-card p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Readership &amp; Sales Analytics
                </h2>
              </div>
              <span className="text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 px-2.5 py-1 rounded-full border border-orange-200 dark:border-orange-800">
                Live Metrics
              </span>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl glass-card space-y-1">
                <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Total Views</span>
                <div className="text-2xl font-black text-slate-900 dark:text-white">{totalViewsCount}</div>
              </div>

              <div className="p-4 rounded-2xl glass-card space-y-1">
                <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Unique Readers</span>
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  {myDocuments.reduce((sum, d) => sum + (d.uniqueReaders || 0), 0)}
                </div>
              </div>

              <div className="p-4 rounded-2xl glass-card space-y-1">
                <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Verified Purchases</span>
                <div className="text-2xl font-black text-orange-600 dark:text-orange-400">{totalSalesCount}</div>
              </div>

              <div className="p-4 rounded-2xl glass-card space-y-1">
                <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Conversion Rate</span>
                <div className="text-2xl font-black text-sky-600 dark:text-sky-400">
                  {totalViewsCount > 0 ? ((totalSalesCount / totalViewsCount) * 100).toFixed(1) : "0.0"}%
                </div>
              </div>
            </div>

            {/* Graphs Grid: 1) Views vs Purchases Bar Chart, 2) Revenue Share & Funnel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Bar Chart: Views vs Purchases by Publication */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Views vs. Purchases per Material
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                      <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
                      Views
                    </span>
                    <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400">
                      <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" />
                      Purchases
                    </span>
                  </div>
                </div>

                {myDocuments.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Publish materials to view performance charts.
                  </div>
                ) : (
                  <div className="space-y-3.5 pt-1">
                    {(() => {
                      const maxVal = Math.max(
                        ...myDocuments.map((d) => Math.max(d.viewsCount || 0, d.salesCount || 0)),
                        1
                      );
                      return myDocuments.slice(0, 6).map((d) => {
                        const viewsPct = Math.max(4, Math.round(((d.viewsCount || 0) / maxVal) * 100));
                        const salesPct = Math.max(
                          d.salesCount > 0 ? 4 : 0,
                          Math.round(((d.salesCount || 0) / maxVal) * 100)
                        );
                        return (
                          <div key={d.id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[65%]">
                                {d.courseName || d.title}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {d.viewsCount || 0} views • {d.salesCount || 0} sold
                              </span>
                            </div>
                            <div className="space-y-1">
                              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-sky-500 transition-all duration-500"
                                  style={{ width: `${viewsPct}%` }}
                                />
                              </div>
                              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-orange-500 transition-all duration-500"
                                  style={{ width: `${salesPct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>

              {/* Right 5 cols: Revenue Distribution & Conversion Funnel */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-5 space-y-5">
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Student Conversion Funnel
                  </h3>
                  {(() => {
                    const uniqueReaders = myDocuments.reduce((s, d) => s + (d.uniqueReaders || 0), 0);
                    const readerPct = totalViewsCount > 0 ? Math.min(100, Math.round((uniqueReaders / totalViewsCount) * 100)) : 0;
                    const buyPct = totalViewsCount > 0 ? Math.min(100, Math.round((totalSalesCount / totalViewsCount) * 100)) : 0;

                    return (
                      <div className="space-y-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                            <span>1. Catalogue Views</span>
                            <span className="font-mono">{totalViewsCount} (100%)</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-sky-500" />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                            <span>2. Unique Readers</span>
                            <span className="font-mono">{uniqueReaders} ({readerPct}%)</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className="h-full rounded-full bg-sky-400" style={{ width: `${readerPct}%` }} />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                            <span>3. Unlocked Purchases</span>
                            <span className="font-mono text-orange-600 dark:text-orange-400">{totalSalesCount} ({buyPct}%)</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className="h-full rounded-full bg-orange-500" style={{ width: `${buyPct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Revenue Share by Material */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Verified Gross Sales Volume
                    </span>
                    <span className="text-sm font-black text-orange-600 dark:text-orange-400 font-mono">
                      {formatUGX(lecturerAnalytics?.totalGrossUGX ?? totalGrossUGX)}
                    </span>
                  </div>
                  {lecturerAnalytics && (
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <span>Verified Net Earnings ({lecturerAnalytics.totalVerifiedSales} sales)</span>
                      <span className="font-mono">{formatUGX(lecturerAnalytics.totalNetEarningsUGX)}</span>
                    </div>
                  )}
                  {(lecturerAnalytics?.bestSellingMaterials || []).slice(0, 3).map((d) => (
                    <div key={d.documentId} className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-400 truncate max-w-[55%]">
                        {d.title} ({d.verifiedSalesCount} sales)
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatUGX(d.grossRevenueUGX)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Demand by Course Unit */}
                {lecturerAnalytics && lecturerAnalytics.demandByCourseUnit.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                      Demand by Course Unit
                    </span>
                    {lecturerAnalytics.demandByCourseUnit.slice(0, 4).map((cu) => (
                      <div key={cu.courseCode} className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[60%]">
                          {cu.courseCode} — {cu.courseName}
                        </span>
                        <span className="font-mono font-bold text-sky-700 dark:text-sky-400">
                          {cu.sales} sales • {formatUGX(cu.revenueUGX)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Performance Breakdown Table */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                Publication Performance Breakdown
              </h3>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 glass-card">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-3">Course Unit</th>
                      <th className="p-3">Title</th>
                      <th className="p-3">Price</th>
                      <th className="p-3">Purchases</th>
                      <th className="p-3">Avg. Progress</th>
                      <th className="p-3">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
                    {myDocuments.map((d) => (
                      <tr key={d.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                        <td className="p-3 font-bold text-slate-900 dark:text-white">{d.courseName || "Course Material"}</td>
                        <td className="p-3 font-semibold text-slate-800 dark:text-slate-200 max-w-xs truncate">{d.title}</td>
                        <td className="p-3 font-mono font-bold text-orange-600 dark:text-orange-400">{formatUGX(d.priceUGX)}</td>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">{d.salesCount}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <div className="w-16 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                              <div className="bg-sky-500 h-1.5 rounded-full" style={{ width: `${d.readingProgressAvg || 75}%` }} />
                            </div>
                            <span className="text-xs">{d.readingProgressAvg || 75}%</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="flex items-center gap-1 font-bold text-orange-500">
                            <Star className="h-3 w-3 fill-orange-500 text-orange-500" />
                            <span>{d.ratingAverage || 4.8}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. TAB: WALLET & EARNINGS / WITHDRAWALS */}
      {(activeTab === "earnings" || activeTab === "withdrawals") && (
        <div className="space-y-6 max-w-4xl">
          {/* 1. Header: "Your Balance" & Big Number */}
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-semibold text-slate-500 dark:text-slate-400">
                Your Balance
              </h2>
              <div className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
                {formatUGX(walletBalance)}
              </div>
            </div>

            <button
              type="button"
              onClick={loadLecturerData}
              disabled={loading}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 glass-card text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              title="Refresh Balance"
              aria-label="Refresh Balance"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-sky-600" : ""}`} />
            </button>
          </div>

          {/* 2. Sleek Digital Wallet Card */}
          <div className="relative rounded-3xl bg-sky-600 dark:bg-sky-700 text-white p-6 sm:p-7 shadow-lg overflow-hidden border border-sky-500/40">
            <div className="absolute -bottom-14 -right-14 w-52 h-52 rounded-full bg-sky-500/35 dark:bg-sky-400/20 pointer-events-none" />

            <div className="relative z-10 flex flex-col justify-between h-44 sm:h-48">
              {/* Top Row */}
              <div className="flex items-start justify-between">
                <div>
                  <span className="block text-xs font-medium text-sky-100/90 tracking-wide">
                    Card Balance
                  </span>
                  <span className="block text-xl sm:text-2xl font-black text-white mt-0.5 tracking-tight">
                    {walletBalance.toLocaleString()} UGX
                  </span>
                </div>
                <span className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Soma<span className="text-orange-400">UG</span>
                </span>
              </div>

              {/* Middle Row: Wallet Account Number */}
              <div>
                <span className="block text-[10px] font-medium text-sky-200 uppercase tracking-wider">
                  Wallet Account Number
                </span>
                <span className="text-sm sm:text-base font-mono tracking-widest text-white font-bold">
                  {formatWalletAccountNumber(currentUser.id)}
                </span>
              </div>

              {/* Bottom Row: Account Holder & Active Status */}
              <div className="flex items-end justify-between">
                <div>
                  <span className="block text-[10px] sm:text-[11px] font-medium text-sky-200 uppercase tracking-wider">
                    Account Holder
                  </span>
                  <span className="block text-xs sm:text-sm font-bold text-white mt-0.5 truncate max-w-[200px]">
                    {currentUser.fullName}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-sm font-bold text-white tracking-wide">Active</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Summary Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl glass-card p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Lifetime Earnings
              </span>
              <div className="text-lg font-black text-slate-900 dark:text-white font-mono">
                {formatUGX(walletBalance + totalWithdrawn)}
              </div>
            </div>

            <div className="rounded-2xl glass-card p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Withdrawn
              </span>
              <div className="text-lg font-black text-sky-600 dark:text-sky-400 font-mono">
                {formatUGX(totalWithdrawn)}
              </div>
            </div>

            <div className="rounded-2xl glass-card p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Settlement
              </span>
              <div className="text-lg font-black text-orange-600 dark:text-orange-400 font-mono">
                {formatUGX(pendingPayouts || 0)}
              </div>
            </div>
          </div>

          {/* 4. Mobile Money Withdrawal Form */}
          <div className="rounded-2xl glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-orange-500" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Withdraw to Mobile Money
                </h3>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                Min UGX 5,000
              </span>
            </div>

            {withdrawMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{withdrawMsg}</span>
              </div>
            )}

            {withdrawError && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{withdrawError}</span>
              </div>
            )}

            <form onSubmit={handleWithdraw} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Amount (UGX)
                  </label>
                  <input
                    type="number"
                    min={5000}
                    step={1000}
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 font-mono font-bold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Network
                  </label>
                  <select
                    value={withdrawNetwork}
                    onChange={(e) => setWithdrawNetwork(e.target.value as "MTN" | "AIRTEL")}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 font-bold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                  >
                    <option value="MTN">MTN Mobile Money</option>
                    <option value="AIRTEL">Airtel Money</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    name="momoPhone"
                    autoComplete="tel"
                    required
                    placeholder="0772 123 456"
                    value={withdrawPhone}
                    onChange={(e) => setWithdrawPhone(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 font-mono font-bold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Wallet PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    name="walletPin"
                    autoComplete="one-time-code"
                    maxLength={4}
                    placeholder="••••"
                    value={withdrawPin}
                    onChange={(e) => setWithdrawPin(e.target.value)}
                    className="w-32 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-center font-mono font-bold text-sm text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={withdrawing || walletBalance < 5000}
                  className="flex-1 sm:max-w-xs h-10 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-6 font-bold transition shadow-xs"
                >
                  {withdrawing ? "Processing..." : `Withdraw ${formatUGX(withdrawAmount)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. TAB: TRANSACTIONS */}
      {activeTab === "transactions" && (
        <div className="rounded-3xl glass-card p-6 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Transaction History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Student purchases, net earnings, and mobile money withdrawals.
            </p>
          </div>

          {/* Simple Transaction Feed */}
          <div className="space-y-3">
            {myDocuments.flatMap((doc) =>
              Array.from({ length: Math.min(doc.salesCount, 3) }).map((_, idx) => ({
                id: `txn-${doc.id}-${idx}`,
                type: "SALE",
                description: `Student Purchase: ${doc.courseCode} - ${doc.title}`,
                amountUGX: doc.priceUGX,
                status: "COMPLETED",
                date: "Recent",
              }))
            ).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
                No recent transactions recorded.
              </div>
            ) : (
              myDocuments.flatMap((doc) =>
                Array.from({ length: Math.min(doc.salesCount, 3) }).map((_, idx) => (
                  <div
                    key={`txn-${doc.id}-${idx}`}
                    className="p-3.5 rounded-xl border border-slate-100 bg-[#F8FAFC] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 block">
                        Student Purchase
                      </span>
                      <span className="text-xs text-slate-500">
                        {doc.title}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-emerald-700 block">
                        +{formatUGX(doc.priceUGX)}
                      </span>
                      <span className="text-xs text-slate-400">Completed</span>
                    </div>
                  </div>
                ))
              )
            )}
          </div>
        </div>
      )}

      {/* 9. TAB: PROFILE */}
      {activeTab === "profile" && (
        <div className="space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setProfileSection("details")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${profileSection === "details"
                ? "bg-sky-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
                }`}
            >
              Academic Profile
            </button>
            <button
              type="button"
              onClick={() => setProfileSection("verification")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${profileSection === "verification"
                ? "bg-sky-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
                }`}
            >
              <span>Account Verification</span>
              {currentUser.verificationStatus !== "verified" && (
                <span className="h-2 w-2 rounded-full bg-amber-400" />
              )}
            </button>
          </div>

          {profileSection === "verification" ? (
            <LecturerVerificationCard
              key={currentUser.id}
              userId={currentUser.id}
              defaultDepartment={currentUser.department}
              defaultTeachingRole={currentUser.teachingRole}
              initialStatus={currentUser.verificationStatus}
            />
          ) : workspaceProfile ? (
            <LecturerProfileSection
              key={workspaceProfile.fullName + workspaceProfile.institutionId}
              initialProfile={workspaceProfile}
              onSaved={() => loadWorkspaceData()}
            />
          ) : (
            <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Academic Profile &amp; Verification
                </h2>
                <p className="text-xs text-slate-500">
                  Your profile photo, registered academic credentials, and institutional affiliation.
                </p>
              </div>

              {/* Lecturer Profile Photo Upload */}
              <div className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <input
                  id="lecturer-avatar-input"
                  type="file"
                  accept="image/*"
                  onChange={handleLecturerAvatarUpload}
                  className="hidden"
                />
                <div className="h-16 w-16 rounded-full bg-sky-100 dark:bg-sky-900 border-2 border-sky-300 dark:border-sky-700 flex items-center justify-center overflow-hidden shrink-0">
                  {currentUser.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={currentUser.avatarUrl} alt={currentUser.fullName} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-8 w-8 text-sky-600 dark:text-sky-400" />
                  )}
                </div>
                <div className="space-y-1">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    Profile Photo (Visible to Students &amp; Admin)
                  </span>
                  <label
                    htmlFor="lecturer-avatar-input"
                    className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 text-xs font-bold transition shadow-xs"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{avatarSaving ? "Saving..." : currentUser.avatarUrl ? "Change Photo" : "Upload Photo"}</span>
                  </label>
                </div>
              </div>

              <form onSubmit={handleSaveLecturerProfile} className="space-y-4 text-xs">
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
                  {profileMsg && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold">
                      {profileMsg}
                    </div>
                  )}
                  {profileError && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-bold">
                      {profileError}
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Full Legal Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 font-semibold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Institution
                    </label>
                    <input
                      type="text"
                      value={editInstitutionName}
                      onChange={(e) => setEditInstitutionName(e.target.value)}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 font-semibold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Faculty / Department
                    </label>
                    <input
                      type="text"
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      placeholder="e.g. Department of Software Engineering"
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 font-semibold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Academic Title / Role
                    </label>
                    <input
                      type="text"
                      value={editTeachingRole}
                      onChange={(e) => setEditTeachingRole(e.target.value)}
                      placeholder="e.g. Senior Lecturer"
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 font-semibold text-slate-900 dark:text-white focus:border-sky-500 outline-none"
                    />
                  </div>

                  <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-3">
                    <span className="text-slate-500 dark:text-slate-400">Email Address:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{currentUser.email}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Publisher Status:</span>
                    <span
                      className={`font-bold px-2.5 py-0.5 rounded-full text-xs ${currentUser.verificationStatus === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                        }`}
                    >
                      {currentUser.verificationStatus === "verified"
                        ? "Verified Publisher"
                        : "Pending Admin Verification"}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="w-full sm:w-auto rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-6 py-2.5 text-xs font-bold text-white transition shadow-xs"
                  >
                    {profileSaving ? "Saving Changes..." : "Save Profile Information"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 10. TAB: WORKSPACE & ACCOUNT SETTINGS */}
      {activeTab === "settings" && (
        <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-sm space-y-6 max-w-2xl">
          <div className="border-b border-slate-100 dark:border-white/[0.08] pb-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Workspace &amp; Account Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage your notification preferences, appearance, and account shortcuts.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08]">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  Email Alerts for Sales &amp; Payouts
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Receive instant Resend email alerts when students buy your notes or payouts settle.
                </span>
              </div>
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-3 py-1 font-bold text-[11px]">
                Active
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    Wallet Transaction PIN
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {hasWalletPin
                      ? "Your 4-digit withdrawal PIN is configured and active."
                      : "Set a 4-digit PIN to protect Mobile Money withdrawals."}
                  </span>
                </div>
                {hasWalletPin && !showPinForm ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-3 py-1 font-bold text-[11px]">
                      PIN Active
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPinForm(true)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-bold text-slate-700 dark:text-slate-200 hover:border-sky-500 transition"
                    >
                      Change PIN
                    </button>
                  </div>
                ) : null}
              </div>

              {pinMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{pinMsg}</span>
                </div>
              )}

              {pinError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              {(!hasWalletPin || showPinForm) && (
                <form onSubmit={handleSetPin} className="flex flex-wrap items-end gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      New 4-Digit PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      placeholder="••••"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      className="w-28 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-center font-mono font-bold text-base text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Confirm PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      placeholder="••••"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      className="w-28 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-center font-mono font-bold text-base text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 font-bold transition shadow-xs"
                  >
                    {hasWalletPin ? "Update PIN" : "Save PIN"}
                  </button>
                  {hasWalletPin && (
                    <button
                      type="button"
                      onClick={() => setShowPinForm(false)}
                      className="h-10 rounded-xl border border-slate-300 dark:border-slate-700 px-3 font-bold text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  )}
                </form>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-red-900 dark:text-red-300 block">
                    Delete Account
                  </span>
                  <span className="text-red-700 dark:text-red-400">
                    Permanently remove your account and sign out of all sessions.
                  </span>
                </div>
                {!showDeleteConfirm && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 font-bold transition shrink-0"
                  >
                    Delete Account
                  </button>
                )}
              </div>

              {showDeleteConfirm && (
                <div className="space-y-2.5 pt-2 border-t border-red-200 dark:border-red-900/50">
                  {deleteError && (
                    <div className="text-xs font-bold text-red-700 dark:text-red-300">
                      {deleteError}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={deleteConfirmInput}
                      onChange={(e) => setDeleteConfirmInput(e.target.value)}
                      placeholder='Type "DELETE" to confirm'
                      className="h-9 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className="h-9 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-4 font-bold transition"
                    >
                      {deletingAccount ? "Deleting..." : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeleteConfirmInput("");
                        setDeleteError(null);
                      }}
                      className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 font-bold text-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08]">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  Academic Profile &amp; Verification
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Update your institution, department, academic title, and profile photo.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("profile")}
                className="rounded-xl border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 px-4 py-2 font-bold transition shrink-0"
              >
                Edit Profile →
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] font-bold text-sky-600 dark:text-sky-400">
              <Link href="/terms#royalty-policy" className="hover:underline">
                Royalty Settlement Policy (90% / 10%)
              </Link>
              <Link href="/copyright" className="hover:underline">
                Copyright &amp; Takedown Policy
              </Link>
              <Link href="/privacy" className="hover:underline">
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LecturerDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <LecturerDashboardContent />
    </Suspense>
  );
}
