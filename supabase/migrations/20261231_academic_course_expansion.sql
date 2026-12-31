-- Expand Academic Taxonomy: Faculty, Credit Units, Verification Status, Active Flag & Search Indexes
ALTER TABLE IF EXISTS public.programmes
  ADD COLUMN IF NOT EXISTS faculty TEXT;

ALTER TABLE IF EXISTS public.courses
  ADD COLUMN IF NOT EXISTS faculty TEXT,
  ADD COLUMN IF NOT EXISTS credit_units INTEGER DEFAULT 3,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_verification')),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_courses_hierarchy
  ON public.courses (institution_id, programme_id, year, semester, is_active);

CREATE INDEX IF NOT EXISTS idx_courses_code_search
  ON public.courses (code, name);
