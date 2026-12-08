-- ==============================================================================
-- SOMA-UG ACADEMIC: SUPABASE SECURITY & PERFORMANCE ADVISOR HARDENING MIGRATION
-- Fixes:
--   1. function_search_path_mutable (is_admin, is_approved_lecturer, process_atomic_wallet_purchase)
--   2. anon/authenticated_security_definer_function_executable
--   3. rls_enabled_no_policy across all 22 public tables
--   4. auth_rls_initplan: wraps auth.uid() in (select auth.uid()) for optimal query plans
--   5. unindexed_foreign_keys: adds covering indexes for all foreign keys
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

-- 3. Optimize Core RLS Policies (Fix auth_rls_initplan using (select auth.uid()))
DROP POLICY IF EXISTS "Users can read their own profile" ON public.profiles;
CREATE POLICY "Users can read their own profile"
    ON public.profiles FOR SELECT
    USING ((select auth.uid()) = id OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Public can view published documents" ON public.documents;
CREATE POLICY "Public can view published documents"
    ON public.documents FOR SELECT
    USING (
        status = 'published'
        OR (
            (select auth.uid()) IS NOT NULL
            AND lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = (select auth.uid()))
        )
        OR public.is_admin((select auth.uid()))
    );

DROP POLICY IF EXISTS "Verified lecturers can insert documents" ON public.documents;
CREATE POLICY "Verified lecturers can insert documents"
    ON public.documents FOR INSERT
    WITH CHECK (
        public.is_approved_lecturer((select auth.uid()))
        AND lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = (select auth.uid()))
    );

DROP POLICY IF EXISTS "Users can view own wallet balance" ON public.wallet_accounts;
CREATE POLICY "Users can view own wallet balance"
    ON public.wallet_accounts FOR SELECT
    USING ((select auth.uid()) = user_id OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Students view own orders" ON public.orders;
CREATE POLICY "Students view own orders"
    ON public.orders FOR SELECT
    USING ((select auth.uid()) = student_id OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Students view own entitlements" ON public.entitlements;
CREATE POLICY "Students view own entitlements"
    ON public.entitlements FOR SELECT
    USING ((select auth.uid()) = student_id OR public.is_admin((select auth.uid())));

-- 4. RLS Policies for All Remaining Public Tables (Also using (select auth.uid()))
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

DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles
    FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Read approved or own lecturer profile" ON public.lecturer_profiles;
CREATE POLICY "Read approved or own lecturer profile" ON public.lecturer_profiles
    FOR SELECT USING (
        verification_status = 'approved'
        OR (select auth.uid()) = user_id
        OR public.is_admin((select auth.uid()))
    );

DROP POLICY IF EXISTS "Lecturer updates own profile" ON public.lecturer_profiles;
CREATE POLICY "Lecturer updates own profile" ON public.lecturer_profiles
    FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Read published document versions" ON public.document_versions;
CREATE POLICY "Read published document versions" ON public.document_versions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.documents d
            WHERE d.id = document_versions.document_id
            AND (d.status = 'published' OR public.is_admin((select auth.uid())))
        )
    );

DROP POLICY IF EXISTS "Read published collections" ON public.collections;
CREATE POLICY "Read published collections" ON public.collections
    FOR SELECT USING (is_published = TRUE OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Read published collection documents" ON public.collection_documents;
CREATE POLICY "Read published collection documents" ON public.collection_documents
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_documents.collection_id
            AND (c.is_published = TRUE OR public.is_admin((select auth.uid())))
        )
    );

DROP POLICY IF EXISTS "Students manage own reading progress" ON public.reading_progress;
CREATE POLICY "Students manage own reading progress" ON public.reading_progress
    FOR ALL USING ((select auth.uid()) = student_id) WITH CHECK ((select auth.uid()) = student_id);

DROP POLICY IF EXISTS "Students manage own bookmarks" ON public.bookmarks;
CREATE POLICY "Students manage own bookmarks" ON public.bookmarks
    FOR ALL USING ((select auth.uid()) = student_id) WITH CHECK ((select auth.uid()) = student_id);

DROP POLICY IF EXISTS "Students manage own personal notes" ON public.personal_notes;
CREATE POLICY "Students manage own personal notes" ON public.personal_notes
    FOR ALL USING ((select auth.uid()) = student_id) WITH CHECK ((select auth.uid()) = student_id);

DROP POLICY IF EXISTS "Students view own deposit attempts" ON public.deposit_attempts;
CREATE POLICY "Students view own deposit attempts" ON public.deposit_attempts
    FOR SELECT USING ((select auth.uid()) = student_id OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Students view own refunds" ON public.refunds;
CREATE POLICY "Students view own refunds" ON public.refunds
    FOR SELECT USING ((select auth.uid()) = student_id OR public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Lecturers view own earnings" ON public.lecturer_earnings;
CREATE POLICY "Lecturers view own earnings" ON public.lecturer_earnings
    FOR SELECT USING (
        lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = (select auth.uid()))
        OR public.is_admin((select auth.uid()))
    );

DROP POLICY IF EXISTS "Lecturers view own payout items" ON public.payout_items;
CREATE POLICY "Lecturers view own payout items" ON public.payout_items
    FOR SELECT USING (
        lecturer_id IN (SELECT id FROM public.lecturer_profiles WHERE user_id = (select auth.uid()))
        OR public.is_admin((select auth.uid()))
    );

DROP POLICY IF EXISTS "Admins view audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins view audit logs" ON public.admin_audit_logs
    FOR SELECT USING (public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Admins view ledger accounts" ON public.ledger_accounts;
CREATE POLICY "Admins view ledger accounts" ON public.ledger_accounts
    FOR SELECT USING (public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Admins view ledger transactions" ON public.ledger_transactions;
CREATE POLICY "Admins view ledger transactions" ON public.ledger_transactions
    FOR SELECT USING (public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Admins view ledger entries" ON public.ledger_entries;
CREATE POLICY "Admins view ledger entries" ON public.ledger_entries
    FOR SELECT USING (public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Admins view payout batches" ON public.payout_batches;
CREATE POLICY "Admins view payout batches" ON public.payout_batches
    FOR SELECT USING (public.is_admin((select auth.uid())));

DROP POLICY IF EXISTS "Admins view webhook events" ON public.provider_webhook_events;
CREATE POLICY "Admins view webhook events" ON public.provider_webhook_events
    FOR SELECT USING (public.is_admin((select auth.uid())));

-- 5. Covering Indexes for All Unindexed Foreign Keys (Performance Advisor)
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_id ON public.admin_audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_document_id ON public.bookmarks(document_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_student_id ON public.bookmarks(student_id);
CREATE INDEX IF NOT EXISTS idx_collection_documents_document_id ON public.collection_documents(document_id);
CREATE INDEX IF NOT EXISTS idx_collections_course_unit_id ON public.collections(course_unit_id);
CREATE INDEX IF NOT EXISTS idx_collections_institution_id ON public.collections(institution_id);
CREATE INDEX IF NOT EXISTS idx_collections_lecturer_id ON public.collections(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_courses_programme_id ON public.courses(programme_id);
CREATE INDEX IF NOT EXISTS idx_deposit_attempts_ledger_tx_id ON public.deposit_attempts(ledger_transaction_id);
CREATE INDEX IF NOT EXISTS idx_deposit_attempts_student_id ON public.deposit_attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_documents_lecturer_id ON public.documents(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_documents_programme_id ON public.documents(programme_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_document_id ON public.entitlements(document_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_order_id ON public.entitlements(order_id);
CREATE INDEX IF NOT EXISTS idx_lecturer_earnings_lecturer_id ON public.lecturer_earnings(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_lecturer_earnings_order_id ON public.lecturer_earnings(order_id);
CREATE INDEX IF NOT EXISTS idx_lecturer_profiles_institution_id ON public.lecturer_profiles(institution_id);
CREATE INDEX IF NOT EXISTS idx_lecturer_profiles_reviewed_by ON public.lecturer_profiles(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_account_id ON public.ledger_entries(account_id);
CREATE INDEX IF NOT EXISTS idx_orders_document_id ON public.orders(document_id);
CREATE INDEX IF NOT EXISTS idx_orders_ledger_tx_id ON public.orders(ledger_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payout_batches_executed_by ON public.payout_batches(executed_by);
CREATE INDEX IF NOT EXISTS idx_payout_items_batch_id ON public.payout_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_payout_items_lecturer_id ON public.payout_items(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_payout_items_ledger_tx_id ON public.payout_items(ledger_transaction_id);
CREATE INDEX IF NOT EXISTS idx_personal_notes_document_id ON public.personal_notes(document_id);
CREATE INDEX IF NOT EXISTS idx_personal_notes_student_id ON public.personal_notes(student_id);
CREATE INDEX IF NOT EXISTS idx_profiles_institution_id ON public.profiles(institution_id);
CREATE INDEX IF NOT EXISTS idx_profiles_programme_id ON public.profiles(programme_id);
CREATE INDEX IF NOT EXISTS idx_reading_progress_document_id ON public.reading_progress(document_id);
CREATE INDEX IF NOT EXISTS idx_refunds_compensating_tx_id ON public.refunds(compensating_transaction_id);
CREATE INDEX IF NOT EXISTS idx_refunds_lecturer_id ON public.refunds(lecturer_id);
CREATE INDEX IF NOT EXISTS idx_refunds_order_id ON public.refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_reviewed_by ON public.refunds(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_refunds_student_id ON public.refunds(student_id);
CREATE INDEX IF NOT EXISTS idx_settings_updated_by ON public.settings(updated_by);
CREATE INDEX IF NOT EXISTS idx_wallet_accounts_ledger_acc_id ON public.wallet_accounts(ledger_account_id);

COMMIT;
