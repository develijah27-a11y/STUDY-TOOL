import crypto from "crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { dbStore } from "@/lib/db/in-memory-store";
import { Document, DocumentType, DocumentVersion } from "@/types/domain";
import {
  DepositAttempt,
  Entitlement,
  Order,
  PayoutItem,
  WalletAccount,
} from "@/types/financial";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

export function isSupabasePersistenceEnabled(): boolean {
  return (
    !process.env.VITEST &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

function getAdminSupabase(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

/**
 * Resolves a slug or UUID institutionId (e.g. "inst-mak" or "MAK") to a Supabase institutions.id UUID.
 */
async function resolveInstitutionUuid(
  sb: SupabaseClient,
  institutionIdOrSlug: string
): Promise<string | null> {
  if (isUuid(institutionIdOrSlug)) return institutionIdOrSlug;

  const localInst = dbStore.institutions.find(
    (i) => i.id === institutionIdOrSlug || i.shortCode.toLowerCase() === institutionIdOrSlug.toLowerCase()
  );
  const targetShortCode =
    localInst?.shortCode ||
    institutionIdOrSlug.replace(/^inst-/i, "").toUpperCase();

  const { data } = await sb
    .from("institutions")
    .select("id, short_code")
    .ilike("short_code", targetShortCode)
    .limit(1)
    .maybeSingle();

  if (data?.id) return data.id;

  // Fallback to first available institution in Supabase
  const { data: firstInst } = await sb
    .from("institutions")
    .select("id")
    .limit(1)
    .maybeSingle();

  return firstInst?.id || null;
}

/**
 * Resolves or creates a Supabase courses.id UUID from a course ID, code, or human-readable name.
 */
async function resolveOrCreateCourseUuid(
  sb: SupabaseClient,
  institutionUuid: string,
  courseUnitIdOrName: string,
  courseNameInput?: string
): Promise<string | null> {
  if (isUuid(courseUnitIdOrName)) return courseUnitIdOrName;

  const localCourse = dbStore.courses.find(
    (c) =>
      c.id === courseUnitIdOrName ||
      c.code.toLowerCase() === courseUnitIdOrName.toLowerCase() ||
      c.name.toLowerCase() === (courseNameInput || courseUnitIdOrName).toLowerCase()
  );

  const searchName = courseNameInput || localCourse?.name || courseUnitIdOrName;
  const searchCode =
    localCourse?.code ||
    courseUnitIdOrName
      .replace(/^course-/i, "")
      .toUpperCase()
      .slice(0, 16);

  // Try matching by code first, then by name
  if (searchCode) {
    const { data: byCode } = await sb
      .from("courses")
      .select("id")
      .ilike("code", searchCode)
      .limit(1)
      .maybeSingle();
    if (byCode?.id) return byCode.id;
  }

  if (searchName) {
    const { data: byName } = await sb
      .from("courses")
      .select("id")
      .ilike("name", searchName)
      .limit(1)
      .maybeSingle();
    if (byName?.id) return byName.id;
  }

  // Ensure a programme exists for this institution before inserting a custom course
  let { data: prog } = await sb
    .from("programmes")
    .select("id")
    .eq("institution_id", institutionUuid)
    .limit(1)
    .maybeSingle();

  if (!prog) {
    const { data: anyProg } = await sb.from("programmes").select("id").limit(1).maybeSingle();
    prog = anyProg;
  }

  if (!prog?.id) return null;

  const uniqueCode = `CRS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const { data: inserted } = await sb
    .from("courses")
    .insert({
      programme_id: prog.id,
      institution_id: institutionUuid,
      code: uniqueCode,
      name: searchName || "Academic Course Unit",
      year: 1,
      semester: 1,
    })
    .select("id")
    .single();

  return inserted?.id || null;
}

/**
 * Resolves or provisions a canonical Supabase auth.users + profiles UUID for any user.
 */
async function resolveOrCreateAuthUserUuid(
  sb: SupabaseClient,
  params: {
    userId: string;
    email?: string;
    fullName?: string;
    role?: "student" | "lecturer" | "admin";
    institutionUuid?: string;
  }
): Promise<string | null> {
  const { userId, role = "student", institutionUuid } = params;
  const email = (
    params.email || `${userId.replace(/[^a-zA-Z0-9._-]/g, "")}@somaug.org`
  ).toLowerCase();
  const fullName = params.fullName || (role === "lecturer" ? "Verified Lecturer" : "SomaUG Student");

  if (isUuid(userId)) {
    const { data: byId } = await sb
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (byId?.id) return byId.id;
  }

  const { data: existingProfile } = await sb
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (existingProfile?.id) return existingProfile.id;

  let authUserId: string | null = null;
  const { data: usersList } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
  const matched = (usersList?.users || []).find(
    (u) => u.email?.toLowerCase() === email || u.id === userId
  );

  if (matched) {
    authUserId = matched.id;
  } else {
    const { data: created } = await sb.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });
    authUserId = created?.user?.id || null;
  }

  if (authUserId) {
    await sb.from("profiles").upsert(
      {
        id: authUserId,
        email,
        full_name: fullName,
        ...(institutionUuid ? { institution_id: institutionUuid } : {}),
      },
      { onConflict: "id" }
    );
  }

  return authUserId;
}

/**
 * Resolves or provisions a Supabase lecturer_profiles.id UUID for any lecturer user.
 */
async function resolveOrCreateLecturerUuid(
  sb: SupabaseClient,
  params: {
    userId: string;
    email?: string;
    fullName?: string;
    institutionUuid: string;
  }
): Promise<string | null> {
  const { userId, institutionUuid } = params;
  const email = (params.email || `${userId.replace(/[^a-zA-Z0-9._-]/g, "")}@somaug.org`).toLowerCase();
  const fullName = params.fullName || "Verified Lecturer";

  // 1. If userId is already a UUID, check lecturer_profiles directly
  if (isUuid(userId)) {
    const { data: existingLec } = await sb
      .from("lecturer_profiles")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (existingLec?.id) return existingLec.id;
  }

  const authUserId = await resolveOrCreateAuthUserUuid(sb, {
    userId,
    email,
    fullName,
    role: "lecturer",
    institutionUuid,
  });

  if (!authUserId) return null;

  // 3. Check or create lecturer_profiles row
  const { data: lecRow } = await sb
    .from("lecturer_profiles")
    .select("id")
    .eq("user_id", authUserId)
    .maybeSingle();

  if (lecRow?.id) return lecRow.id;

  const { data: createdLec } = await sb
    .from("lecturer_profiles")
    .insert({
      user_id: authUserId,
      full_name: fullName,
      institution_id: institutionUuid,
      department: "Academic Department",
      teaching_role: "Lecturer",
      institutional_email: email,
      verification_status: "approved",
    })
    .select("id")
    .single();

  return createdLec?.id || null;
}

/**
 * Persists a newly published Document and DocumentVersion to Supabase PostgreSQL.
 * Updates doc.id to the canonical Supabase UUID so all clients & storage stay aligned.
 */
export async function persistDocumentToSupabase(
  doc: Document,
  version: DocumentVersion | undefined,
  author: {
    userId: string;
    email?: string;
    fullName?: string;
    courseName?: string;
  }
): Promise<boolean> {
  if (!isSupabasePersistenceEnabled()) return false;

  try {
    const sb = getAdminSupabase();
    const institutionUuid = await resolveInstitutionUuid(sb, doc.institutionId);
    if (!institutionUuid) return false;

    const courseUuid = await resolveOrCreateCourseUuid(
      sb,
      institutionUuid,
      doc.courseUnitId,
      author.courseName
    );
    if (!courseUuid) return false;

    const lecturerUuid = await resolveOrCreateLecturerUuid(sb, {
      userId: author.userId,
      email: author.email,
      fullName: author.fullName,
      institutionUuid,
    });
    if (!lecturerUuid) return false;

    const supabaseDocId = isUuid(doc.id) ? doc.id : crypto.randomUUID();
    const originalAccessCode = doc.accessCode || doc.id;

    const { error: docErr } = await sb.from("documents").upsert(
      {
        id: supabaseDocId,
        lecturer_id: lecturerUuid,
        title: doc.title,
        description: doc.description,
        institution_id: institutionUuid,
        course_unit_id: courseUuid,
        document_type: doc.documentType,
        price_ugx: doc.priceUGX,
        page_count: doc.pageCount,
        file_size_bytes: doc.fileSizeBytes,
        current_version: doc.currentVersion,
        status: doc.status,
        topics: doc.topics || [],
        allowed_preview_pages: doc.allowedPreviewPages || [],
        storage_key: doc.storageKey,
        checksum_sha256: doc.checksumSha256,
        views_count: doc.viewsCount || 0,
        sales_count: doc.salesCount || 0,
      },
      { onConflict: "id" }
    );

    if (docErr) {
      console.error("[Supabase Persistence] Document upsert failed:", docErr.message);
      return false;
    }

    // Align in-memory document & version IDs with the canonical Supabase UUID
    doc.id = supabaseDocId;
    doc.accessCode = originalAccessCode;
    if (version) {
      version.documentId = supabaseDocId;
    }

    await sb.from("document_versions").upsert(
      {
        id: version && isUuid(version.id) ? version.id : crypto.randomUUID(),
        document_id: supabaseDocId,
        version_number: version?.versionNumber ?? doc.currentVersion ?? 1,
        change_summary: version?.changeSummary || "Initial published edition",
        storage_key: doc.storageKey,
        page_count: doc.pageCount,
        file_size_bytes: doc.fileSizeBytes,
        checksum_sha256: doc.checksumSha256,
        is_current: true,
      },
      { onConflict: "document_id,version_number" }
    );

    invalidateDocumentsCache();
    return true;
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting document:", err);
    return false;
  }
}

/**
 * Updates editable document fields (title, description, price, status) in Supabase PostgreSQL.
 */
export async function updateDocumentInSupabase(doc: Document): Promise<void> {
  if (!isSupabasePersistenceEnabled() || !isUuid(doc.id)) return;
  try {
    const sb = getAdminSupabase();
    await sb
      .from("documents")
      .update({
        title: doc.title,
        description: doc.description,
        price_ugx: doc.priceUGX,
        status: doc.status,
        topics: doc.topics || [],
        current_version: doc.currentVersion,
        page_count: doc.pageCount,
        file_size_bytes: doc.fileSizeBytes,
        storage_key: doc.storageKey,
        checksum_sha256: doc.checksumSha256,
        updated_at: new Date().toISOString(),
      })
      .eq("id", doc.id);
    invalidateDocumentsCache();
  } catch (err) {
    console.error("[Supabase Persistence] Error updating document:", err);
  }
}

/**
 * Deletes a document from Supabase PostgreSQL.
 */
export async function deleteDocumentInSupabase(documentId: string): Promise<void> {
  if (!isSupabasePersistenceEnabled() || !isUuid(documentId)) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("documents").delete().eq("id", documentId);
    invalidateDocumentsCache();
  } catch (err) {
    console.error("[Supabase Persistence] Error deleting document:", err);
  }
}

const DOCS_SYNC_TTL_MS = 15_000;
let lastDocsSyncAt = 0;
let docsSyncInFlight: Promise<void> | null = null;

export function invalidateDocumentsCache(): void {
  lastDocsSyncAt = 0;
}

/**
 * Loads all documents from Supabase PostgreSQL and merges them into dbStore.documents
 * so serverless cold starts always have the latest published catalog.
 * Uses a 15s TTL + in-flight deduplication so 50k concurrent users don't stampede Supabase.
 */
export async function syncDocumentsFromSupabase(force = false): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  const now = Date.now();
  if (!force && now - lastDocsSyncAt < DOCS_SYNC_TTL_MS) {
    return;
  }

  if (docsSyncInFlight) {
    return docsSyncInFlight;
  }

  docsSyncInFlight = (async () => {
    try {
      const sb = getAdminSupabase();
      const { data, error } = await sb
        .from("documents")
        .select(
          `
        id,
        lecturer_id,
        title,
        description,
        institution_id,
        programme_id,
        course_unit_id,
        document_type,
        price_ugx,
        page_count,
        file_size_bytes,
        current_version,
        status,
        topics,
        allowed_preview_pages,
        storage_key,
        checksum_sha256,
        views_count,
        sales_count,
        created_at,
        updated_at,
        institutions ( id, short_code, name ),
        courses ( id, code, name ),
        lecturer_profiles ( id, user_id, full_name, department, verification_status )
      `
        )
        .order("created_at", { ascending: false })
        .limit(500);

      if (error || !data) return;
      lastDocsSyncAt = Date.now();

      for (const row of data as any[]) {
        const instObj = Array.isArray(row.institutions) ? row.institutions[0] : row.institutions;
        const courseObj = Array.isArray(row.courses) ? row.courses[0] : row.courses;
        const lecObj = Array.isArray(row.lecturer_profiles)
          ? row.lecturer_profiles[0]
          : row.lecturer_profiles;

        // Map institution back to local slug if available so UI filters match
        const matchedLocalInst = dbStore.institutions.find(
          (i) => i.shortCode.toUpperCase() === (instObj?.short_code || "").toUpperCase()
        );
        const institutionId = matchedLocalInst?.id || row.institution_id;

        // Ensure course exists in dbStore.courses if it was custom-created in Supabase
        let courseUnitId = row.course_unit_id;
        if (courseObj?.id) {
          const matchedLocalCourse = dbStore.courses.find(
            (c) => c.code.toUpperCase() === (courseObj.code || "").toUpperCase()
          );
          if (matchedLocalCourse) {
            courseUnitId = matchedLocalCourse.id;
          } else if (!dbStore.courses.some((c) => c.id === courseObj.id)) {
            dbStore.courses.push({
              id: courseObj.id,
              programmeId: row.programme_id || "prog-mak-bsc",
              institutionId,
              code: courseObj.code || "COURSE",
              name: courseObj.name || "Academic Course Unit",
              year: 1,
              semester: 1,
              createdAt: row.created_at || new Date().toISOString(),
            });
          }
        }

        // Ensure lecturer profile exists in dbStore.lecturerProfiles so lecturerName resolves
        if (lecObj?.id && !dbStore.lecturerProfiles.some((l) => l.id === lecObj.id)) {
          dbStore.lecturerProfiles.push({
            id: lecObj.id,
            userId: lecObj.user_id || lecObj.id,
            fullName: lecObj.full_name || "Verified Lecturer",
            institutionId,
            department: lecObj.department || "Academic Department",
            teachingRole: "Lecturer",
            verificationStatus: lecObj.verification_status || "approved",
            createdAt: row.created_at || new Date().toISOString(),
            updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
          });
        }

        const mappedDoc: Document = {
          id: row.id,
          accessCode: row.id,
          lecturerId: row.lecturer_id,
          title: row.title,
          description: row.description,
          institutionId,
          programmeId: row.programme_id || undefined,
          courseUnitId,
          documentType: row.document_type as DocumentType,
          priceUGX: row.price_ugx,
          pageCount: row.page_count,
          fileSizeBytes: Number(row.file_size_bytes),
          currentVersion: row.current_version,
          status: row.status,
          topics: Array.isArray(row.topics) ? row.topics : [],
          allowedPreviewPages: Array.isArray(row.allowed_preview_pages)
            ? row.allowed_preview_pages
            : [1, 2],
          storageKey: row.storage_key,
          checksumSha256: row.checksum_sha256,
          viewsCount: row.views_count || 0,
          salesCount: row.sales_count || 0,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };

        const existingIdx = dbStore.documents.findIndex(
          (d) => d.id === mappedDoc.id || (mappedDoc.storageKey && d.storageKey === mappedDoc.storageKey)
        );
        if (existingIdx >= 0) {
          dbStore.documents[existingIdx] = mappedDoc;
        } else {
          dbStore.documents.unshift(mappedDoc);
        }
      }
    } catch (err) {
      console.error("[Supabase Persistence] Error syncing documents:", err);
    } finally {
      docsSyncInFlight = null;
    }
  })();

  return docsSyncInFlight;
}

/**
 * Syncs a user's wallet, orders, entitlements, and deposit attempts from Supabase PostgreSQL into dbStore.
 */
export async function syncWalletAndEntitlementsFromSupabase(
  targetUserId: string,
  walletType: "student" | "lecturer",
  userInfo?: { email?: string; fullName?: string }
): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const authUserId = await resolveOrCreateAuthUserUuid(sb, {
      userId: targetUserId,
      email: userInfo?.email,
      fullName: userInfo?.fullName,
      role: walletType,
    });
    if (!authUserId) return;

    // 1. Sync Wallet Account
    const { data: walletRow } = await sb
      .from("wallet_accounts")
      .select("*")
      .eq("user_id", authUserId)
      .maybeSingle();

    if (walletRow) {
      const existingIdx = dbStore.walletAccounts.findIndex(
        (w) => w.userId === targetUserId && w.walletType === walletType
      );
      const syncedWallet: WalletAccount = {
        id: walletRow.id,
        userId: targetUserId,
        walletType: (walletRow.wallet_type || walletType) as "student" | "lecturer",
        currency: "UGX",
        ledgerAccountId:
          walletType === "lecturer" ? "acc-2020-lecturer-payables" : "acc-2010-student-wallets",
        spendableBalanceUGX: Number(walletRow.spendable_balance_ugx || 0),
        reservedBalanceUGX: Number(walletRow.reserved_balance_ugx || 0),
        pinHash: walletRow.pin_hash || undefined,
        pinAttempts: walletRow.pin_attempts || 0,
        isLocked: Boolean(walletRow.is_locked),
        createdAt: walletRow.created_at || new Date().toISOString(),
        updatedAt: walletRow.updated_at || new Date().toISOString(),
      };
      if (existingIdx >= 0) {
        dbStore.walletAccounts[existingIdx] = syncedWallet;
      } else {
        dbStore.walletAccounts.push(syncedWallet);
      }
    }

    // 2. Sync Orders
    const { data: orderRows } = await sb
      .from("orders")
      .select("*")
      .eq("student_id", authUserId)
      .order("created_at", { ascending: false });

    for (const o of (orderRows || []) as any[]) {
      if (!dbStore.orders.some((existing) => existing.id === o.id || existing.orderNumber === o.order_number)) {
        dbStore.orders.push({
          id: o.id,
          orderNumber: o.order_number,
          studentId: targetUserId,
          documentId: o.document_id,
          documentVersion: o.document_version,
          grossAmountUGX: Number(o.gross_amount_ugx),
          platformFeeUGX: Number(o.platform_fee_ugx),
          platformFeePercent: o.platform_fee_percent,
          lecturerEarningsUGX: Number(o.lecturer_earnings_ugx),
          status: o.status,
          ledgerTransactionId: o.ledger_transaction_id,
          receiptReference: o.receipt_reference,
          createdAt: o.created_at,
        });
      }
    }

    // 3. Sync Entitlements
    const { data: entRows } = await sb
      .from("entitlements")
      .select("*")
      .eq("student_id", authUserId);

    for (const e of (entRows || []) as any[]) {
      if (
        !dbStore.entitlements.some(
          (existing) =>
            existing.id === e.id ||
            (existing.studentId === targetUserId && existing.documentId === e.document_id)
        )
      ) {
        dbStore.entitlements.push({
          id: e.id,
          studentId: targetUserId,
          documentId: e.document_id,
          documentVersion: e.document_version,
          orderId: e.order_id,
          grantedAt: e.granted_at,
          isActive: Boolean(e.is_active),
          revocationReason: e.revocation_reason || undefined,
        });
      }
    }

    // 4. Sync Deposit Attempts
    const { data: depRows } = await sb
      .from("deposit_attempts")
      .select("*")
      .eq("student_id", authUserId)
      .order("created_at", { ascending: false });

    for (const d of (depRows || []) as any[]) {
      if (!dbStore.depositAttempts.some((existing) => existing.id === d.id || existing.reference === d.reference)) {
        dbStore.depositAttempts.push({
          id: d.id,
          studentId: targetUserId,
          reference: d.reference,
          phoneNumber: d.phone_number,
          provider: d.provider,
          amountUGX: Number(d.amount_ugx),
          status: d.status,
          providerTransactionId: d.provider_transaction_id || undefined,
          failureReason: d.failure_reason || undefined,
          ledgerTransactionId: d.ledger_transaction_id || undefined,
          createdAt: d.created_at,
          completedAt: d.completed_at || undefined,
        });
      }
    }
  } catch (err) {
    console.error("[Supabase Persistence] Error syncing wallet & entitlements:", err);
  }
}

/**
 * Persists a user's wallet balance & PIN state to Supabase PostgreSQL.
 */
export async function persistWalletStateToSupabase(
  targetUserId: string,
  wallet: WalletAccount,
  userInfo?: { email?: string; fullName?: string }
): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const authUserId = await resolveOrCreateAuthUserUuid(sb, {
      userId: targetUserId,
      email: userInfo?.email,
      fullName: userInfo?.fullName,
      role: wallet.walletType,
    });
    if (!authUserId) return;

    const { error } = await sb.from("wallet_accounts").upsert(
      {
        id: isUuid(wallet.id) ? wallet.id : crypto.randomUUID(),
        user_id: authUserId,
        wallet_type: wallet.walletType,
        currency: "UGX",
        spendable_balance_ugx: Math.max(0, Math.round(wallet.spendableBalanceUGX)),
        reserved_balance_ugx: Math.max(0, Math.round(wallet.reservedBalanceUGX)),
        pin_hash: wallet.pinHash || null,
        pin_attempts: wallet.pinAttempts || 0,
        is_locked: Boolean(wallet.isLocked),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) {
      console.error("[Supabase Persistence] Wallet upsert failed:", error.message);
    }
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting wallet:", err);
  }
}

/**
 * Persists a deposit attempt to Supabase PostgreSQL.
 */
export async function persistDepositAttemptToSupabase(
  deposit: DepositAttempt,
  userInfo?: { email?: string; fullName?: string }
): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const authUserId = await resolveOrCreateAuthUserUuid(sb, {
      userId: deposit.studentId,
      email: userInfo?.email,
      fullName: userInfo?.fullName,
      role: "student",
    });
    if (!authUserId) return;

    await sb.from("deposit_attempts").upsert(
      {
        id: isUuid(deposit.id) ? deposit.id : crypto.randomUUID(),
        student_id: authUserId,
        reference: deposit.reference,
        phone_number: deposit.phoneNumber,
        provider: deposit.provider,
        amount_ugx: Math.round(deposit.amountUGX),
        status: deposit.status,
        provider_transaction_id: deposit.providerTransactionId || null,
        failure_reason: deposit.failureReason || null,
        completed_at: deposit.completedAt || null,
      },
      { onConflict: "reference" }
    );
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting deposit:", err);
  }
}

/**
 * Persists a completed purchase order, entitlement, ledger transaction, and updated wallets to Supabase.
 */
export async function persistOrderAndEntitlementToSupabase(params: {
  order: Order;
  entitlement: Entitlement;
  studentWallet?: WalletAccount;
  lecturerUserId?: string;
  lecturerWallet?: WalletAccount;
  userInfo?: { email?: string; fullName?: string };
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  const { order, entitlement, studentWallet, lecturerUserId, lecturerWallet, userInfo } = params;

  try {
    const sb = getAdminSupabase();
    const studentAuthId = await resolveOrCreateAuthUserUuid(sb, {
      userId: order.studentId,
      email: userInfo?.email,
      fullName: userInfo?.fullName,
      role: "student",
    });
    if (!studentAuthId) return;

    // 1. Update student wallet balance in Supabase
    if (studentWallet) {
      await persistWalletStateToSupabase(order.studentId, studentWallet, userInfo);
    }

    // 2. Update lecturer wallet balance in Supabase
    if (lecturerUserId && lecturerWallet) {
      await persistWalletStateToSupabase(lecturerUserId, lecturerWallet);
    }

    // Only write orders/entitlements rows if documentId is a valid Supabase UUID
    if (!isUuid(order.documentId)) return;

    const ledgerTxId = isUuid(order.ledgerTransactionId)
      ? order.ledgerTransactionId
      : crypto.randomUUID();

    await sb.from("ledger_transactions").upsert(
      {
        id: ledgerTxId,
        reference: order.orderNumber,
        type: "purchase",
        status: "posted",
        description: `Purchase of document ${order.documentId}`,
        posted_at: order.createdAt || new Date().toISOString(),
      },
      { onConflict: "reference" }
    );

    const orderId = isUuid(order.id) ? order.id : crypto.randomUUID();
    const { error: orderErr } = await sb.from("orders").upsert(
      {
        id: orderId,
        order_number: order.orderNumber,
        student_id: studentAuthId,
        document_id: order.documentId,
        document_version: order.documentVersion,
        gross_amount_ugx: order.grossAmountUGX,
        platform_fee_ugx: order.platformFeeUGX,
        platform_fee_percent: order.platformFeePercent,
        lecturer_earnings_ugx: order.lecturerEarningsUGX,
        status: order.status,
        ledger_transaction_id: ledgerTxId,
        receipt_reference: order.receiptReference,
      },
      { onConflict: "order_number" }
    );

    if (orderErr) {
      console.error("[Supabase Persistence] Order upsert failed:", orderErr.message);
      return;
    }

    await sb.from("entitlements").upsert(
      {
        id: isUuid(entitlement.id) ? entitlement.id : crypto.randomUUID(),
        student_id: studentAuthId,
        document_id: order.documentId,
        document_version: entitlement.documentVersion,
        order_id: orderId,
        is_active: entitlement.isActive,
      },
      { onConflict: "student_id,document_id" }
    );
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting order & entitlement:", err);
  }
}

/**
 * Persists a newly registered user's profile, role, and (if lecturer) lecturer_profiles row to Supabase.
 */
export async function persistUserRegistrationToSupabase(params: {
  userId: string;
  email: string;
  fullName: string;
  role: "student" | "lecturer";
  institutionId?: string;
  department?: string;
  teachingRole?: string;
  payoutMobileNumber?: string;
  payoutMobileNetwork?: "MTN" | "AIRTEL";
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const institutionUuid = await resolveInstitutionUuid(sb, params.institutionId || "inst-mak");
    const authUserId = await resolveOrCreateAuthUserUuid(sb, {
      userId: params.userId,
      email: params.email,
      fullName: params.fullName,
      role: params.role,
      institutionUuid: institutionUuid || undefined,
    });
    if (!authUserId) return;

    await sb.from("user_roles").upsert(
      { user_id: authUserId, role: params.role },
      { onConflict: "user_id,role" }
    );

    if (params.role === "lecturer" && institutionUuid) {
      await sb.from("lecturer_profiles").upsert(
        {
          user_id: authUserId,
          full_name: params.fullName,
          institution_id: institutionUuid,
          department: params.department || "Department of Academic Studies",
          teaching_role: params.teachingRole || "Lecturer",
          institutional_email: params.email,
          verification_status: "under_review",
          payout_mobile_number: params.payoutMobileNumber || null,
          payout_network: params.payoutMobileNetwork || "MTN",
        },
        { onConflict: "user_id" }
      );
    }
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting user registration:", err);
  }
}

/**
 * Persists admin approval, rejection, or suspension of a lecturer to Supabase PostgreSQL & Auth metadata.
 */
export async function persistLecturerApprovalToSupabase(params: {
  userId: string;
  email?: string;
  verificationStatus: string;
  authVerificationStatus: string;
  rejectionReason?: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const authUserId = await resolveOrCreateAuthUserUuid(sb, {
      userId: params.userId,
      email: params.email,
      role: "lecturer",
    });
    if (!authUserId) return;

    await sb
      .from("lecturer_profiles")
      .update({
        verification_status: params.verificationStatus,
        rejection_reason: params.rejectionReason || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", authUserId);

    const { data: userData } = await sb.auth.admin.getUserById(authUserId);
    const currentMeta = userData?.user?.user_metadata || {};
    await sb.auth.admin.updateUserById(authUserId, {
      user_metadata: {
        ...currentMeta,
        verification_status: params.authVerificationStatus,
      },
    });
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting lecturer approval:", err);
  }
}

/**
 * Syncs all lecturer_profiles from Supabase PostgreSQL into dbStore.lecturerProfiles.
 */
export async function syncLecturerProfilesFromSupabase(): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const { data, error } = await sb
      .from("lecturer_profiles")
      .select("*, institutions ( short_code )")
      .order("created_at", { ascending: false });

    if (error || !data) return;

    for (const row of data as any[]) {
      const instObj = Array.isArray(row.institutions) ? row.institutions[0] : row.institutions;
      const matchedLocalInst = dbStore.institutions.find(
        (i) => i.shortCode.toUpperCase() === (instObj?.short_code || "").toUpperCase()
      );
      const institutionId = matchedLocalInst?.id || row.institution_id;

      const existingIdx = dbStore.lecturerProfiles.findIndex(
        (l) => l.id === row.id || l.userId === row.user_id
      );
      const mapped = {
        id: row.id,
        userId: row.user_id,
        fullName: row.full_name,
        institutionId,
        department: row.department,
        teachingRole: row.teaching_role,
        institutionalEmail: row.institutional_email || undefined,
        verificationStatus: row.verification_status,
        rejectionReason: row.rejection_reason || undefined,
        payoutMobileNumber: row.payout_mobile_number || undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      if (existingIdx >= 0) {
        dbStore.lecturerProfiles[existingIdx] = mapped;
      } else {
        dbStore.lecturerProfiles.push(mapped);
      }
    }
  } catch (err) {
    console.error("[Supabase Persistence] Error syncing lecturer profiles:", err);
  }
}

/**
 * Persists a lecturer payout item to Supabase PostgreSQL.
 */
export async function persistPayoutItemToSupabase(
  payout: PayoutItem,
  lecturerUserId?: string,
  lecturerEmail?: string
): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;

  try {
    const sb = getAdminSupabase();
    const institutionUuid = await resolveInstitutionUuid(sb, "inst-mak");
    let lecturerUuid = isUuid(payout.lecturerId) ? payout.lecturerId : null;

    if (!lecturerUuid && lecturerUserId && institutionUuid) {
      lecturerUuid = await resolveOrCreateLecturerUuid(sb, {
        userId: lecturerUserId,
        email: lecturerEmail,
        institutionUuid,
      });
    }

    if (!lecturerUuid) return;

    await sb.from("payout_items").upsert(
      {
        id: isUuid(payout.id) ? payout.id : crypto.randomUUID(),
        lecturer_id: lecturerUuid,
        payout_reference: payout.payoutReference,
        destination_phone: payout.destinationPhone,
        destination_network: payout.destinationNetwork,
        amount_ugx: Math.round(payout.amountUGX),
        fee_ugx: Math.round(payout.feeUGX || 0),
        net_payout_ugx: Math.round(payout.netPayoutUGX),
        status: payout.status,
        provider_transaction_id: payout.providerTransactionId || null,
        failure_reason: payout.failureReason || null,
        paid_at: payout.paidAt || null,
      },
      { onConflict: "payout_reference" }
    );
  } catch (err) {
    console.error("[Supabase Persistence] Error persisting payout item:", err);
  }
}

// ==============================================================================
// LEARNING HUB (QUIZZES, FLASHCARDS & SYNCED ANNOTATIONS) PERSISTENCE
// ==============================================================================

export async function syncLearningFromSupabase(studentId?: string): Promise<void> {
  if (!isSupabasePersistenceEnabled() || !studentId) return;
  try {
    const sb = getAdminSupabase();
    const [{ data: attempts }, { data: cards }] = await Promise.all([
      sb.from("quiz_attempts").select("*").eq("student_id", studentId).limit(100),
      sb.from("flashcards").select("*").eq("student_id", studentId).limit(200),
    ]);

    if (Array.isArray(attempts)) {
      const seen = new Set(dbStore.quizAttempts.map((a) => a.id));
      for (const row of attempts) {
        if (!seen.has(row.id)) {
          dbStore.quizAttempts.push({
            id: row.id,
            studentId: row.student_id,
            courseUnitId: row.course_unit_id,
            totalQuestions: row.total_questions,
            correctCount: row.correct_count,
            scorePercent: row.score_percent,
            answers: Array.isArray(row.answers) ? row.answers : [],
            completedAt: row.completed_at,
          });
        }
      }
    }

    if (Array.isArray(cards)) {
      const seen = new Set(dbStore.flashcards.map((f) => f.id));
      for (const row of cards) {
        if (!seen.has(row.id)) {
          dbStore.flashcards.push({
            id: row.id,
            studentId: row.student_id,
            courseUnitId: row.course_unit_id,
            documentId: row.document_id || undefined,
            topic: row.topic || undefined,
            front: row.front,
            back: row.back,
            masteryStatus: row.mastery_status === "known" ? "known" : "need_revision",
            reviewCount: row.review_count || 0,
            lastReviewedAt: row.last_reviewed_at || undefined,
            isGenerated: Boolean(row.is_generated),
            createdAt: row.created_at,
          });
        }
      }
    }
  } catch {
    // Table may not be migrated yet; keep in-memory store active
  }
}

export async function persistQuizAttemptToSupabase(attempt: {
  id: string;
  studentId: string;
  courseUnitId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  answers: Array<{ questionId: string; selectedOptionIndex: number; isCorrect: boolean }>;
  completedAt: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("quiz_attempts").upsert({
      id: attempt.id,
      student_id: attempt.studentId,
      course_unit_id: attempt.courseUnitId,
      total_questions: attempt.totalQuestions,
      correct_count: attempt.correctCount,
      score_percent: attempt.scorePercent,
      answers: attempt.answers,
      completed_at: attempt.completedAt,
    });
  } catch { }
}

export async function persistFlashcardToSupabase(card: {
  id: string;
  studentId: string;
  courseUnitId: string;
  documentId?: string;
  topic?: string;
  front: string;
  back: string;
  masteryStatus?: "known" | "need_revision";
  reviewCount: number;
  lastReviewedAt?: string;
  isGenerated?: boolean;
  createdAt: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("flashcards").upsert({
      id: card.id,
      student_id: card.studentId,
      course_unit_id: card.courseUnitId,
      document_id: card.documentId || null,
      topic: card.topic || null,
      front: card.front,
      back: card.back,
      mastery_status: card.masteryStatus || "need_revision",
      review_count: card.reviewCount,
      last_reviewed_at: card.lastReviewedAt || null,
      is_generated: Boolean(card.isGenerated),
      created_at: card.createdAt,
    });
  } catch { }
}

export async function deleteFlashcardFromSupabase(
  studentId: string,
  flashcardId: string
): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("flashcards").delete().eq("id", flashcardId).eq("student_id", studentId);
  } catch { }
}

export async function persistSyncedAnnotationToSupabase(note: {
  id: string;
  studentId: string;
  documentId: string;
  pageNumber: number;
  type: string;
  content?: string;
  color?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    if (note.deletedAt) {
      await sb.from("synced_annotations").delete().eq("id", note.id).eq("student_id", note.studentId);
      return;
    }
    await sb.from("synced_annotations").upsert({
      id: note.id,
      student_id: note.studentId,
      document_id: note.documentId,
      page_number: note.pageNumber,
      annotation_type: note.type,
      content: note.content || "",
      color: note.color || null,
      version: note.version || 1,
      created_at: note.createdAt,
      updated_at: note.updatedAt || note.createdAt,
    });
  } catch { }
}

export async function persistMockExamToSupabase(exam: {
  id: string;
  studentId: string;
  courseUnitId: string;
  topics: string[];
  durationMinutes: number;
  questionIds: string[];
  answers: Record<string, number>;
  flaggedQuestionIds: string[];
  status: string;
  isSimulated: boolean;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  weakTopics: string[];
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("mock_exams").upsert({
      id: exam.id,
      student_id: exam.studentId,
      course_unit_id: exam.courseUnitId,
      topics: exam.topics,
      duration_minutes: exam.durationMinutes,
      question_ids: exam.questionIds,
      answers: exam.answers,
      flagged_question_ids: exam.flaggedQuestionIds,
      status: exam.status,
      is_simulated: exam.isSimulated,
      total_questions: exam.totalQuestions,
      correct_count: exam.correctCount,
      score_percent: exam.scorePercent,
      weak_topics: exam.weakTopics,
      started_at: exam.startedAt,
      expires_at: exam.expiresAt,
      submitted_at: exam.submittedAt || null,
    });
  } catch { }
}

export async function persistQuestionReportToSupabase(report: {
  id: string;
  studentId: string;
  questionId: string;
  reason: string;
  createdAt: string;
}): Promise<void> {
  if (!isSupabasePersistenceEnabled()) return;
  try {
    const sb = getAdminSupabase();
    await sb.from("question_reports").upsert({
      id: report.id,
      student_id: report.studentId,
      question_id: report.questionId,
      reason: report.reason,
      created_at: report.createdAt,
    });
  } catch { }
}
