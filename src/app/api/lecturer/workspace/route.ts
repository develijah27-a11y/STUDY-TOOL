import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { dbStore } from "@/lib/db/in-memory-store";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { findUserById, updateUserProfile } from "@/lib/auth/user-store";
import { syncDocumentsFromSupabase } from "@/lib/supabase/persistence";
import { Collection, PromotionItem } from "@/types/domain";

function getLecturerProfile(userId: string) {
  let lec = dbStore.lecturerProfiles.find((l) => l.userId === userId || l.id === userId);
  if (!lec) {
    const user = findUserById(userId);
    if (user && (user.role === "lecturer" || user.role === "admin")) {
      const now = new Date().toISOString();
      lec = {
        id: `lec-${user.id}`,
        userId: user.id,
        fullName: user.fullName,
        institutionId: user.institutionId || "inst-mak",
        department: user.department || "",
        teachingRole: user.teachingRole || "Lecturer",
        institutionalEmail: user.email,
        verificationStatus: user.verificationStatus === "verified" ? "approved" : "draft",
        faculty: user.faculty,
        coursesTaught: user.coursesTaught,
        createdAt: now,
        updatedAt: now,
      };
      dbStore.lecturerProfiles.push(lec);
    }
  }
  return lec;
}

function getPromoStatus(p: PromotionItem, nowMs = Date.now()): "active" | "scheduled" | "expired" {
  const startMs = new Date(p.startsAt).getTime();
  const endMs = new Date(p.endsAt).getTime();
  if (!p.isActive || endMs < nowMs) return "expired";
  if (startMs > nowMs) return "scheduled";
  return "active";
}

function getDateWindow(range: string, fromParam?: string | null, toParam?: string | null) {
  const now = new Date();
  let startMs = 0;
  let endMs = now.getTime();

  switch (range) {
    case "today": {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      startMs = d.getTime();
      break;
    }
    case "7d":
      startMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
      break;
    case "30d":
      startMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
      break;
    case "90d":
      startMs = now.getTime() - 90 * 24 * 60 * 60 * 1000;
      break;
    case "year": {
      const d = new Date(now.getFullYear(), 0, 1);
      startMs = d.getTime();
      break;
    }
    case "custom": {
      startMs = fromParam ? new Date(fromParam).getTime() : 0;
      endMs = toParam ? new Date(toParam).getTime() + 86399999 : now.getTime();
      break;
    }
    default:
      startMs = 0;
  }

  return { startMs, endMs };
}

export async function GET(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (sessionUser.role !== "lecturer" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Lecturer access required" }, { status: 403 });
  }

  dbStore.loadCustomDocuments();
  await syncDocumentsFromSupabase();

  const lec = getLecturerProfile(sessionUser.id);
  const lecturerId = lec?.id || `lec-${sessionUser.id}`;

  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") || "30d";
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const { startMs, endMs } = getDateWindow(range, fromParam, toParam);

  const lecturerDocs = dbStore.documents.filter(
    (d) => d.lecturerId === lecturerId || d.lecturerId === sessionUser.id
  );
  const docById = new Map(lecturerDocs.map((d) => [d.id, d]));

  // 1. Bundles / Collections
  const lecturerBundles = dbStore.collections
    .filter((c) => c.lecturerId === lecturerId || c.lecturerId === sessionUser.id)
    .map((c) => {
      const docs = c.documentIds
        .map((id) => docById.get(id) || dbStore.documents.find((d) => d.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      const individualTotalUGX = docs.reduce((s, d) => s + (d.priceUGX || 0), 0);
      const bundlePriceUGX =
        typeof c.bundlePriceUGX === "number"
          ? c.bundlePriceUGX
          : Math.round(individualTotalUGX * 0.8);
      const savingsUGX = Math.max(0, individualTotalUGX - bundlePriceUGX);
      return {
        ...c,
        individualTotalUGX,
        bundlePriceUGX,
        savingsUGX,
        documents: docs.map((d) => ({
          id: d.id,
          title: d.title,
          priceUGX: d.priceUGX,
          courseUnitId: d.courseUnitId,
        })),
      };
    });

  // 2. Promotions / Discounts
  const nowMs = Date.now();
  const promotions = dbStore.promotions
    .filter((p) => p.lecturerId === lecturerId || p.lecturerId === sessionUser.id)
    .map((p) => {
      let targetTitle = p.targetId;
      let originalPriceUGX = 0;
      if (p.targetType === "document") {
        const doc = docById.get(p.targetId);
        if (doc) {
          targetTitle = doc.title;
          originalPriceUGX = doc.priceUGX;
        }
      } else {
        const b = lecturerBundles.find((item) => item.id === p.targetId);
        if (b) {
          targetTitle = b.title;
          originalPriceUGX = b.bundlePriceUGX;
        }
      }
      const discountedPriceUGX =
        p.discountType === "percent"
          ? Math.max(0, Math.round(originalPriceUGX * (1 - p.discountValue / 100)))
          : Math.max(0, originalPriceUGX - p.discountValue);

      return {
        ...p,
        targetTitle,
        originalPriceUGX,
        discountedPriceUGX,
        savingsUGX: Math.max(0, originalPriceUGX - discountedPriceUGX),
        computedStatus: getPromoStatus(p, nowMs),
      };
    });

  // 3. Real Analytics from dbStore.orders
  const lecturerDocIds = new Set(lecturerDocs.map((d) => d.id));
  const completedOrders = dbStore.orders.filter((o) => {
    if (o.status !== "completed" || !lecturerDocIds.has(o.documentId)) return false;
    const t = new Date(o.createdAt).getTime();
    return t >= startMs && t <= endMs;
  });

  const grossRevenueUGX = completedOrders.reduce((s, o) => s + o.grossAmountUGX, 0);
  const platformFeeUGX = completedOrders.reduce((s, o) => s + o.platformFeeUGX, 0);
  const netEarningsUGX = completedOrders.reduce((s, o) => s + o.lecturerEarningsUGX, 0);
  const totalOrders = completedOrders.length;
  const averageOrderValueUGX = totalOrders > 0 ? Math.round(grossRevenueUGX / totalOrders) : 0;

  const docSalesMap = new Map<string, { id: string; title: string; sales: number; revenueUGX: number }>();
  const courseSalesMap = new Map<string, { courseUnitId: string; courseName: string; sales: number; revenueUGX: number }>();
  const dailyMap = new Map<string, { date: string; grossUGX: number; netUGX: number; orders: number }>();

  for (const ord of completedOrders) {
    const doc = docById.get(ord.documentId);
    if (doc) {
      const ds = docSalesMap.get(doc.id) || { id: doc.id, title: doc.title, sales: 0, revenueUGX: 0 };
      ds.sales += 1;
      ds.revenueUGX += ord.lecturerEarningsUGX;
      docSalesMap.set(doc.id, ds);

      const courseObj = dbStore.courses.find((c) => c.id === doc.courseUnitId);
      const cName = courseObj ? `${courseObj.code} — ${courseObj.name}` : doc.courseUnitId;
      const cs = courseSalesMap.get(doc.courseUnitId) || {
        courseUnitId: doc.courseUnitId,
        courseName: cName,
        sales: 0,
        revenueUGX: 0,
      };
      cs.sales += 1;
      cs.revenueUGX += ord.lecturerEarningsUGX;
      courseSalesMap.set(doc.courseUnitId, cs);
    }

    const dayKey = ord.createdAt.slice(0, 10);
    const dm = dailyMap.get(dayKey) || { date: dayKey, grossUGX: 0, netUGX: 0, orders: 0 };
    dm.grossUGX += ord.grossAmountUGX;
    dm.netUGX += ord.lecturerEarningsUGX;
    dm.orders += 1;
    dailyMap.set(dayKey, dm);
  }

  const transactionRows = completedOrders.map((ord) => {
    const doc = docById.get(ord.documentId);
    return {
      transactionId: ord.orderNumber || ord.id,
      date: ord.createdAt,
      itemTitle: doc?.title || ord.documentId,
      amountPaidUGX: ord.grossAmountUGX,
      discountUGX: 0,
      platformCommissionUGX: ord.platformFeeUGX,
      lecturerEarningsUGX: ord.lecturerEarningsUGX,
      status: ord.status,
    };
  });

  const userRecord = findUserById(sessionUser.id);

  return NextResponse.json({
    success: true,
    bundles: lecturerBundles,
    promotions,
    analytics: {
      grossRevenueUGX,
      platformCommissionUGX: platformFeeUGX,
      netEarningsUGX,
      totalOrders,
      averageOrderValueUGX,
      bestSellingMaterials: Array.from(docSalesMap.values()).sort((a, b) => b.sales - a.sales),
      bestSellingBundles: lecturerBundles
        .filter((b) => (b.salesCount || 0) > 0)
        .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0)),
      salesByCourse: Array.from(courseSalesMap.values()).sort((a, b) => b.revenueUGX - a.revenueUGX),
      dailySeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      transactions: transactionRows,
    },
    profile: {
      fullName: userRecord?.fullName || lec?.fullName || sessionUser.fullName,
      email: userRecord?.email || lec?.institutionalEmail || sessionUser.email,
      avatarUrl: userRecord?.avatarUrl,
      institutionId: lec?.institutionId || userRecord?.institutionId || "inst-mak",
      faculty: lec?.faculty || userRecord?.faculty || "",
      department: lec?.department || userRecord?.department || "",
      teachingRole: lec?.teachingRole || userRecord?.teachingRole || "Lecturer",
      coursesTaught: lec?.coursesTaught || userRecord?.coursesTaught || [],
      bio: lec?.bio || "",
      contactPhone: lec?.contactPhone || userRecord?.phoneNumber || "",
      payoutNetwork: lec?.payoutNetwork || "MTN",
      payoutMobileNumber: lec?.payoutMobileNumber || "",
    },
  });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (sessionUser.role !== "lecturer" && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "Lecturer access required" }, { status: 403 });
  }

  const lec = getLecturerProfile(sessionUser.id);
  const lecturerId = lec?.id || `lec-${sessionUser.id}`;
  const body = await req.json();
  const action = String(body.action || "");
  const now = new Date().toISOString();

  if (action === "create_bundle") {
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const documentIds: string[] = Array.isArray(body.documentIds) ? body.documentIds.map(String) : [];
    const bundlePriceUGX = Math.round(Number(body.bundlePriceUGX || 0));

    if (title.length < 3 || documentIds.length < 2) {
      return NextResponse.json(
        { error: "Bundle title and at least 2 uploaded documents are required." },
        { status: 400 }
      );
    }

    const docs = documentIds
      .map((id) => dbStore.documents.find((d) => d.id === id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d));
    const individualTotalUGX = docs.reduce((s, d) => s + (d.priceUGX || 0), 0);

    if (bundlePriceUGX < 500 || (individualTotalUGX > 0 && bundlePriceUGX >= individualTotalUGX)) {
      return NextResponse.json(
        { error: "Bundle price must be at least UGX 500 and lower than the combined individual total." },
        { status: 400 }
      );
    }

    const shareCode = `BND-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    let qrCodeDataUrl: string | undefined;
    try {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://study-tool-lime.vercel.app";
      qrCodeDataUrl = await QRCode.toDataURL(`${baseUrl}/collections/${shareCode}`);
    } catch { }

    const bundle: Collection = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lecturerId,
      title,
      description: description || `Discounted academic bundle containing ${docs.length} study materials.`,
      institutionId: lec?.institutionId || "inst-mak",
      courseUnitId: body.courseUnitId || docs[0]?.courseUnitId,
      isPublished: Boolean(body.isPublished ?? true),
      shareCode,
      qrCodeDataUrl,
      documentIds: docs.map((d) => d.id),
      bundlePriceUGX,
      salesCount: 0,
      revenueUGX: 0,
      createdAt: now,
      updatedAt: now,
    };

    dbStore.collections.unshift(bundle);
    return NextResponse.json({ success: true, bundle });
  }

  if (action === "toggle_bundle_status") {
    const bundle = dbStore.collections.find(
      (c) => c.id === body.bundleId && (c.lecturerId === lecturerId || c.lecturerId === sessionUser.id)
    );
    if (!bundle) {
      return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
    }
    bundle.isPublished = !bundle.isPublished;
    bundle.updatedAt = now;
    return NextResponse.json({ success: true, bundle });
  }

  if (action === "delete_bundle") {
    dbStore.collections = dbStore.collections.filter(
      (c) => !(c.id === body.bundleId && (c.lecturerId === lecturerId || c.lecturerId === sessionUser.id))
    );
    return NextResponse.json({ success: true });
  }

  if (action === "create_promotion") {
    const title = String(body.title || "").trim();
    const targetType = body.targetType === "bundle" ? "bundle" : "document";
    const targetId = String(body.targetId || "");
    const discountType = body.discountType === "fixed" ? "fixed" : "percent";
    const discountValue = Math.round(Number(body.discountValue || 0));
    const startsAt = String(body.startsAt || now);
    const endsAt = String(body.endsAt || new Date(Date.now() + 7 * 86400000).toISOString());

    if (!title || !targetId) {
      return NextResponse.json({ error: "Promotion title and target item are required." }, { status: 400 });
    }
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      return NextResponse.json({ error: "Expiry date must be after start date." }, { status: 400 });
    }

    let basePrice = 0;
    if (targetType === "document") {
      const doc = dbStore.documents.find((d) => d.id === targetId);
      if (!doc) return NextResponse.json({ error: "Target document not found." }, { status: 404 });
      basePrice = doc.priceUGX;
    } else {
      const b = dbStore.collections.find((c) => c.id === targetId);
      if (!b) return NextResponse.json({ error: "Target bundle not found." }, { status: 404 });
      basePrice = b.bundlePriceUGX || 0;
    }

    if (discountType === "percent" && (discountValue < 1 || discountValue > 90)) {
      return NextResponse.json({ error: "Percentage discount must be between 1% and 90%." }, { status: 400 });
    }
    if (discountType === "fixed" && (discountValue < 100 || discountValue >= basePrice)) {
      return NextResponse.json({ error: "Fixed discount must be at least UGX 100 and less than the item price." }, { status: 400 });
    }

    // Prevent unintended discount stacking on the same target during overlapping dates
    const sNew = new Date(startsAt).getTime();
    const eNew = new Date(endsAt).getTime();
    const hasOverlap = dbStore.promotions.some((p) => {
      if (!p.isActive || p.targetType !== targetType || p.targetId !== targetId) return false;
      const sOld = new Date(p.startsAt).getTime();
      const eOld = new Date(p.endsAt).getTime();
      return sNew <= eOld && eNew >= sOld;
    });
    if (hasOverlap) {
      return NextResponse.json(
        { error: "An active or scheduled promotion already exists for this item during those dates (discount stacking is disabled)." },
        { status: 409 }
      );
    }

    const promo: PromotionItem = {
      id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lecturerId,
      title,
      targetType,
      targetId,
      discountType,
      discountValue,
      startsAt,
      endsAt,
      isActive: true,
      createdAt: now,
    };
    dbStore.promotions.unshift(promo);
    return NextResponse.json({ success: true, promotion: promo });
  }

  if (action === "toggle_promotion") {
    const promo = dbStore.promotions.find(
      (p) => p.id === body.promotionId && (p.lecturerId === lecturerId || p.lecturerId === sessionUser.id)
    );
    if (!promo) return NextResponse.json({ error: "Promotion not found" }, { status: 404 });
    promo.isActive = !promo.isActive;
    return NextResponse.json({ success: true, promotion: promo });
  }

  if (action === "delete_promotion") {
    dbStore.promotions = dbStore.promotions.filter(
      (p) => !(p.id === body.promotionId && (p.lecturerId === lecturerId || p.lecturerId === sessionUser.id))
    );
    return NextResponse.json({ success: true });
  }

  if (action === "update_profile") {
    const coursesTaught = Array.isArray(body.coursesTaught)
      ? body.coursesTaught
      : String(body.coursesTaught || "")
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);

    if (lec) {
      if (body.fullName) lec.fullName = String(body.fullName).trim();
      if (body.institutionId) lec.institutionId = String(body.institutionId);
      if (body.faculty !== undefined) lec.faculty = String(body.faculty).trim();
      if (body.department !== undefined) lec.department = String(body.department).trim();
      if (body.teachingRole) lec.teachingRole = String(body.teachingRole).trim();
      if (body.coursesTaught !== undefined) lec.coursesTaught = coursesTaught;
      if (body.bio !== undefined) lec.bio = String(body.bio).trim();
      if (body.contactPhone !== undefined) lec.contactPhone = String(body.contactPhone).trim();
      lec.updatedAt = now;
    }

    updateUserProfile(sessionUser.id, {
      fullName: body.fullName ? String(body.fullName).trim() : undefined,
      avatarUrl: body.avatarUrl !== undefined ? body.avatarUrl : undefined,
      institutionId: body.institutionId || undefined,
      faculty: body.faculty !== undefined ? String(body.faculty).trim() : undefined,
      department: body.department !== undefined ? String(body.department).trim() : undefined,
      teachingRole: body.teachingRole || undefined,
      coursesTaught: body.coursesTaught !== undefined ? coursesTaught : undefined,
      phoneNumber: body.contactPhone !== undefined ? String(body.contactPhone).trim() : undefined,
    });

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unknown workspace action" }, { status: 400 });
}
