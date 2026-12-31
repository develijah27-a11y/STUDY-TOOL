-- Composite indexes for high-traffic SomaUG queries under load / low-bandwidth
-- Safe to run multiple times (IF NOT EXISTS).

CREATE INDEX IF NOT EXISTS idx_documents_status_created_at
  ON public.documents (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_student_status_created_at
  ON public.orders (student_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_entitlements_student_active
  ON public.entitlements (student_id, is_active);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created_at
  ON public.notifications (user_id, is_read, created_at DESC);
