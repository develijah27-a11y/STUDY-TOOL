-- ==============================================================================
-- SOMA-UG ACADEMIC: SUPABASE SECURITY ADVISOR HARDENING MIGRATION
-- Fixes:
--   1. function_search_path_mutable (is_admin, is_approved_lecturer, process_atomic_wallet_purchase)
--   2. anon_security_definer_function_executable & authenticated_security_definer_function_executable
--   3. rls_enabled_no_policy across all 22 public tables
-- ==============================================================================

BEGIN;

-- 1. Harden Helper Functions: Fixed search_path + SECURITY INVOKER for RLS helpers
CREATE OR REPLACE FUNCTION public.is_admin(user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_roles.user_id = $1
        AND role IN ('admin', 'co_admin')
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_approved_lecturer(user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.lecturer_profiles
        WHERE lecturer_profiles.user_id = $1
        AND verification_status = 'approved'
    );
END;
$$;

-- 2. Harden process_atomic_wallet_purchase: fixed search_path + restrict EXECUTE to service_role only
ALTER FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INT)
    SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_atomic_wallet_purchase(UUID, UUID, TEXT, INT)
    TO service_role;

REVOKE ALL ON FUNCTION public.is_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_approved_lecturer(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_lecturer(UUID) TO authenticated, service_role;

-- 3. RLS Policies for All Remaining Public Tables

-- Public Academic Taxonomy (Read-only for everyone; write via service_role/admin)
DROP POLICY IF EXISTS "Public read institutions" ON public.institutions;
CREATE POLICY "Public read institutions" ON public.institutions
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read programmes" ON public.programmes;
CREATE POLICY "Public read programmes" ON public.programmes
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read courses" ON public.courses;
CREATE POLICY "Public read courses" ON public.courses
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read settings" ON public.settings;
CREATE POLICY "Public read settings" ON public.settings
    FOR SELECT USING (true);

-- User Roles (Users read own roles; admins read all)
DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles
    FOR SELECT USING (auth.uid() = user_id);

-- Lecturer Profiles (Approved profiles public; owner reads own)
DROP POLICY IF EXISTS "Read approved or own lecturer profile" ON public.lecturer_profiles;
CREATE POLICY "Read approved or own lecturer profile" ON public.lecturer_profiles
    FOR SELECT USING (verification_status = 'approved' OR auth.uid() = user_id OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Lecturer updates own profile" ON public.lecturer_profiles;
CREATE POLICY "Lecturer updates own profile" ON public.lecturer_profiles
    FOR UPDATE USING (auth.uid() = user_id);

-- Document Versions & Collections
DROP POLICY IF EXISTS "Read published document versions" ON public.document_versions;
CREATE POLICY "Read published document versions" ON public.document_versions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.documents d
            WHERE d.id = document_versions.document_id
            AND (d.status = 'published' OR public.is_admin(auth.uid()))
        )
    );

DROP POLICY IF EXISTS "Read published collections" ON public.collections;
CREATE POLICY "Read published collections" ON public.collections
    FOR SELECT USING (is_published = TRUE OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Read published collection documents" ON public.collection_documents;
CREATE POLICY "Read published collection documents" ON public.collection_documents
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_documents.collection_id
            AND (c.is_published = TRUE OR public.is_admin(auth.uid()))
        )
    );

-- Student-Scoped Study Data
DROP POLICY IF EXISTS "Students manage own reading progress" ON public.reading_progress;
CREATE POLICY "Students manage own reading progress" ON public.reading_progress
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage own bookmarks" ON public.bookmarks;
CREATE POLICY "Students manage own bookmarks" ON public.bookmarks
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage own personal notes" ON public.personal_notes;
CREATE POLICY "Students manage own personal notes" ON public.personal_notes
    FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

-- Student-Scoped Financial Records (Read-only for owner/admin; writes via service_role)
DROP POLICY IF EXISTS "Students view own deposit attempts" ON public.deposit_attempts;
CREATE POLICY "Students view own deposit attempts" ON public.deposit_attempts
    FOR SELECT USING (auth.uid() = student_id OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Students view own refunds" ON public.refunds;
CREATE POLICY "Students view own refunds" ON public.refunds
    FOR SELECT USING (auth.uid() = student_id OR public.is_admin(auth.uid()));

-- Lecturer-Scoped Earnings & Payouts (Read-only for owner/admin; writes via service_role)
DROP POLICY IF EXISTS "Lecturers view own earnings" ON public.lecturer_earnings;
CREATE POLICY "Lecturers view own earnings" ON public.lecturer_earnings
    FOR SELECT USING (
        lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = auth.uid())
        OR public.is_admin(auth.uid())
    );

DROP POLICY IF EXISTS "Lecturers view own payout items" ON public.payout_items;
CREATE POLICY "Lecturers view own payout items" ON public.payout_items
    FOR SELECT USING (
        lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = auth.uid())
        OR public.is_admin(auth.uid())
    );

-- Admin & Internal Accounting Tables (Admin read-only; mutations strictly via service_role)
DROP POLICY IF EXISTS "Admins view audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins view audit logs" ON public.admin_audit_logs
    FOR SELECT USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins view ledger accounts" ON public.ledger_accounts;
CREATE POLICY "Admins view ledger accounts" ON public.ledger_accounts
    FOR SELECT USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins view ledger transactions" ON public.ledger_transactions;
CREATE POLICY "Admins view ledger transactions" ON public.ledger_transactions
    FOR SELECT USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins view ledger entries" ON public.ledger_entries;
CREATE POLICY "Admins view ledger entries" ON public.ledger_entries
    FOR SELECT USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins view payout batches" ON public.payout_batches;
CREATE POLICY "Admins view payout batches" ON public.payout_batches
    FOR SELECT USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins view webhook events" ON public.provider_webhook_events;
CREATE POLICY "Admins view webhook events" ON public.provider_webhook_events
    FOR SELECT USING (public.is_admin(auth.uid()));

COMMIT;
