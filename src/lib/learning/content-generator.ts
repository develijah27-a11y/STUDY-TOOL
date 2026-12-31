import { extractPdfMetadataAndPages } from "@/lib/documents/pdf-extractor";
import { getStorageAdapter } from "@/lib/storage/storage-adapter";
import {
  Document,
  FlashcardItem,
  MockExamSession,
  QuizAttempt,
  QuizQuestion,
  WeakTopicInsight,
} from "@/types/domain";

interface ExtractedConcept {
  term: string;
  definition: string;
  topic: string;
  pageNumber: number;
}

/**
 * Extracts grounded concepts & definitions strictly from readable PDF text.
 * Never fabricates content when a PDF is scanned or lacks extractable text.
 */
export async function extractConceptsFromDocument(doc: Document): Promise<{
  extractable: boolean;
  reason?: string;
  concepts: ExtractedConcept[];
  topics: string[];
}> {
  if (!doc.storageKey || !doc.storageKey.startsWith("docs/")) {
    return {
      extractable: false,
      reason: "This material does not have a downloadable PDF file attached for text extraction.",
      concepts: [],
      topics: doc.topics || [],
    };
  }

  let pdfBuffer: Buffer;
  try {
    pdfBuffer = await getStorageAdapter().getDocumentBuffer(doc.storageKey);
  } catch {
    return {
      extractable: false,
      reason: "Could not access the source PDF file from storage.",
      concepts: [],
      topics: doc.topics || [],
    };
  }

  const parsed = await extractPdfMetadataAndPages(pdfBuffer);
  if (!parsed || parsed.pages.length === 0) {
    return {
      extractable: false,
      reason: "This PDF appears to be scanned or image-only with no extractable text.",
      concepts: [],
      topics: doc.topics || [],
    };
  }

  const combinedText = parsed.pages.join("\n").trim();
  if (combinedText.length < 120) {
    return {
      extractable: false,
      reason: "This document does not contain enough readable text to generate grounded study items.",
      concepts: [],
      topics: doc.topics || [],
    };
  }

  const concepts: ExtractedConcept[] = [];
  const topicSet = new Set<string>(doc.topics || []);
  const seenTerms = new Set<string>();

  const defPattern = /^([A-Z][A-Za-z0-9\s\-/()]{2,60}?)\s+(?:is defined as|refers to|means|is a|is an|is the|are)\s+(.{18,260}?)(?:[.;]|$)/;
  const colonPattern = /^(?:[\u2022\-*]|\d+\.)?\s*([A-Z][A-Za-z0-9\s\-/()]{2,55}?)\s*[:\-–]\s+(.{18,260}?)(?:[.;]|$)/;

  parsed.pages.forEach((pageText, idx) => {
    const pageNumber = idx + 1;
    const lines = pageText
      .split(/\r?\n|(?<=\.)\s+/)
      .map((l) => l.replace(/^[\s\u2022\-*]+/, "").trim())
      .filter((l) => l.length >= 22);

    for (const line of lines) {
      const m1 = line.match(defPattern);
      const m2 = !m1 ? line.match(colonPattern) : null;
      const match = m1 || m2;
      if (match) {
        const term = match[1].trim();
        const definition = match[2].trim();
        const norm = term.toLowerCase();
        if (!seenTerms.has(norm) && term.split(" ").length <= 8 && definition.length >= 18) {
          seenTerms.add(norm);
          const topic = (doc.topics && doc.topics[0]) || doc.title;
          topicSet.add(topic);
          concepts.push({ term, definition, topic, pageNumber });
        }
      }
    }
  });

  if (concepts.length < 2) {
    return {
      extractable: false,
      reason: "The PDF text could be read, but did not contain enough structured definitions or concepts to validate accurate questions.",
      concepts,
      topics: Array.from(topicSet),
    };
  }

  return {
    extractable: true,
    concepts: concepts.slice(0, 24),
    topics: Array.from(topicSet),
  };
}

export function buildGroundedFlashcards(params: {
  studentId: string;
  doc: Document;
  concepts: ExtractedConcept[];
  count?: number;
}): FlashcardItem[] {
  const { studentId, doc, concepts, count = 8 } = params;
  const now = new Date().toISOString();
  return concepts.slice(0, count).map((c, idx) => ({
    id: `fc-gen-${doc.id}-${Date.now()}-${idx}`,
    studentId,
    courseUnitId: doc.courseUnitId,
    documentId: doc.id,
    topic: c.topic,
    front: `Explain: ${c.term}`,
    back: `${c.definition} (Source: ${doc.title}, Page ${c.pageNumber})`,
    masteryStatus: "need_revision",
    reviewCount: 0,
    isGenerated: true,
    createdAt: now,
  }));
}

export function buildGroundedQuizQuestions(params: {
  doc: Document;
  concepts: ExtractedConcept[];
  difficulty?: "easy" | "medium" | "difficult";
  count?: number;
}): QuizQuestion[] {
  const { doc, concepts, difficulty = "medium", count = 5 } = params;
  if (concepts.length < 2) return [];
  const now = new Date().toISOString();
  const questions: QuizQuestion[] = [];

  for (let i = 0; i < Math.min(count, concepts.length); i++) {
    const target = concepts[i];
    const distractors = concepts
      .filter((_, j) => j !== i)
      .slice(0, 3)
      .map((d) => d.definition);

    while (distractors.length < 3) {
      distractors.push(`An unrelated concept not stated on Page ${target.pageNumber}`);
    }

    const options = [target.definition, ...distractors];
    const shift = i % options.length;
    const rotated = [...options.slice(shift), ...options.slice(0, shift)];
    const correctOptionIndex = rotated.indexOf(target.definition);

    questions.push({
      id: `qq-gen-${doc.id}-${Date.now()}-${i}`,
      courseUnitId: doc.courseUnitId,
      documentId: doc.id,
      topic: target.topic,
      difficulty,
      questionText: `According to "${doc.title}" (Page ${target.pageNumber}), which statement accurately describes "${target.term}"?`,
      options: rotated,
      correctOptionIndex,
      explanation: `Source (${doc.title}, Page ${target.pageNumber}): ${target.term} — ${target.definition}`,
      sourceLabel: "ai_grounded",
      isGenerated: true,
      reportedCount: 0,
      createdAt: now,
    });
  }

  return questions;
}

/**
 * Computes weak topics strictly from actual recorded quiz & mock exam answers.
 * Never labels a topic as weak without sufficient assessment data (>= 2 answered questions).
 */
export function computeWeakTopics(params: {
  studentId: string;
  courseUnitId?: string;
  questions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
  mockExams: MockExamSession[];
}): WeakTopicInsight[] {
  const questionById = new Map(params.questions.map((q) => [q.id, q]));
  const stats = new Map<string, { attempts: number; correct: number }>();

  const recordAnswer = (questionId: string, isCorrect: boolean) => {
    const q = questionById.get(questionId);
    if (!q) return;
    if (params.courseUnitId && q.courseUnitId !== params.courseUnitId) return;
    const topic = q.topic || "General Course Unit";
    const cur = stats.get(topic) || { attempts: 0, correct: 0 };
    cur.attempts += 1;
    if (isCorrect) cur.correct += 1;
    stats.set(topic, cur);
  };

  for (const attempt of params.quizAttempts) {
    if (attempt.studentId !== params.studentId) continue;
    for (const ans of attempt.answers || []) {
      recordAnswer(ans.questionId, ans.isCorrect);
    }
  }

  for (const exam of params.mockExams) {
    if (exam.studentId !== params.studentId || exam.status !== "submitted") continue;
    for (const qId of exam.questionIds || []) {
      const q = questionById.get(qId);
      if (!q) continue;
      const chosen = exam.answers?.[qId];
      recordAnswer(qId, typeof chosen === "number" && chosen === q.correctOptionIndex);
    }
  }

  return Array.from(stats.entries())
    .map(([topic, s]) => {
      const accuracyPercent = s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : 0;
      const isWeak = s.attempts >= 2 && accuracyPercent < 60;
      return {
        topic,
        attempts: s.attempts,
        correct: s.correct,
        accuracyPercent,
        isWeak,
      };
    })
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
}
