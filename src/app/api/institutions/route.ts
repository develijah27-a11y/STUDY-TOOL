import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { getAcademicCatalogStats } from "@/lib/constants/uganda-institutions-seed";
import { Institution } from "@/types/domain";

export async function GET() {
  const stats = getAcademicCatalogStats(
    dbStore.institutions,
    dbStore.programmes,
    dbStore.courses
  );
  return NextResponse.json(
    {
      success: true,
      institutions: dbStore.institutions,
      programmes: dbStore.programmes,
      courses: dbStore.courses,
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
