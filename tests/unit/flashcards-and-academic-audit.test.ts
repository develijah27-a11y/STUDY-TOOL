import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/user-store";
import { GET as getLearning, POST as postLearning } from "@/app/api/student/learning/route";
import { GET as getInstitutions, POST as postInstitutions } from "@/app/api/institutions/route";

function cookieFor(id: string, role: "student" | "admin" = "student") {
  const token = createSessionToken({
    id,
    role,
    email: `${id}@mak.ac.ug`,
    fullName: "Test User",
    passwordHash: "test",
    createdAt: new Date().toISOString(),
  });
  return `somaug_session=${token}`;
}

describe("Flashcards Full Lifecycle & Expanded Ugandan Academic Directory", () => {
  it("supports create, duplicate guard (409), edit, review prioritization, and delete for flashcards", async () => {
    const studentId = `stu-fc-audit-${Date.now()}`;
    const cookie = cookieFor(studentId, "student");
    const courseUnitId = "course-csc2101";

    // 1. Create card A
    const c1 = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId,
          front: "Define Binary Search Tree",
          back: "A tree where left < root < right.",
        }),
      })
    );
    expect(c1.status).toBe(200);
    const d1 = await c1.json();

    // 2. Duplicate prompt -> 409
    const dup = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId,
          front: "  define binary search tree ",
          back: "Duplicate",
        }),
      })
    );
    expect(dup.status).toBe(409);

    // 3. Edit card A
    const ed = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "edit_flashcard",
          flashcardId: d1.flashcard.id,
          front: "Define Binary Search Tree (BST)",
          back: "Ordered binary tree supporting O(log n) average search.",
        }),
      })
    );
    expect(ed.status).toBe(200);
    const edData = await ed.json();
    expect(edData.flashcard.front).toBe("Define Binary Search Tree (BST)");

    // 4. Create card B & mark card A as known -> GET prioritizes card B (need_revision) first
    const c2 = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId,
          front: "Define Hash Collision",
          back: "Two keys mapping to the same bucket.",
        }),
      })
    );
    const d2 = await c2.json();

    await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "review_flashcard",
          flashcardId: d1.flashcard.id,
          outcome: "known",
        }),
      })
    );

    const getRes = await getLearning(
      new NextRequest(`http://localhost:3000/api/student/learning?courseUnitId=${courseUnitId}`, {
        headers: { cookie },
      })
    );
    const getData = await getRes.json();
    expect(getData.flashcards[0].id).toBe(d2.flashcard.id);
    expect(getData.flashcards[1].id).toBe(d1.flashcard.id);

    // 5. Delete card A
    const delRes = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ action: "delete_flashcard", flashcardId: d1.flashcard.id }),
      })
    );
    expect(delRes.status).toBe(200);
  });

  it("filters expanded Ugandan course units by institution & search query and protects admin course creation", async () => {
    const filteredRes = await getInstitutions(
      new NextRequest("http://localhost:3000/api/institutions?institutionId=inst-mak&q=Accounting")
    );
    expect(filteredRes.status).toBe(200);
    const filteredData = await filteredRes.json();
    expect(filteredData.courses.length).toBeGreaterThan(0);
    expect(filteredData.courses.every((c: { institutionId: string }) => c.institutionId === "inst-mak")).toBe(true);

    // Student cannot add admin course units (403)
    const stuCookie = cookieFor("stu-nonadmin", "student");
    const deniedRes = await postInstitutions(
      new NextRequest("http://localhost:3000/api/institutions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: stuCookie },
        body: JSON.stringify({
          action: "add_course_unit",
          institutionId: "inst-mak",
          programmeId: "prog-bsse",
          code: "BSE 9999",
          name: "Unauthorized Course",
        }),
      })
    );
    expect(deniedRes.status).toBe(403);

    // Admin can add course unit (200)
    const adminCookie = cookieFor("user-admin-1", "admin");
    const okRes = await postInstitutions(
      new NextRequest("http://localhost:3000/api/institutions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "add_course_unit",
          institutionId: "inst-mak",
          programmeId: "prog-bsse",
          code: `BSE ${Date.now().toString().slice(-4)}`,
          name: "Cloud Native Systems",
          year: 3,
          semester: 1,
          creditUnits: 3,
        }),
      })
    );
    expect(okRes.status).toBe(200);
  });
});
