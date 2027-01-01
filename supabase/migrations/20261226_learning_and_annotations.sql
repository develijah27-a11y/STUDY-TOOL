-- ==============================================================================
-- SomaUG Academic — Practice Quizzes, Flashcards & Synced Annotations Migration
-- Safe to re-run (idempotent).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS quiz_questions (
    id TEXT PRIMARY KEY,
    course_unit_id TEXT NOT NULL,
    question_text TEXT NOT NULL, 
    options JSONB NOT NULL,
    correct_option_index INTEGER NOT NULL,
    explanation TEXT,
    source_label TEXT NOT NULL DEFAULT 'practice_bank',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    course_unit_id TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    score_percent INTEGER NOT NULL,
    answers JSONB NOT NULL,
    completed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flashcards (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    course_unit_id TEXT NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    review_count INTEGER NOT NULL DEFAULT 0,
    last_reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS synced_annotations (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    document_id TEXT NOT NULL,
    page_number INTEGER NOT NULL DEFAULT 1,
    annotation_type TEXT NOT NULL,
    content TEXT,
    color TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_course ON quiz_questions(course_unit_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student ON quiz_attempts(student_id, course_unit_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_student ON flashcards(student_id, course_unit_id);
CREATE INDEX IF NOT EXISTS idx_synced_annotations_lookup ON synced_annotations(student_id, document_id);

ALTER TABLE quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE synced_annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read quiz questions" ON quiz_questions;
CREATE POLICY "Public can read quiz questions"
    ON quiz_questions FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Students manage own quiz attempts" ON quiz_attempts;
CREATE POLICY "Students manage own quiz attempts"
    ON quiz_attempts FOR ALL
    USING ((select auth.uid())::text = student_id)
    WITH CHECK ((select auth.uid())::text = student_id);

DROP POLICY IF EXISTS "Students manage own flashcards" ON flashcards;
CREATE POLICY "Students manage own flashcards"
    ON flashcards FOR ALL
    USING ((select auth.uid())::text = student_id)
    WITH CHECK ((select auth.uid())::text = student_id);

DROP POLICY IF EXISTS "Students manage own synced annotations" ON synced_annotations;
CREATE POLICY "Students manage own synced annotations"
    ON synced_annotations FOR ALL
    USING ((select auth.uid())::text = student_id)
    WITH CHECK ((select auth.uid())::text = student_id);
