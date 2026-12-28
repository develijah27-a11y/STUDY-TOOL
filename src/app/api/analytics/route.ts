import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { findUserById } from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { syncDocumentsFromSupabase } from "@/lib/supabase/persistence";
import {
  getAdminMarketplaceAnalytics,
  getLecturerAnalytics,
  getStudentMarketplaceSections,
} from "@/lib/analytics/popularity-service";

export async function GET(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  dbStore.loadCustomDocuments();
  await syncDocumentsFromSupabase();

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || sessionUser.role;

  if (scope === "admin" || scope === "developer") {
    if (sessionUser.role !== "admin" && sessionUser.role !== "co_admin" && sessionUser.role !== "developer") {
      return NextResponse.json({ error: "FORBIDDEN: Admin privileges required" }, { status: 403 });
    }
    const analytics = getAdminMarketplaceAnalytics({
      institutionId: searchParams.get("institutionId") || undefined,
      programmeId: searchParams.get("programmeId") || undefined,
      courseUnitId: searchParams.get("courseUnitId") || undefined,
    });
    return NextResponse.json({ success: true, scope: "admin", analytics });
  }

  if (scope === "lecturer") {
    if (sessionUser.role !== "lecturer" && sessionUser.role !== "admin") {
      return NextResponse.json({ error: "FORBIDDEN: Lecturer privileges required" }, { status: 403 });
    }
    const analytics = getLecturerAnalytics(sessionUser.id);
    return NextResponse.json({ success: true, scope: "lecturer", analytics });
  }

  // Student marketplace recommendations & real popularity
  const userRecord = findUserById(sessionUser.id);
  const sections = getStudentMarketplaceSections({
    institutionId: searchParams.get("institutionId") || userRecord?.institutionId,
    programmeId: searchParams.get("programmeId") || userRecord?.programmeId,
    academicYear: userRecord?.academicYear,
    semester: userRecord?.semester,
    activeCourseUnits: userRecord?.activeCourseUnits,
  });

  return NextResponse.json({ success: true, scope: "student", sections });
}
