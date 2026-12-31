import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import {
  syncDocumentsFromSupabase,
  syncLearningFromSupabase,
  syncWalletAndEntitlementsFromSupabase,
  persistQuizAttemptToSupabase,
  persistFlashcardToSupabase,
  deleteFlashcardFromSupabase,
  persistMockExamToSupabase,
  persistQuestionReportToSupabase,
} from "@/lib/supabase/persistence";
import {
  buildGroundedFlashcards,
  buildGroundedQuizQuestions,
  computeWeakTopics,
  extractConceptsFromDocument,
} from "@/lib/learning/content-generator";
import { MockExamSession } from "@/types/domain";

function isDocumentAccessibleToStudent(studentId: string | undefined, docId: string): boolean {
  const doc = dbStore.documents.find((d) => d.id === docId && d.status === "published");
  if (!doc) return false;
  if (doc.priceUGX === 0 || doc.isFree) return true;
  if (!studentId) return false;
  const hasEntitlement = dbStore.entitlements.some(
    (e) => e.studentId === studentId && e.documentId === docId && e.isActive
  );
  if (hasEntitlement) return true;
  const lec = dbStore.lecturerProfiles.find((l) => l.userId === studentId);
  return Boolean(lec && lec.id === doc.lecturerId);
}

function sanitizeQuestion(q: (typeof dbStore.quizQuestions)[number]) {
  return {
    id: q.id,
    courseUnitId: q.courseUnitId,
    documentId: q.documentId,
    topic: q.topic || "General",
    difficulty: q.difficulty || "medium",
    questionText: q.questionText,
    options: q.options,
    sourceLabel: q.sourceLabel,
    isGenerated: Boolean(q.isGenerated),
  };
}

function gradeMockExamSession(exam: MockExamSession) {
  const now = new Date().toISOString();
  const questions = exam.questionIds
    .map((id) => dbStore.quizQuestions.find((q) => q.id === id))
    .filter((q): q is NonNullable<typeof q> => Boolean(q));

  const gradedAnswers = questions.map((q) => {
    const selectedOptionIndex =
      typeof exam.answers[q.id] === "number" ? exam.answers[q.id] : -1;
    const isCorrect = selectedOptionIndex === q.correctOptionIndex;
    return {
      questionId: q.id,
      questionText: q.questionText,
      options: q.options,
      selectedOptionIndex,
      correctOptionIndex: q.correctOptionIndex,
      isCorrect,
      explanation: q.explanation,
      topic: q.topic || "General",
      sourceLabel: q.sourceLabel,
    };
  });

  const correctCount = gradedAnswers.filter((g) => g.isCorrect).length;
  const totalQuestions = questions.length;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const topicBuckets = new Map<string, { total: number; correct: number }>();
  for (const g of gradedAnswers) {
    const b = topicBuckets.get(g.topic) || { total: 0, correct: 0 };
    b.total += 1;
    if (g.isCorrect) b.correct += 1;
    topicBuckets.set(g.topic, b);
  }
  const weakTopics = Array.from(topicBuckets.entries())
    .filter(([, b]) => b.total >= 1 && b.correct / b.total < 0.6)
    .map(([topic]) => topic);

  exam.status = "submitted";
  exam.correctCount = correctCount;
  exam.totalQuestions = totalQuestions;
  exam.scorePercent = scorePercent;
  exam.weakTopics = weakTopics;
  exam.submittedAt = now;

  return { gradedAnswers, exam };
}

/**
 * GET /api/student/learning?courseUnitId=...
 */
export async function GET(req: NextRequest) {
  dbStore.loadCustomDocuments();
  await syncDocumentsFromSupabase();

  const sessionUser = await getAuthenticatedRequestUser(req);
  if (sessionUser?.id) {
    await Promise.all([
      syncLearningFromSupabase(sessionUser.id),
      syncWalletAndEntitlementsFromSupabase(sessionUser.id, "student"),
    ]);
  }

  const { searchParams } = new URL(req.url);
  const courseUnitId = searchParams.get("courseUnitId") || "";
  const topicFilter = searchParams.get("topic") || "";
  const difficultyFilter = searchParams.get("difficulty") || "";

  const publishedDocs = dbStore.documents.filter((d) => d.status === "published");
  const filteredDocs = courseUnitId
    ? publishedDocs.filter((d) => d.courseUnitId === courseUnitId)
    : publishedDocs;

  const accessibleDocuments = filteredDocs.filter((d) =>
    isDocumentAccessibleToStudent(sessionUser?.id, d.id)
  );

  let unitQuestions = courseUnitId
    ? dbStore.quizQuestions.filter((q) => q.courseUnitId === courseUnitId)
    : dbStore.quizQuestions;

  if (topicFilter && topicFilter !== "all") {
    unitQuestions = unitQuestions.filter((q) => (q.topic || "General") === topicFilter);
  }
  if (difficultyFilter && difficultyFilter !== "all") {
    unitQuestions = unitQuestions.filter((q) => (q.difficulty || "medium") === difficultyFilter);
  }

  const quizAttempts = sessionUser
    ? dbStore.quizAttempts
        .filter(
          (a) =>
            a.studentId === sessionUser.id &&
            (!courseUnitId || a.courseUnitId === courseUnitId)
        )
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    : [];

  // Prioritize cards marked need_revision first
  const flashcards = sessionUser
    ? dbStore.flashcards
        .filter(
          (f) =>
            f.studentId === sessionUser.id &&
            (!courseUnitId || f.courseUnitId === courseUnitId)
        )
        .sort((a, b) => {
          const aNeed = a.masteryStatus === "need_revision" ? 0 : 1;
          const bNeed = b.masteryStatus === "need_revision" ? 0 : 1;
          if (aNeed !== bNeed) return aNeed - bNeed;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
    : [];

  // Auto-submit expired in-progress mock exams safely
  const mockExams = sessionUser
    ? dbStore.mockExams
        .filter(
          (e) =>
            e.studentId === sessionUser.id &&
            (!courseUnitId || e.courseUnitId === courseUnitId)
        )
        .map((e) => {
          if (e.status === "in_progress" && Date.now() >= new Date(e.expiresAt).getTime()) {
            gradeMockExamSession(e);
            persistMockExamToSupabase(e).catch(() => {});
          }
          // Never expose answer keys inside GET; post-submit review fetches graded details via submit_mock_exam or dedicated review
          return e;
        })
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    : [];

  const weakTopics = sessionUser
    ? computeWeakTopics({
        studentId: sessionUser.id,
        courseUnitId: courseUnitId || undefined,
        questions: dbStore.quizQuestions,
        quizAttempts: dbStore.quizAttempts,
        mockExams: dbStore.mockExams,
      })
    : [];

  const readingProgress = sessionUser
    ? dbStore.readingProgress.filter((rp) => rp.studentId === sessionUser.id)
    : [];

  return NextResponse.json({
    success: true,
    institutions: dbStore.institutions.filter((i) => i.accreditationStatus !== "revoked_transitioning"),
    programmes: dbStore.programmes,
    courses: dbStore.courses,
    documents: filteredDocs,
    accessibleDocuments,
    quizQuestions: unitQuestions.map(sanitizeQuestion),
    quizAttempts,
    flashcards,
    mockExams,
    weakTopics,
    readingProgress,
  });
}

/**
 * POST /api/student/learning
 */
export async function POST(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  dbStore.loadCustomDocuments();
  await syncDocumentsFromSupabase();
  await syncWalletAndEntitlementsFromSupabase(sessionUser.id, "student");

  try {
    const body = await req.json();
    const { action, courseUnitId } = body || {};
    const now = new Date().toISOString();

    if (action === "generate_from_material") {
      const documentId = String(body.documentId || "");
      const mode = body.mode === "quiz" ? "quiz" : "flashcards";
      const difficulty = (["easy", "medium", "difficult"].includes(body.difficulty)
        ? body.difficulty
        : "medium") as "easy" | "medium" | "difficult";
      const count = Math.max(2, Math.min(12, Number(body.count || 6)));

      if (!documentId || !isDocumentAccessibleToStudent(sessionUser.id, documentId)) {
        return NextResponse.json(
          { error: "Access denied or material not found. Purchase/unlock the material first." },
          { status: 403 }
        );
      }

      const doc = dbStore.documents.find((d) => d.id === documentId)!;
      const extraction = await extractConceptsFromDocument(doc);
      if (!extraction.extractable) {
        return NextResponse.json(
          {
            error:
              extraction.reason ||
              "This PDF does not contain sufficient extractable text to generate study items.",
          },
          { status: 422 }
        );
      }

      if (mode === "flashcards") {
        const existingFronts = new Set(
          dbStore.flashcards
            .filter((f) => f.studentId === sessionUser.id && f.courseUnitId === doc.courseUnitId)
            .map((f) => f.front.trim().toLowerCase())
        );
        const cards = buildGroundedFlashcards({
          studentId: sessionUser.id,
          doc,
          concepts: extraction.concepts,
          count,
        }).filter((c) => !existingFronts.has(c.front.trim().toLowerCase()));

        if (cards.length === 0) {
          return NextResponse.json(
            { error: "All extractable flashcards from this PDF are already in your deck." },
            { status: 409 }
          );
        }

        for (const card of cards) {
          dbStore.flashcards.unshift(card);
          await persistFlashcardToSupabase(card);
        }
        return NextResponse.json({ success: true, mode, flashcards: cards });
      }

      const questions = buildGroundedQuizQuestions({
        doc,
        concepts: extraction.concepts,
        difficulty,
        count,
      });
      for (const q of questions) {
        dbStore.quizQuestions.unshift(q);
      }
      return NextResponse.json({
        success: true,
        mode,
        questions: questions.map(sanitizeQuestion),
      });
    }

    if (action === "start_mock_exam") {
      if (!courseUnitId) {
        return NextResponse.json({ error: "courseUnitId is required" }, { status: 400 });
      }
      const durationMinutes = Math.max(5, Math.min(180, Number(body.durationMinutes || 20)));
      const questionCount = Math.max(1, Math.min(40, Number(body.questionCount || 10)));
      const topics: string[] = Array.isArray(body.topics) ? body.topics : [];

      let pool = dbStore.quizQuestions.filter((q) => q.courseUnitId === courseUnitId);
      if (topics.length > 0) {
        pool = pool.filter((q) => topics.includes(q.topic || "General"));
      }
      if (pool.length === 0) {
        return NextResponse.json(
          { error: "No questions available for the selected course unit and topics yet." },
          { status: 404 }
        );
      }

      const selected = pool.slice(0, questionCount);
      const startedAtMs = Date.now();
      const expiresAtMs = startedAtMs + durationMinutes * 60 * 1000;

      const exam: MockExamSession = {
        id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: sessionUser.id,
        courseUnitId,
        topics,
        durationMinutes,
        questionIds: selected.map((q) => q.id),
        answers: {},
        flaggedQuestionIds: [],
        status: "in_progress",
        isSimulated: true,
        totalQuestions: selected.length,
        correctCount: 0,
        scorePercent: 0,
        weakTopics: [],
        startedAt: new Date(startedAtMs).toISOString(),
        expiresAt: new Date(expiresAtMs).toISOString(),
      };

      dbStore.mockExams.unshift(exam);
      await persistMockExamToSupabase(exam);

      return NextResponse.json({
        success: true,
        exam,
        questions: selected.map(sanitizeQuestion),
      });
    }

    if (action === "save_mock_exam_progress") {
      const examId = String(body.examId || "");
      const exam = dbStore.mockExams.find(
        (e) => e.id === examId && e.studentId === sessionUser.id
      );
      if (!exam) {
        return NextResponse.json({ error: "Examination session not found" }, { status: 404 });
      }
      if (exam.status !== "in_progress") {
        return NextResponse.json({ error: "Examination is already submitted" }, { status: 409 });
      }
      if (body.answers && typeof body.answers === "object") {
        exam.answers = { ...exam.answers, ...body.answers };
      }
      if (Array.isArray(body.flaggedQuestionIds)) {
        exam.flaggedQuestionIds = body.flaggedQuestionIds.map(String);
      }
      await persistMockExamToSupabase(exam);
      return NextResponse.json({ success: true, exam });
    }

    if (action === "submit_mock_exam") {
      const examId = String(body.examId || "");
      const exam = dbStore.mockExams.find(
        (e) => e.id === examId && e.studentId === sessionUser.id
      );
      if (!exam) {
        return NextResponse.json({ error: "Examination session not found" }, { status: 404 });
      }

      // Duplicate submission protection: return existing graded outcome idempotently
      if (exam.status === "submitted") {
        const { gradedAnswers } = gradeMockExamSession(exam);
        return NextResponse.json({
          success: true,
          alreadySubmitted: true,
          exam,
          gradedAnswers,
        });
      }

      if (body.answers && typeof body.answers === "object") {
        exam.answers = { ...exam.answers, ...body.answers };
      }
      const { gradedAnswers } = gradeMockExamSession(exam);
      await persistMockExamToSupabase(exam);

      return NextResponse.json({
        success: true,
        alreadySubmitted: false,
        exam,
        gradedAnswers,
      });
    }

    if (action === "report_question") {
      const questionId = String(body.questionId || "");
      const reason = String(body.reason || "").trim();
      if (!questionId || !reason) {
        return NextResponse.json({ error: "questionId and reason are required" }, { status: 400 });
      }
      const q = dbStore.quizQuestions.find((item) => item.id === questionId);
      if (q) {
        q.reportedCount = (q.reportedCount || 0) + 1;
      }
      const report = {
        id: `qrep-${Date.now()}`,
        studentId: sessionUser.id,
        questionId,
        reason,
        createdAt: now,
      };
      dbStore.questionReports.unshift(report);
      await persistQuestionReportToSupabase(report);
      return NextResponse.json({ success: true, report });
    }

    if (action === "edit_flashcard") {
      const flashcardId = String(body.flashcardId || "");
      const front = String(body.front || "").trim();
      const back = String(body.back || "").trim();
      if (!flashcardId || !front || !back) {
        return NextResponse.json({ error: "flashcardId, front, and back are required" }, { status: 400 });
      }
      const card = dbStore.flashcards.find(
        (f) => f.id === flashcardId && f.studentId === sessionUser.id
      );
      if (!card) {
        return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
      }
      card.front = front;
      card.back = back;
      if (body.topic !== undefined) card.topic = String(body.topic).trim() || undefined;
      await persistFlashcardToSupabase(card);
      return NextResponse.json({ success: true, flashcard: card });
    }

    if (action === "review_flashcard") {
      const flashcardId = String(body.flashcardId || "");
      const outcome = body.outcome === "known" ? "known" : "need_revision";
      const card = dbStore.flashcards.find(
        (f) => f.id === flashcardId && f.studentId === sessionUser.id
      );
      if (!card) {
        return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
      }
      card.reviewCount += 1;
      card.masteryStatus = outcome;
      card.lastReviewedAt = now;
      await persistFlashcardToSupabase(card);
      return NextResponse.json({ success: true, flashcard: card });
    }

    if (action === "delete_flashcard") {
      const flashcardId = String(body.flashcardId || "");
      dbStore.flashcards = dbStore.flashcards.filter(
        (f) => !(f.id === flashcardId && f.studentId === sessionUser.id)
      );
      await deleteFlashcardFromSupabase(sessionUser.id, flashcardId);
      return NextResponse.json({ success: true });
    }

    if (!courseUnitId) {
      return NextResponse.json({ error: "courseUnitId is required" }, { status: 400 });
    }

    if (action === "submit_quiz") {
      const submittedAnswers: Record<string, number> = body.answers || {};
      const questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds : [];
      const effectiveIds = questionIds.length > 0 ? questionIds : Object.keys(submittedAnswers);
      const unitQuestions =
        effectiveIds.length > 0
          ? dbStore.quizQuestions.filter(
              (q) => q.courseUnitId === courseUnitId && effectiveIds.includes(q.id)
            )
          : dbStore.quizQuestions.filter((q) => q.courseUnitId === courseUnitId);

      if (unitQuestions.length === 0) {
        return NextResponse.json(
          { error: "No quiz questions available for this course unit" },
          { status: 404 }
        );
      }

      const gradedAnswers = unitQuestions.map((q) => {
        const selectedOptionIndex =
          typeof submittedAnswers[q.id] === "number" ? submittedAnswers[q.id] : -1;
        const isCorrect = selectedOptionIndex === q.correctOptionIndex;
        return {
          questionId: q.id,
          selectedOptionIndex,
          isCorrect,
          correctOptionIndex: q.correctOptionIndex,
          explanation: q.explanation,
          sourceLabel: q.sourceLabel,
          topic: q.topic || "General",
        };
      });

      const correctCount = gradedAnswers.filter((a) => a.isCorrect).length;
      const totalQuestions = unitQuestions.length;
      const scorePercent = Math.round((correctCount / totalQuestions) * 100);

      const attempt = {
        id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: sessionUser.id,
        courseUnitId,
        totalQuestions,
        correctCount,
        scorePercent,
        answers: gradedAnswers.map(({ questionId, selectedOptionIndex, isCorrect }) => ({
          questionId,
          selectedOptionIndex,
          isCorrect,
        })),
        completedAt: now,
      };
      dbStore.quizAttempts.unshift(attempt);
      await persistQuizAttemptToSupabase(attempt);

      const weakTopics = computeWeakTopics({
        studentId: sessionUser.id,
        courseUnitId,
        questions: dbStore.quizQuestions,
        quizAttempts: dbStore.quizAttempts,
        mockExams: dbStore.mockExams,
      });

      return NextResponse.json({
        success: true,
        attempt,
        gradedAnswers,
        weakTopics,
      });
    }

    if (action === "create_flashcard") {
      const front = String(body.front || "").trim();
      const back = String(body.back || "").trim();
      if (!front || !back) {
        return NextResponse.json({ error: "Both front and back text are required" }, { status: 400 });
      }
      const normalizedFront = front.toLowerCase();
      const duplicate = dbStore.flashcards.find(
        (f) =>
          f.studentId === sessionUser.id &&
          f.courseUnitId === courseUnitId &&
          f.front.trim().toLowerCase() === normalizedFront
      );
      if (duplicate) {
        return NextResponse.json(
          { error: "A flashcard with this exact prompt already exists in this course unit." },
          { status: 409 }
        );
      }
      const card = {
        id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: sessionUser.id,
        courseUnitId,
        documentId: body.documentId ? String(body.documentId) : undefined,
        topic: body.topic ? String(body.topic) : undefined,
        front,
        back,
        masteryStatus: "need_revision" as const,
        reviewCount: 0,
        createdAt: now,
      };
      dbStore.flashcards.unshift(card);
      await persistFlashcardToSupabase(card);
      return NextResponse.json({ success: true, flashcard: card });
    }

    return NextResponse.json({ error: "Unknown learning action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Learning request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
