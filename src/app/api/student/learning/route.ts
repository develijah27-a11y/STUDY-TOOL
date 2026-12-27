import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { verifySessionToken } from "@/lib/auth/user-store";
import {
  syncDocumentsFromSupabase,
  syncLearningFromSupabase,
  persistQuizAttemptToSupabase,
  persistFlashcardToSupabase,
  deleteFlashcardFromSupabase,
} from "@/lib/supabase/persistence";

function getVerifiedSessionUser(req: NextRequest) {
  const token = req.cookies.get("somaug_session")?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/**
 * GET /api/student/learning?courseUnitId=...
 * Returns real institution -> programme -> course-unit hierarchy,
 * course-unit documents, practice quiz questions, genuine attempts, flashcards, and real study progress.
 */
export async function GET(req: NextRequest) {
  dbStore.loadCustomDocuments();
  await syncDocumentsFromSupabase();

  const sessionUser = getVerifiedSessionUser(req);
  if (sessionUser?.id) {
    await syncLearningFromSupabase(sessionUser.id);
  }
  const { searchParams } = new URL(req.url);
  const courseUnitId = searchParams.get("courseUnitId") || "";

  const publishedDocs = dbStore.documents.filter((d) => d.status === "published");
  const filteredDocs = courseUnitId
    ? publishedDocs.filter((d) => d.courseUnitId === courseUnitId)
    : publishedDocs;

  const quizQuestions = courseUnitId
    ? dbStore.quizQuestions
        .filter((q) => q.courseUnitId === courseUnitId)
        .map((q) => ({
          id: q.id,
          courseUnitId: q.courseUnitId,
          questionText: q.questionText,
          options: q.options,
          sourceLabel: q.sourceLabel,
        }))
    : [];

  const quizAttempts = sessionUser
    ? dbStore.quizAttempts
        .filter(
          (a) =>
            a.studentId === sessionUser.id &&
            (!courseUnitId || a.courseUnitId === courseUnitId)
        )
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    : [];

  const flashcards = sessionUser
    ? dbStore.flashcards
        .filter(
          (f) =>
            f.studentId === sessionUser.id &&
            (!courseUnitId || f.courseUnitId === courseUnitId)
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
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
    quizQuestions,
    quizAttempts,
    flashcards,
    readingProgress,
  });
}

/**
 * POST /api/student/learning
 * Records genuine quiz attempts and manages student flashcards per course unit.
 */
export async function POST(req: NextRequest) {
  const sessionUser = getVerifiedSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { action, courseUnitId } = body || {};

    if (!courseUnitId) {
      return NextResponse.json({ error: "courseUnitId is required" }, { status: 400 });
    }

    const now = new Date().toISOString();

    if (action === "submit_quiz") {
      const submittedAnswers: Record<string, number> = body.answers || {};
      const unitQuestions = dbStore.quizQuestions.filter((q) => q.courseUnitId === courseUnitId);
      if (unitQuestions.length === 0) {
        return NextResponse.json({ error: "No quiz questions available for this course unit" }, { status: 404 });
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

      return NextResponse.json({
        success: true,
        attempt,
        gradedAnswers,
      });
    }

    if (action === "create_flashcard") {
      const front = String(body.front || "").trim();
      const back = String(body.back || "").trim();
      if (!front || !back) {
        return NextResponse.json({ error: "Both front and back text are required" }, { status: 400 });
      }
      const card = {
        id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: sessionUser.id,
        courseUnitId,
        front,
        back,
        reviewCount: 0,
        createdAt: now,
      };
      dbStore.flashcards.unshift(card);
      await persistFlashcardToSupabase(card);
      return NextResponse.json({ success: true, flashcard: card });
    }

    if (action === "review_flashcard") {
      const flashcardId = String(body.flashcardId || "");
      const card = dbStore.flashcards.find(
        (f) => f.id === flashcardId && f.studentId === sessionUser.id
      );
      if (!card) {
        return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
      }
      card.reviewCount += 1;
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

    return NextResponse.json({ error: "Unknown learning action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Learning request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
