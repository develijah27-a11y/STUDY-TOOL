-- Composite indexes for high-traffic SomaUG queries under load / low-bandwidth
-- Safe to run multiple times and safe if optional tables are not yet provisioned.

DO $$
BEGIN
  IF to_regclass('public.documents') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_documents_status_created_at
      ON public.documents (status, created_at DESC);
  END IF;

  IF to_regclass('public.orders') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_orders_student_status_created_at
      ON public.orders (student_id, status, created_at DESC);
  END IF;

  IF to_regclass('public.entitlements') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_entitlements_student_active
      ON public.entitlements (student_id, is_active);
  END IF;
END $$;
