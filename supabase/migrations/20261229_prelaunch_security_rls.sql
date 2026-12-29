-- Pre-Launch Security Hardening: Enable RLS on all remaining public tables and lock down SECURITY DEFINER RPC
ALTER TABLE IF EXISTS public.institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.collection_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.deposit_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.lecturer_earnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.payout_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.payout_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.provider_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog metadata
DROP POLICY IF EXISTS "Public read institutions" ON public.institutions;
CREATE POLICY "Public read institutions" ON public.institutions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read programmes" ON public.programmes;
CREATE POLICY "Public read programmes" ON public.programmes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read courses" ON public.courses;
CREATE POLICY "Public read courses" ON public.courses FOR SELECT USING (true);

-- Own deposit attempts read-only
DROP POLICY IF EXISTS "Students view own deposit attempts" ON public.deposit_attempts;
CREATE POLICY "Students view own deposit attempts"
  ON public.deposit_attempts FOR SELECT
  USING ((select auth.uid()) = student_id);

-- Lock down SECURITY DEFINER purchase RPC so clients cannot spoof p_student_id or p_platform_fee_percent
REVOKE ALL ON FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INTEGER) TO service_role;
ALTER FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INTEGER) SET search_path = public;
