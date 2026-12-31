import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { getAcademicCatalogStats } from "@/lib/constants/uganda-institutions-seed";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { CourseUnit, Institution, Programme } from "@/types/domain";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const institutionId = searchParams.get("institutionId") || "";
  const programmeId = searchParams.get("programmeId") || "";
  const year = searchParams.get("year");
  const semester = searchParams.get("semester");
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const includeInactive = searchParams.get("includeInactive") === "true";

  const filteredProgrammes = institutionId && institutionId !== "all"
    ? dbStore.programmes.filter((p) => p.institutionId === institutionId)
    : dbStore.programmes;

  let filteredCourses = dbStore.courses.filter((c) => includeInactive || c.isActive !== false);
  if (institutionId && institutionId !== "all") {
    filteredCourses = filteredCourses.filter((c) => c.institutionId === institutionId);
  }
  if (programmeId && programmeId !== "all") {
    filteredCourses = filteredCourses.filter((c) => c.programmeId === programmeId);
  }
  if (year && year !== "all") {
    filteredCourses = filteredCourses.filter((c) => c.year === Number(year));
  }
  if (semester && semester !== "all") {
    filteredCourses = filteredCourses.filter((c) => c.semester === Number(semester));
  }
  if (q) {
    filteredCourses = filteredCourses.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.faculty || "").toLowerCase().includes(q)
    );
  }

  const limit = Number(searchParams.get("limit") || 0);
  const offset = Number(searchParams.get("offset") || 0);
  const paginatedCourses =
    limit > 0 ? filteredCourses.slice(offset, offset + limit) : filteredCourses;

  const stats = getAcademicCatalogStats(
    dbStore.institutions,
    dbStore.programmes,
    dbStore.courses
  );
  return NextResponse.json(
    {
      success: true,
      institutions: dbStore.institutions,
      programmes: filteredProgrammes,
      courses: paginatedCourses,
      totalCourses: filteredCourses.length,
      stats,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    // Admin academic management actions
    if (action) {
      const sessionUser = await getAuthenticatedRequestUser(req);
      if (!sessionUser || sessionUser.role !== "admin") {
        return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
      }
      const now = new Date().toISOString();

      if (action === "add_programme") {
        const instId = String(body.institutionId || "");
        const code = String(body.code || "").trim().toUpperCase();
        const name = String(body.name || "").trim();
        if (!instId || !code || !name) {
          return NextResponse.json({ error: "institutionId, code, and name are required." }, { status: 400 });
        }
        const dup = dbStore.programmes.find(
          (p) => p.institutionId === instId && p.code.toUpperCase() === code
        );
        if (dup) {
          return NextResponse.json({ error: `Programme ${code} already exists for this institution.` }, { status: 409 });
        }
        const prog: Programme = {
          id: `prog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          institutionId: instId,
          faculty: body.faculty ? String(body.faculty).trim() : undefined,
          department: body.department ? String(body.department).trim() : undefined,
          code,
          name,
          degreeLevel: body.degreeLevel || "bachelors",
          curriculumStatus: body.curriculumStatus === "pending_verification" ? "pending_verification" : "verified",
          createdAt: now,
        };
        dbStore.programmes.push(prog);
        return NextResponse.json({ success: true, programme: prog });
      }

      if (action === "add_course_unit") {
        const instId = String(body.institutionId || "");
        const progId = String(body.programmeId || "");
        const code = String(body.code || "").trim().toUpperCase();
        const name = String(body.name || "").trim();
        if (!instId || !progId || !code || !name) {
          return NextResponse.json({ error: "institutionId, programmeId, code, and name are required." }, { status: 400 });
        }
        const dup = dbStore.courses.find(
          (c) => c.institutionId === instId && c.code.toUpperCase() === code
        );
        if (dup) {
          return NextResponse.json({ error: `Course unit ${code} already exists for this institution.` }, { status: 409 });
        }
        const course: CourseUnit = {
          id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          institutionId: instId,
          programmeId: progId,
          code,
          name,
          year: Math.max(1, Math.min(7, Number(body.year || 1))),
          semester: Number(body.semester) === 2 ? 2 : 1,
          creditUnits: Number(body.creditUnits || 3),
          faculty: body.faculty ? String(body.faculty).trim() : undefined,
          isActive: true,
          curriculumStatus: body.curriculumStatus === "pending_verification" ? "pending_verification" : "verified",
          createdAt: now,
        };
        dbStore.courses.push(course);
        return NextResponse.json({ success: true, course });
      }

      if (action === "toggle_course_active") {
        const course = dbStore.courses.find((c) => c.id === body.courseUnitId);
        if (!course) return NextResponse.json({ error: "Course unit not found." }, { status: 404 });
        course.isActive = course.isActive === false ? true : false;
        return NextResponse.json({ success: true, course });
      }

      if (action === "verify_course_unit") {
        const course = dbStore.courses.find((c) => c.id === body.courseUnitId);
        if (!course) return NextResponse.json({ error: "Course unit not found." }, { status: 404 });
        course.curriculumStatus = "verified";
        return NextResponse.json({ success: true, course });
      }

      return NextResponse.json({ error: "Unknown admin academic action." }, { status: 400 });
    }

    const name = String(body.name || "").trim();
    const shortCode = String(body.shortCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    const district = String(body.district || "").trim();
    const region = (["Central", "Western", "Eastern", "Northern"].includes(body.region)
      ? body.region
      : undefined) as Institution["region"];
    const category = (["university", "odai", "vocational_polytechnic", "college", "specialized"].includes(
      body.category
    )
      ? body.category
      : "college") as Institution["category"];

    if (name.length < 4 || !district) {
      return NextResponse.json(
        { error: "Please provide the full institution name and district." },
        { status: 400 }
      );
    }

    const normalizedName = name.toLowerCase().replace(/\s+/g, " ");
    const duplicate = dbStore.institutions.find(
      (i) =>
        i.name.toLowerCase().replace(/\s+/g, " ") === normalizedName ||
        (shortCode && i.shortCode.toUpperCase() === shortCode)
    );

    if (duplicate) {
      return NextResponse.json(
        {
          error: `Institution already exists in the directory: ${duplicate.name} (${duplicate.shortCode}).`,
          existing: duplicate,
        },
        { status: 409 }
      );
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);
    const derivedCode =
      shortCode ||
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 6);

    const newInst: Institution = {
      id: `inst-sub-${slug}-${Date.now()}`,
      name,
      shortCode: derivedCode,
      location: district,
      district,
      region,
      category,
      accreditationStatus: "pending_verification",
      isVerified: false,
      createdAt: new Date().toISOString(),
    };

    dbStore.institutions.push(newInst);
    return NextResponse.json({
      success: true,
      institution: newInst,
      message: "Institution submitted for admin verification.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to submit institution";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
