-- ==============================================================================
-- SomaUG Academic — Complete Student Learning & Examination Preparation System
-- Safe to re-run (idempotent).
-- ==============================================================================

ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS document_id TEXT;
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS topic TEXT;
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS difficulty TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS is_generated BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS reported_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS document_id TEXT;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS topic TEXT;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS mastery_status TEXT NOT NULL DEFAULT 'need_revision';
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS is_generated BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS mock_exams (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    course_unit_id TEXT NOT NULL,
    topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    duration_minutes INTEGER NOT NULL,
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    answers JSONB NOT NULL DEFAULT '{}'::jsonb,
    flagged_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'in_progress',
    is_simulated BOOLEAN NOT NULL DEFAULT true,
    total_questions INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    score_percent INTEGER NOT NULL DEFAULT 0,
    weak_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    submitted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS question_reports (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mock_exams_student ON mock_exams(student_id, course_unit_id);
CREATE INDEX IF NOT EXISTS idx_question_reports_qid ON question_reports(question_id);

ALTER TABLE mock_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students manage own mock exams" ON mock_exams;
CREATE POLICY "Students manage own mock exams"
    ON mock_exams FOR ALL
    USING ((select auth.uid())::text = student_id)
    WITH CHECK ((select auth.uid())::text = student_id);

DROP POLICY IF EXISTS "Students create own question reports" ON question_reports;
CREATE POLICY "Students create own question reports"
    ON question_reports FOR ALL
    USING ((select auth.uid())::text = student_id)
    WITH CHECK ((select auth.uid())::text = student_id);
