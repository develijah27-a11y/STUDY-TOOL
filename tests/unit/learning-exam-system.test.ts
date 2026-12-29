import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { computeWeakTopics } from "@/lib/learning/content-generator";
import { POST as postLearning } from "@/app/api/student/learning/route";

function createStudentCookie(userId = "user-student-test-exam"): string {
  const token = createSessionToken({
    id: userId,
    role: "student",
    email: `${userId}@students.mak.ac.ug`,
    fullName: "Test Student",
    passwordHash: "test",
    createdAt: new Date().toISOString(),
  });
  return `somaug_session=${token}`;
}

describe("Student Learning, Flashcards, Mock Exams & Weak-Topic Detection", () => {
  it("runs a full timed mock exam lifecycle with answer-key isolation and duplicate-submit protection", async () => {
    const studentId = "user-student-mock-1";
    const cookie = createStudentCookie(studentId);
    const courseUnitId = "course-csc2101";

    // Ensure at least 2 questions exist in dbStore for this course unit
    const unitQuestions = dbStore.quizQuestions.filter((q) => q.courseUnitId === courseUnitId);
    expect(unitQuestions.length).toBeGreaterThanOrEqual(2);

    // 1. Start mock exam -> must NOT expose correctOptionIndex or explanation
    const startReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "start_mock_exam",
        courseUnitId,
        durationMinutes: 15,
        questionCount: 2,
      }),
    });
    const startRes = await postLearning(startReq);
    const startData = await startRes.json();
    expect(startRes.status).toBe(200);
    expect(startData.exam.isSimulated).toBe(true);
    expect(startData.exam.status).toBe("in_progress");
    expect(startData.questions.length).toBe(2);
    for (const q of startData.questions) {
      expect(q.correctOptionIndex).toBeUndefined();
      expect(q.explanation).toBeUndefined();
    }

    const q0 = startData.questions[0];
    const q1 = startData.questions[1];
    const realQ0 = dbStore.quizQuestions.find((q) => q.id === q0.id)!;
    const realQ1 = dbStore.quizQuestions.find((q) => q.id === q1.id)!;
    const wrongIdx1 = (realQ1.correctOptionIndex + 1) % realQ1.options.length;

    // 2. Save progress & flag a question
    const saveReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "save_mock_exam_progress",
        examId: startData.exam.id,
        answers: { [q0.id]: realQ0.correctOptionIndex },
        flaggedQuestionIds: [q1.id],
      }),
    });
    const saveRes = await postLearning(saveReq);
    const saveData = await saveRes.json();
    expect(saveRes.status).toBe(200);
    expect(saveData.exam.flaggedQuestionIds).toContain(q1.id);

    // 3. Submit mock exam
    const submitReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "submit_mock_exam",
        examId: startData.exam.id,
        answers: {
          [q0.id]: realQ0.correctOptionIndex,
          [q1.id]: wrongIdx1,
        },
      }),
    });
    const submitRes = await postLearning(submitReq);
    const submitData = await submitRes.json();
    expect(submitRes.status).toBe(200);
    expect(submitData.alreadySubmitted).toBe(false);
    expect(submitData.exam.status).toBe("submitted");
    expect(submitData.exam.correctCount).toBe(1);
    expect(submitData.exam.totalQuestions).toBe(2);
    expect(submitData.exam.scorePercent).toBe(50);

    // 4. Duplicate submission -> idempotent return with alreadySubmitted: true
    const dupReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "submit_mock_exam",
        examId: startData.exam.id,
        answers: {
          [q0.id]: realQ0.correctOptionIndex,
          [q1.id]: realQ1.correctOptionIndex,
        },
      }),
    });
    const dupRes = await postLearning(dupReq);
    const dupData = await dupRes.json();
    expect(dupRes.status).toBe(200);
    expect(dupData.alreadySubmitted).toBe(true);
    expect(dupData.exam.correctCount).toBe(1);
  });

  it("tracks flashcard mastery status (need_revision vs known)", async () => {
    const studentId = "user-student-fc-1";
    const cookie = createStudentCookie(studentId);

    const createReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "create_flashcard",
        courseUnitId: "course-csc2101",
        front: "What is Big-O notation?",
        back: "Asymptotic upper bound on algorithm time or space complexity.",
      }),
    });
    const createRes = await postLearning(createReq);
    const createData = await createRes.json();
    expect(createRes.status).toBe(200);
    expect(createData.flashcard.masteryStatus).toBe("need_revision");

    const reviewReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "review_flashcard",
        flashcardId: createData.flashcard.id,
        outcome: "known",
      }),
    });
    const reviewRes = await postLearning(reviewReq);
    const reviewData = await reviewRes.json();
    expect(reviewRes.status).toBe(200);
    expect(reviewData.flashcard.masteryStatus).toBe("known");
    expect(reviewData.flashcard.reviewCount).toBe(1);
  });

  it("rejects unpurchased documents (403) and never fabricates questions for unextractable PDFs (422)", async () => {
    const studentId = "user-student-unentitled-999";
    const cookie = createStudentCookie(studentId);

    const paidDoc = dbStore.documents.find((d) => d.status === "published" && d.priceUGX > 0);
    if (paidDoc) {
      const deniedReq = new NextRequest("http://localhost:3000/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          action: "generate_from_material",
          documentId: paidDoc.id,
          mode: "quiz",
        }),
      });
      const deniedRes = await postLearning(deniedReq);
      expect(deniedRes.status).toBe(403);
    }

    // Add a free published doc without a real PDF storage key -> must return 422, not fabricate
    const unextractableDocId = `doc-scanned-${Date.now()}`;
    dbStore.documents.unshift({
      id: unextractableDocId,
      lecturerId: "lec-1",
      institutionId: "inst-mak",
      programmeId: "prog-bscs",
      courseUnitId: "course-csc2101",
      title: "Scanned Lecture Notes",
      description: "Scanned PDF",
      documentType: "lecture_notes",
      priceUGX: 0,
      isFree: true,
      allowPrinting: false,
      pageCount: 10,
      fileSizeBytes: 1024,
      currentVersion: 1,
      status: "published",
      topics: ["Algorithms"],
      allowedPreviewPages: [1, 2],
      storageKey: "missing/scanned.pdf",
      checksumSha256: "test-checksum",
      viewsCount: 0,
      salesCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const scanReq = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "generate_from_material",
        documentId: unextractableDocId,
        mode: "flashcards",
      }),
    });
    const scanRes = await postLearning(scanReq);
    expect(scanRes.status).toBe(422);
  });

  it("only marks weak topics when attempts >= 2 and accuracy < 60%", () => {
    const questions = [
      {
        id: "q-wt-1",
        courseUnitId: "crs-1",
        topic: "Recursion",
        difficulty: "medium" as const,
        questionText: "Q1",
        options: ["A", "B"],
        correctOptionIndex: 0,
        explanation: "Exp",
        sourceLabel: "lecturer_verified" as const,
        createdAt: new Date().toISOString(),
      },
      {
        id: "q-wt-2",
        courseUnitId: "crs-1",
        topic: "Dynamic Programming",
        difficulty: "hard" as unknown as "difficult",
        questionText: "Q2",
        options: ["A", "B"],
        correctOptionIndex: 0,
        explanation: "Exp",
        sourceLabel: "lecturer_verified" as const,
        createdAt: new Date().toISOString(),
      },
    ];

    const insights = computeWeakTopics({
      studentId: "stu-wt",
      questions,
      quizAttempts: [
        {
          id: "att-1",
          studentId: "stu-wt",
          courseUnitId: "crs-1",
          totalQuestions: 2,
          correctCount: 0,
          scorePercent: 0,
          answers: [
            // Only 1 attempt on Recursion -> must NOT be labeled weak
            { questionId: "q-wt-1", selectedOptionIndex: 1, isCorrect: false },
            // 1st wrong attempt on DP
            { questionId: "q-wt-2", selectedOptionIndex: 1, isCorrect: false },
          ],
          completedAt: new Date().toISOString(),
        },
        {
          id: "att-2",
          studentId: "stu-wt",
          courseUnitId: "crs-1",
          totalQuestions: 1,
          correctCount: 0,
          scorePercent: 0,
          answers: [
            // 2nd wrong attempt on DP -> 0% over 2 attempts => isWeak: true
            { questionId: "q-wt-2", selectedOptionIndex: 1, isCorrect: false },
          ],
          completedAt: new Date().toISOString(),
        },
      ],
      mockExams: [],
    });

    const recursion = insights.find((i) => i.topic === "Recursion");
    const dp = insights.find((i) => i.topic === "Dynamic Programming");
    expect(recursion?.isWeak).toBe(false);
    expect(dp?.isWeak).toBe(true);
    expect(dp?.accuracyPercent).toBe(0);
  });

  it("records question reports cleanly", async () => {
    const cookie = createStudentCookie("user-student-rep-1");
    const targetQ = dbStore.quizQuestions[0];
    const beforeCount = targetQ.reportedCount || 0;

    const req = new NextRequest("http://localhost:3000/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "report_question",
        questionId: targetQ.id,
        reason: "Option B appears ambiguous.",
      }),
    });
    const res = await postLearning(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(targetQ.reportedCount).toBe(beforeCount + 1);
  });
});
