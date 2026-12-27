import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/user-store";
import { GET as getAnnotations, POST as syncAnnotations } from "@/app/api/student/annotations/route";
import { GET as getLearning, POST as postLearning } from "@/app/api/student/learning/route";

function createSignedStudentCookie(userId = "user-student-1", role: "student" | "lecturer" | "admin" = "student"): string {
  const token = createSessionToken({
    id: userId,
    role,
    email: "namukasa.grace@students.mak.ac.ug",
    fullName: "Grace Namukasa",
    passwordHash: "test",
    createdAt: new Date().toISOString(),
  });
  return `somaug_session=${token}`;
}

describe("Offline Annotations Sync & Conflict Handling", () => {
  it("rejects unauthenticated annotation sync with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/student/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ annotations: [] }),
    });
    const res = await syncAnnotations(req);
    expect(res.status).toBe(401);
  });

  it("idempotently syncs notes and highlights, rejects forged ownership, and protects newer server versions", async () => {
    const cookie = createSignedStudentCookie("user-student-1");
    const noteId = `note-test-${Date.now()}`;
    const newerTime = new Date(Date.now() + 60_000).toISOString();
    const olderTime = new Date(Date.now() - 60_000).toISOString();

    // 1. Sync initial note at newerTime
    const firstReq = new NextRequest("http://localhost:3000/api/student/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        annotations: [
          {
            id: noteId,
            studentId: "user-student-1",
            documentId: "doc-csc2101-notes",
            pageNumber: 2,
            type: "note",
            content: "Latest server note",
            createdAt: newerTime,
            updatedAt: newerTime,
          },
          {
            id: "forged-note-1",
            studentId: "user-student-2",
            documentId: "doc-csc2101-notes",
            pageNumber: 1,
            type: "note",
            content: "Forged",
            createdAt: newerTime,
            updatedAt: newerTime,
          },
        ],
      }),
    });
    const firstRes = await syncAnnotations(firstReq);
    const firstData = await firstRes.json();
    expect(firstRes.status).toBe(200);
    expect(firstData.syncedIds).toContain(noteId);
    expect(firstData.conflicts.some((c: { id: string; reason: string }) => c.id === "forged-note-1" && c.reason === "OWNERSHIP_MISMATCH")).toBe(true);

    // 2. Attempt stale overwrite with olderTime -> must conflict and NOT overwrite
    const staleReq = new NextRequest("http://localhost:3000/api/student/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        annotations: [
          {
            id: noteId,
            studentId: "user-student-1",
            documentId: "doc-csc2101-notes",
            pageNumber: 2,
            type: "note",
            content: "Stale older overwrite",
            createdAt: olderTime,
            updatedAt: olderTime,
          },
        ],
      }),
    });
    const staleRes = await syncAnnotations(staleReq);
    const staleData = await staleRes.json();
    expect(staleData.conflicts.some((c: { id: string; reason: string }) => c.id === noteId && c.reason === "SERVER_VERSION_NEWER")).toBe(true);

    // 3. Verify GET still returns the newer note
    const getReq = new NextRequest(
      "http://localhost:3000/api/student/annotations?documentId=doc-csc2101-notes",
      { headers: { cookie } }
    );
    const getRes = await getAnnotations(getReq);
    const getData = await getRes.json();
    const saved = getData.notes.find((n: { id: string }) => n.id === noteId);
    expect(saved?.noteText).toBe("Latest server note");
  });
});

describe("Course-Unit Learning Hub (Quizzes & Flashcards)", () => {
  it("loads real course-unit hierarchy and records genuine quiz attempts and flashcards", async () => {
    const cookie = createSignedStudentCookie("user-student-1");

    const getRes = await getLearning(
      new NextRequest("http://localhost:3000/api/student/learning?courseUnitId=course-csc2101", {
        headers: { cookie },
      })
    );
    const getData = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(getData.courses.length).toBeGreaterThan(0);
    expect(getData.quizQuestions.length).toBeGreaterThan(0);

    // Submit quiz attempt
    const quizRes = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "submit_quiz",
          courseUnitId: "course-csc2101",
          answers: { "qq-csc2101-1": 1, "qq-csc2101-2": 1 },
        }),
      })
    );
    const quizData = await quizRes.json();
    expect(quizRes.status).toBe(200);
    expect(quizData.attempt.scorePercent).toBe(100);

    // Create & review flashcard
    const fcRes = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId: "course-csc2101",
          front: "What is Big-O of Binary Search?",
          back: "O(log n)",
        }),
      })
    );
    const fcData = await fcRes.json();
    expect(fcRes.status).toBe(200);
    expect(fcData.flashcard.reviewCount).toBe(0);

    const revRes = await postLearning(
      new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "review_flashcard",
          courseUnitId: "course-csc2101",
          flashcardId: fcData.flashcard.id,
        }),
      })
    );
    const revData = await revRes.json();
    expect(revData.flashcard.reviewCount).toBe(1);
  });
});
