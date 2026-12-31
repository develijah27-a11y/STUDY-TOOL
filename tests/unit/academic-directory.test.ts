import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { getAcademicCatalogStats } from "@/lib/constants/uganda-institutions-seed";
import { GET as getInstitutions, POST as postInstitution } from "@/app/api/institutions/route";

describe("Expanded Uganda Institution & Academic Programme Database", () => {
  it("covers all regions of Uganda with deduplicated IDs and accurate regulator statuses", () => {
    const ids = new Set(dbStore.institutions.map((i) => i.id));
    expect(ids.size).toBe(dbStore.institutions.length);

    const regions = new Set(dbStore.institutions.map((i) => i.region).filter(Boolean));
    expect(regions.has("Central")).toBe(true);
    expect(regions.has("Western")).toBe(true);
    expect(regions.has("Eastern")).toBe(true);
    expect(regions.has("Northern")).toBe(true);

    const stats = getAcademicCatalogStats(
      dbStore.institutions,
      dbStore.programmes,
      dbStore.courses
    );
    expect(stats.universities).toBeGreaterThanOrEqual(30);
    expect(stats.odais).toBeGreaterThanOrEqual(2);
    expect(stats.tvet).toBeGreaterThanOrEqual(8);
    expect(stats.programmesByLevel.bachelors).toBeGreaterThanOrEqual(10);
    expect(stats.programmesByLevel.diploma).toBeGreaterThanOrEqual(4);
    expect(stats.verifiedCourseUnits).toBeGreaterThanOrEqual(25);

    // Busoga University must be clearly marked as revoked_transitioning, never active
    const busoga = dbStore.institutions.find((i) => i.id === "inst-busoga");
    expect(busoga?.accreditationStatus).toBe("revoked_transitioning");
    expect(busoga?.isVerified).toBe(false);
  });

  it("separates degree programmes from individual year/semester course units", () => {
    const bsseUnits = dbStore.courses.filter((c) => c.programmeId === "prog-bsse");
    expect(bsseUnits.length).toBeGreaterThanOrEqual(10);
    expect(bsseUnits.some((c) => c.year === 1 && c.semester === 1)).toBe(true);
    expect(bsseUnits.some((c) => c.year === 2 && c.semester === 2)).toBe(true);
  });

  it("blocks duplicate institution submissions and marks new ones pending_verification", async () => {
    const listRes = await getInstitutions(new NextRequest("http://localhost:3000/api/institutions"));
    expect(listRes.status).toBe(200);

    const dupReq = new NextRequest("http://localhost:3000/api/institutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Busitema University",
        shortCode: "BU",
        district: "Tororo",
      }),
    });
    const dupRes = await postInstitution(dupReq);
    expect(dupRes.status).toBe(409);

    const newReq = new NextRequest("http://localhost:3000/api/institutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Arua Regional Technical Institute ${Date.now()}`,
        district: "Arua",
        region: "Northern",
        category: "vocational_polytechnic",
      }),
    });
    const newRes = await postInstitution(newReq);
    expect(newRes.status).toBe(200);
    const newData = await newRes.json();
    expect(newData.institution.accreditationStatus).toBe("pending_verification");
    expect(newData.institution.isVerified).toBe(false);
  });
});
