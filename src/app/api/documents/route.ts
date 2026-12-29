import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { PublishingAndDeliveryService } from "@/lib/documents/publishing-service";
import { UserAuthContext } from "@/lib/auth/roles";
import { DocumentType } from "@/types/domain";
import { findUserById, verifySessionToken } from "@/lib/auth/user-store";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { getStorageAdapter } from "@/lib/storage/storage-adapter";
import { extractPdfMetadataAndPages } from "@/lib/documents/pdf-extractor";
import {
  persistDocumentToSupabase,
  syncDocumentsFromSupabase,
  updateDocumentInSupabase,
} from "@/lib/supabase/persistence";

function getAuthContextFromUser(userId: string, req?: NextRequest): UserAuthContext {
  const profile = dbStore.profiles.find((p) => p.id === userId);
  let localUser = findUserById(userId);
  if (!localUser && req) {
    const cookie = req.cookies.get("somaug_session")?.value;
    if (cookie) {
      const tokenUser = verifySessionToken(cookie);
      if (tokenUser) localUser = tokenUser;
    }
  }
  const roles = dbStore.userRoles.get(userId) || (localUser ? [localUser.role] : ["student"]);
  const lec = dbStore.lecturerProfiles.find((l) => l.userId === userId || l.id === userId);

  const isSuspendedOrRejected =
    localUser?.verificationStatus === "rejected" ||
    localUser?.verificationStatus === "suspended" ||
    lec?.verificationStatus === "rejected" ||
    lec?.verificationStatus === "suspended";

  const isVerifiedLecturer =
    roles.includes("admin") ||
    localUser?.verificationStatus === "verified" ||
    lec?.verificationStatus === "approved";

  const canHoldLecturerProfile =
    !isSuspendedOrRejected && (roles.includes("lecturer") || roles.includes("admin"));

  return {
    userId: localUser?.id || userId,
    email: profile?.email || localUser?.email || "",
    roles,
    lecturerProfile: canHoldLecturerProfile
      ? {
        id: lec ? lec.id : `lec-${localUser?.id || userId}`,
        verificationStatus: isVerifiedLecturer ? "approved" : "under_review",
        institutionId: lec?.institutionId || localUser?.institutionId || "inst-mak",
      }
      : undefined,
  };
}

export async function POST(req: NextRequest) {
  try {
    dbStore.loadCustomDocuments();
    await syncDocumentsFromSupabase();

    const contentType = req.headers.get("content-type") || "";
    let body: Record<string, any> = {};
    let uploadedFileBuffer: Buffer | null = null;
    let uploadedFileName: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "file" && value instanceof File) {
          uploadedFileBuffer = Buffer.from(await value.arrayBuffer());
          uploadedFileName = value.name;
        } else {
          body[key] = typeof value === "string" ? value : String(value);
        }
      }
    } else {
      body = await req.json();
    }

    const sessionUser = await getAuthenticatedRequestUser(req);
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { action } = body;
    const effectiveUserId =
      sessionUser.role === "admin" && body.userId ? String(body.userId) : sessionUser.id;
    const authContext = getAuthContextFromUser(effectiveUserId, req);

    if (action === "publish_document") {
      // Use real uploaded PDF bytes when provided; fall back to valid PDF header buffer for metadata-only calls
      const rawBuffer =
        uploadedFileBuffer && uploadedFileBuffer.length > 0
          ? uploadedFileBuffer
          : Buffer.from(`%PDF-1.7\n${body.title || "Academic Publication"}\n${Date.now()}`);
      const fileName = uploadedFileName || body.fileName || "publication.pdf";

      let detectedPageCount = Number(body.pageCount || 15);
      if (uploadedFileBuffer && uploadedFileBuffer.length > 0) {
        const extracted = await extractPdfMetadataAndPages(uploadedFileBuffer);
        if (extracted && extracted.pageCount >= 1) {
          detectedPageCount = Math.min(extracted.pageCount, 100);
        }
      }

      const wantsDraft = body.saveAsDraft === true || body.saveAsDraft === "true";
      const isPendingAccount =
        authContext.lecturerProfile &&
        authContext.lecturerProfile.verificationStatus !== "approved" &&
        !authContext.roles.includes("admin");

      let res: ReturnType<typeof PublishingAndDeliveryService.publishDocument>;

      if ((wantsDraft || isPendingAccount) && authContext.lecturerProfile) {
        // Allow saving as draft or under_review without ever making it Live ("published")
        const approvedContext: UserAuthContext = {
          ...authContext,
          lecturerProfile: {
            ...authContext.lecturerProfile,
            verificationStatus: "approved",
          },
        };
        res = PublishingAndDeliveryService.publishDocument({
          authContext: approvedContext,
          title: body.title,
          description: body.description,
          institutionId: body.institutionId || "inst-mak",
          programmeId: body.programmeId,
          courseUnitId: body.courseUnitId || "course-csc2101",
          documentType: (body.documentType || "lecture_notes") as DocumentType,
          priceUGX: Number(body.priceUGX),
          isFree:
            body.isFree === true ||
            body.isFree === "true" ||
            Number(body.priceUGX) === 0,
          allowPrinting:
            body.allowPrinting === true || body.allowPrinting === "true",
          pageCount: detectedPageCount,
          fileBuffer: rawBuffer,
          fileName,
          topics: Array.isArray(body.topics)
            ? body.topics
            : String(body.topics || "University Notes")
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean),
          suggestedPreviewPages: body.suggestedPreviewPages
            ? typeof body.suggestedPreviewPages === "string"
              ? JSON.parse(body.suggestedPreviewPages)
              : body.suggestedPreviewPages
            : undefined,
          ownershipConfirmed:
            body.ownershipConfirmed === true || body.ownershipConfirmed === "true",
        });
        if (res.success && res.document) {
          res.document.status = wantsDraft ? "draft" : "under_review";
        }
      } else {
        res = PublishingAndDeliveryService.publishDocument({
          authContext,
          title: body.title,
          description: body.description,
          institutionId: body.institutionId || "inst-mak",
          programmeId: body.programmeId,
          courseUnitId: body.courseUnitId || "course-csc2101",
          documentType: (body.documentType || "lecture_notes") as DocumentType,
          priceUGX: Number(body.priceUGX),
          isFree:
            body.isFree === true ||
            body.isFree === "true" ||
            Number(body.priceUGX) === 0,
          allowPrinting:
            body.allowPrinting === true || body.allowPrinting === "true",
          pageCount: detectedPageCount,
          fileBuffer: rawBuffer,
          fileName,
          topics: Array.isArray(body.topics)
            ? body.topics
            : String(body.topics || "University Notes")
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean),
          suggestedPreviewPages: body.suggestedPreviewPages
            ? typeof body.suggestedPreviewPages === "string"
              ? JSON.parse(body.suggestedPreviewPages)
              : body.suggestedPreviewPages
            : undefined,
          ownershipConfirmed:
            body.ownershipConfirmed === true || body.ownershipConfirmed === "true",
        });
      }

      if (res.success && res.document) {
        const docVersion = dbStore.documentVersions.find(
          (v) => v.documentId === res.document!.id && v.isCurrent
        );
        try {
          const uploadResult = await getStorageAdapter().uploadDocument(rawBuffer, fileName);
          res.document.storageKey = uploadResult.storageKey;
          res.document.fileSizeBytes = uploadResult.fileSizeBytes;
          res.document.checksumSha256 = uploadResult.checksumSha256;
          if (docVersion) {
            docVersion.storageKey = uploadResult.storageKey;
            docVersion.fileSizeBytes = uploadResult.fileSizeBytes;
            docVersion.checksumSha256 = uploadResult.checksumSha256;
          }
        } catch (storageErr) {
          console.error("[Documents API] Storage upload failed:", storageErr);
        }

        const localUser = findUserById(authContext.userId);
        await persistDocumentToSupabase(res.document, docVersion, {
          userId: authContext.userId,
          email: authContext.email || localUser?.email,
          fullName: localUser?.fullName || body.lecturerName,
          courseName: body.courseName || body.courseUnitId,
        });
        dbStore.saveCustomDocuments();
      }

      return NextResponse.json(res, { status: res.success ? 200 : 403 });
    }

    if (action === "upload_version") {
      const rawBuffer =
        uploadedFileBuffer && uploadedFileBuffer.length > 0
          ? uploadedFileBuffer
          : Buffer.from(`%PDF-1.7\nUpdated Version\n${Date.now()}`);
      const fileName = uploadedFileName || body.fileName || "updated.pdf";

      const res = PublishingAndDeliveryService.uploadNewVersion({
        authContext,
        documentId: body.documentId,
        changeSummary: body.changeSummary || "Updated edition",
        pageCount: Number(body.pageCount || 20),
        fileBuffer: rawBuffer,
        fileName,
        suggestedPreviewPages: body.suggestedPreviewPages,
      });

      if (res.success && res.document) {
        try {
          const uploadResult = await getStorageAdapter().uploadDocument(rawBuffer, fileName);
          res.document.storageKey = uploadResult.storageKey;
          res.document.fileSizeBytes = uploadResult.fileSizeBytes;
          res.document.checksumSha256 = uploadResult.checksumSha256;
        } catch (storageErr) {
          console.error("[Documents API] Version storage upload failed:", storageErr);
        }
        await updateDocumentInSupabase(res.document);
        dbStore.saveCustomDocuments();
      }

      return NextResponse.json(res, { status: res.success ? 200 : 403 });
    }

    if (action === "update_document") {
      const res = PublishingAndDeliveryService.updateDocument({
        authContext,
        documentId: body.documentId,
        title: body.title,
        description: body.description,
        priceUGX: typeof body.priceUGX === "number" ? body.priceUGX : undefined,
        topics: body.topics,
        courseUnitId: body.courseUnitId,
      });

      if (res.success && res.document) {
        await updateDocumentInSupabase(res.document);
        dbStore.saveCustomDocuments();
      }

      return NextResponse.json(res, { status: res.success ? 200 : 403 });
    }

    if (action === "set_document_status") {
      const res = PublishingAndDeliveryService.setDocumentStatus({
        authContext,
        documentId: body.documentId,
        status: body.status || "draft",
      });

      if (res.success && res.document) {
        await updateDocumentInSupabase(res.document);
        dbStore.saveCustomDocuments();
      }

      return NextResponse.json(res, { status: res.success ? 200 : 403 });
    }

    if (action === "create_collection") {
      const res = await PublishingAndDeliveryService.createCollection({
        authContext,
        title: body.title,
        description: body.description,
        institutionId: body.institutionId || "inst-mak",
        courseUnitId: body.courseUnitId,
        documentIds: body.documentIds || [],
      });

      return NextResponse.json(res, { status: res.success ? 200 : 403 });
    }

    return NextResponse.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

