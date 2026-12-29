-- Lecturer Collections/Bundles, Promotions/Discounts, and Profile Extensions
ALTER TABLE public.lecturer_profiles
  ADD COLUMN IF NOT EXISTS faculty TEXT,
  ADD COLUMN IF NOT EXISTS courses_taught TEXT[],
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS verification_method TEXT,
  ADD COLUMN IF NOT EXISTS staff_directory_url TEXT;

ALTER TABLE public.collections
  ADD COLUMN IF NOT EXISTS bundle_price_ugx INTEGER,
  ADD COLUMN IF NOT EXISTS sales_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS revenue_ugx INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.lecturer_promotions (
  id TEXT PRIMARY KEY,
  lecturer_id TEXT NOT NULL,
  title TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('document', 'bundle')),
  target_id TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lecturer_promotions_lecturer
  ON public.lecturer_promotions (lecturer_id, is_active);

CREATE INDEX IF NOT EXISTS idx_lecturer_promotions_target
  ON public.lecturer_promotions (target_type, target_id);

ALTER TABLE public.lecturer_promotions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active promotions" ON public.lecturer_promotions;
CREATE POLICY "Public can read active promotions"
  ON public.lecturer_promotions FOR SELECT
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Lecturers manage own promotions" ON public.lecturer_promotions;
CREATE POLICY "Lecturers manage own promotions"
  ON public.lecturer_promotions FOR ALL
  USING ((select auth.uid())::text = lecturer_id)
  WITH CHECK ((select auth.uid())::text = lecturer_id);
