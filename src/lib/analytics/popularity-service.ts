import { dbStore } from "@/lib/db/in-memory-store";
import { Document } from "@/types/domain";
import { Order } from "@/types/financial";

export interface DocumentPopularityMetrics {
  documentId: string;
  verifiedSalesCount: number;
  recent7dSalesCount: number;
  semesterSalesCount: number;
  grossRevenueUGX: number;
}

/**
 * Computes genuine popularity metrics from verified completed orders only.
 * Strictly excludes failed, cancelled, refunded, duplicate idempotencyKey,
 * and duplicate (studentId, documentId) orders.
 */
export function computeVerifiedOrderMetrics(
  nowMs = Date.now()
): Map<string, DocumentPopularityMetrics> {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const semesterMs = 120 * 24 * 60 * 60 * 1000;

  const refundedOrderIds = new Set(
    dbStore.refunds
      .filter((r) => r.status === "completed")
      .map((r) => r.orderId)
  );

  const seenReceiptRef = new Set<string>();
  const seenStudentDoc = new Set<string>();
  const metricsMap = new Map<string, DocumentPopularityMetrics>();

  const ensureEntry = (docId: string): DocumentPopularityMetrics => {
    let entry = metricsMap.get(docId);
    if (!entry) {
      entry = {
        documentId: docId,
        verifiedSalesCount: 0,
        recent7dSalesCount: 0,
        semesterSalesCount: 0,
        grossRevenueUGX: 0,
      };
      metricsMap.set(docId, entry);
    }
    return entry;
  };

  for (const order of dbStore.orders as Order[]) {
    if (order.status !== "completed") continue;
    if (refundedOrderIds.has(order.id)) continue;
    if (order.receiptReference && seenReceiptRef.has(order.receiptReference)) continue;

    const studentDocKey = `${order.studentId}::${order.documentId}`;
    if (seenStudentDoc.has(studentDocKey)) continue;

    if (order.receiptReference) seenReceiptRef.add(order.receiptReference);
    seenStudentDoc.add(studentDocKey);

    const entry = ensureEntry(order.documentId);
    entry.verifiedSalesCount += 1;
    entry.grossRevenueUGX += order.grossAmountUGX || 0;

    const orderMs = new Date(order.createdAt).getTime();
    if (!Number.isNaN(orderMs)) {
      const ageMs = nowMs - orderMs;
      if (ageMs <= sevenDaysMs) entry.recent7dSalesCount += 1;
      if (ageMs <= semesterMs) entry.semesterSalesCount += 1;
    }
  }

  return metricsMap;
}

export interface EnrichedPopularDoc extends Document {
  institutionName: string;
  institutionShortCode: string;
  programmeCode: string;
  courseCode: string;
  courseName: string;
  lecturerName: string;
  verifiedSalesCount: number;
  recent7dSalesCount: number;
  semesterSalesCount: number;
  popularityBadge: string | null;
}

function enrichDocsWithMetrics(
  docs: Document[],
  metricsMap: Map<string, DocumentPopularityMetrics>
): EnrichedPopularDoc[] {
  const instById = new Map(dbStore.institutions.map((i) => [i.id, i]));
  const progById = new Map(dbStore.programmes.map((p) => [p.id, p]));
  const courseById = new Map(dbStore.courses.map((c) => [c.id, c]));
  const lecById = new Map(dbStore.lecturerProfiles.map((l) => [l.id, l]));

  return docs.map((d) => {
    const inst = instById.get(d.institutionId);
    const prog = d.programmeId ? progById.get(d.programmeId) : undefined;
    const course = courseById.get(d.courseUnitId);
    const lecturer = lecById.get(d.lecturerId);
    const m = metricsMap.get(d.id);
    const verifiedSalesCount = m?.verifiedSalesCount || 0;
    const recent7dSalesCount = m?.recent7dSalesCount || 0;
    const semesterSalesCount = m?.semesterSalesCount || 0;

    // Never display fake popularity badges when there are zero verified sales
    let popularityBadge: string | null = null;
    if (recent7dSalesCount >= 2) {
      popularityBadge = "Trending This Week";
    } else if (verifiedSalesCount >= 1) {
      popularityBadge = `${verifiedSalesCount} Verified Purchase${verifiedSalesCount === 1 ? "" : "s"}`;
    }

    return {
      ...d,
      institutionName: inst?.name || "University",
      institutionShortCode: inst?.shortCode || "UNI",
      programmeCode: prog?.code || "",
      courseCode: course?.code || d.courseUnitId,
      courseName: course?.name || d.courseUnitId,
      lecturerName: lecturer?.fullName || "Verified Lecturer",
      verifiedSalesCount,
      recent7dSalesCount,
      semesterSalesCount,
      popularityBadge,
    };
  });
}

export function getStudentMarketplaceSections(studentContext: {
  institutionId?: string;
  programmeId?: string;
  academicYear?: number;
  semester?: number;
  activeCourseUnits?: string[];
}) {
  const metricsMap = computeVerifiedOrderMetrics();
  const published = dbStore.documents.filter((d) => d.status === "published");
  const enriched = enrichDocsWithMetrics(published, metricsMap);

  const unitTokens = (studentContext.activeCourseUnits || [])
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean);

  const matchesCourseUnit = (d: EnrichedPopularDoc) => {
    if (unitTokens.length === 0) return false;
    const hay = `${d.courseUnitId} ${d.courseCode} ${d.courseName} ${d.title}`.toLowerCase();
    return unitTokens.some((t) => hay.includes(t));
  };

  const matchesProgrammeOrInst = (d: EnrichedPopularDoc) => {
    if (studentContext.programmeId && d.programmeId === studentContext.programmeId) return true;
    if (studentContext.institutionId && d.institutionId === studentContext.institutionId) return true;
    return false;
  };

  const popularInCourseUnit = enriched
    .filter((d) => matchesCourseUnit(d) && d.verifiedSalesCount >= 1)
    .sort((a, b) => b.verifiedSalesCount - a.verifiedSalesCount)
    .slice(0, 6);

  const popularInProgramme = enriched
    .filter((d) => matchesProgrammeOrInst(d) && d.verifiedSalesCount >= 1)
    .sort((a, b) => b.verifiedSalesCount - a.verifiedSalesCount)
    .slice(0, 6);

  const trendingThisWeek = enriched
    .filter((d) => d.recent7dSalesCount >= 1)
    .sort((a, b) => b.recent7dSalesCount - a.recent7dSalesCount)
    .slice(0, 6);

  const mostPurchasedThisSemester = enriched
    .filter((d) => d.semesterSalesCount >= 1)
    .sort((a, b) => b.semesterSalesCount - a.semesterSalesCount)
    .slice(0, 6);

  // Relevant academic recommendations (never faking popularity when sales are 0)
  const recommendedForStudies = [...enriched]
    .sort((a, b) => {
      const score = (d: EnrichedPopularDoc) => {
        let s = 0;
        if (matchesCourseUnit(d)) s += 5;
        if (studentContext.programmeId && d.programmeId === studentContext.programmeId) s += 3;
        if (studentContext.institutionId && d.institutionId === studentContext.institutionId) s += 2;
        if (d.verifiedSalesCount > 0) s += 1;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, 6);

  return {
    popularInCourseUnit,
    popularInProgramme,
    trendingThisWeek,
    mostPurchasedThisSemester,
    recommendedForStudies,
  };
}

export function getLecturerAnalytics(lecturerUserId: string) {
  const lec = dbStore.lecturerProfiles.find((l) => l.userId === lecturerUserId);
  const myDocs = lec
    ? dbStore.documents.filter((d) => d.lecturerId === lec.id && d.status === "published")
    : [];

  const metricsMap = computeVerifiedOrderMetrics();
  const myDocIds = new Set(myDocs.map((d) => d.id));

  const refundedOrderIds = new Set(
    dbStore.refunds.filter((r) => r.status === "completed").map((r) => r.orderId)
  );
  const validOrders = dbStore.orders.filter(
    (o) => o.status === "completed" && !refundedOrderIds.has(o.id) && myDocIds.has(o.documentId)
  );

  const totalVerifiedSales = validOrders.length;
  const totalGrossUGX = validOrders.reduce((s, o) => s + (o.grossAmountUGX || 0), 0);
  const totalNetEarningsUGX = validOrders.reduce((s, o) => s + (o.lecturerEarningsUGX || 0), 0);

  const courseById = new Map(dbStore.courses.map((c) => [c.id, c]));

  const bestSellingMaterials = myDocs
    .map((d) => {
      const m = metricsMap.get(d.id);
      const course = courseById.get(d.courseUnitId);
      return {
        documentId: d.id,
        title: d.title,
        courseCode: course?.code || d.courseUnitId,
        courseName: course?.name || d.courseUnitId,
        verifiedSalesCount: m?.verifiedSalesCount || 0,
        grossRevenueUGX: m?.grossRevenueUGX || 0,
      };
    })
    .sort((a, b) => b.verifiedSalesCount - a.verifiedSalesCount);

  const demandByCourseMap = new Map<string, { courseCode: string; courseName: string; sales: number; revenueUGX: number }>();
  for (const item of bestSellingMaterials) {
    const key = item.courseCode;
    const prev = demandByCourseMap.get(key) || {
      courseCode: item.courseCode,
      courseName: item.courseName,
      sales: 0,
      revenueUGX: 0,
    };
    prev.sales += item.verifiedSalesCount;
    prev.revenueUGX += item.grossRevenueUGX;
    demandByCourseMap.set(key, prev);
  }

  return {
    totalPublished: myDocs.length,
    totalVerifiedSales,
    totalGrossUGX,
    totalNetEarningsUGX,
    bestSellingMaterials,
    demandByCourseUnit: Array.from(demandByCourseMap.values()).sort((a, b) => b.sales - a.sales),
  };
}

export function getAdminMarketplaceAnalytics(filters?: {
  institutionId?: string;
  programmeId?: string;
  courseUnitId?: string;
}) {
  const metricsMap = computeVerifiedOrderMetrics();
  let docs = dbStore.documents.filter((d) => d.status === "published");

  if (filters?.institutionId && filters.institutionId !== "all") {
    docs = docs.filter((d) => d.institutionId === filters.institutionId);
  }
  if (filters?.programmeId && filters.programmeId !== "all") {
    docs = docs.filter((d) => d.programmeId === filters.programmeId);
  }
  if (filters?.courseUnitId && filters.courseUnitId !== "all") {
    docs = docs.filter((d) => d.courseUnitId === filters.courseUnitId);
  }

  const instById = new Map(dbStore.institutions.map((i) => [i.id, i]));
  const progById = new Map(dbStore.programmes.map((p) => [p.id, p]));
  const courseById = new Map(dbStore.courses.map((c) => [c.id, c]));

  let totalVerifiedSales = 0;
  let totalGrossUGX = 0;

  const topMaterials = docs
    .map((d) => {
      const m = metricsMap.get(d.id);
      const sales = m?.verifiedSalesCount || 0;
      const rev = m?.grossRevenueUGX || 0;
      totalVerifiedSales += sales;
      totalGrossUGX += rev;
      return {
        documentId: d.id,
        title: d.title,
        institutionName: instById.get(d.institutionId)?.name || d.institutionId,
        courseCode: courseById.get(d.courseUnitId)?.code || d.courseUnitId,
        verifiedSalesCount: sales,
        grossRevenueUGX: rev,
      };
    })
    .sort((a, b) => b.verifiedSalesCount - a.verifiedSalesCount)
    .slice(0, 10);

  const byInstitution = new Map<string, { name: string; sales: number; revenueUGX: number; docs: number }>();
  const byProgramme = new Map<string, { name: string; sales: number; revenueUGX: number; docs: number }>();
  const byCourse = new Map<string, { name: string; sales: number; revenueUGX: number; docs: number }>();

  for (const d of docs) {
    const m = metricsMap.get(d.id);
    const sales = m?.verifiedSalesCount || 0;
    const rev = m?.grossRevenueUGX || 0;

    const instName = instById.get(d.institutionId)?.name || d.institutionId;
    const instAgg = byInstitution.get(d.institutionId) || { name: instName, sales: 0, revenueUGX: 0, docs: 0 };
    instAgg.sales += sales;
    instAgg.revenueUGX += rev;
    instAgg.docs += 1;
    byInstitution.set(d.institutionId, instAgg);

    if (d.programmeId) {
      const progName = progById.get(d.programmeId)?.name || d.programmeId;
      const progAgg = byProgramme.get(d.programmeId) || { name: progName, sales: 0, revenueUGX: 0, docs: 0 };
      progAgg.sales += sales;
      progAgg.revenueUGX += rev;
      progAgg.docs += 1;
      byProgramme.set(d.programmeId, progAgg);
    }

    const courseName = courseById.get(d.courseUnitId)?.name || d.courseUnitId;
    const courseAgg = byCourse.get(d.courseUnitId) || { name: courseName, sales: 0, revenueUGX: 0, docs: 0 };
    courseAgg.sales += sales;
    courseAgg.revenueUGX += rev;
    courseAgg.docs += 1;
    byCourse.set(d.courseUnitId, courseAgg);
  }

  return {
    totalPublishedDocuments: docs.length,
    totalVerifiedSales,
    totalGrossUGX,
    topMaterials,
    topInstitutions: Array.from(byInstitution.values()).sort((a, b) => b.sales - a.sales),
    topProgrammes: Array.from(byProgramme.values()).sort((a, b) => b.sales - a.sales),
    topCourseUnits: Array.from(byCourse.values()).sort((a, b) => b.sales - a.sales),
  };
}
