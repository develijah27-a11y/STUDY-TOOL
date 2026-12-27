import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { verifySessionToken } from "@/lib/auth/user-store";
import { persistSyncedAnnotationToSupabase } from "@/lib/supabase/persistence";

function getVerifiedSessionUser(req: NextRequest) {
  const token = req.cookies.get("somaug_session")?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

interface IncomingAnnotation {
  id: string;
  studentId?: string;
  documentId: string;
  pageNumber: number;
  type: "bookmark" | "note" | "highlight" | "photo";
  content?: string;
  selectedText?: string;
  title?: string;
  color?: string;
  version?: number;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string;
}

/**
 * GET /api/student/annotations?documentId=...
 * Returns the authenticated student's server-saved notes & bookmarks.
 */
export async function GET(req: NextRequest) {
  const sessionUser = getVerifiedSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId") || "";

  const notes = dbStore.personalNotes.filter(
    (n) => n.studentId === sessionUser.id && (!documentId || n.documentId === documentId)
  );
  const bookmarks = dbStore.bookmarks.filter(
    (b) => b.studentId === sessionUser.id && (!documentId || b.documentId === documentId)
  );

  return NextResponse.json({
    success: true,
    notes,
    bookmarks,
  });
}

/**
 * POST /api/student/annotations
 * Idempotent batch synchronization for offline/online highlights, notes, and bookmarks.
 * Conflict rule: never overwrite a newer server record with an older client version.
 */
export async function POST(req: NextRequest) {
  const sessionUser = getVerifiedSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required to synchronize annotations" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const annotations: IncomingAnnotation[] = Array.isArray(body?.annotations) ? body.annotations : [];

    if (annotations.length === 0) {
      return NextResponse.json({ success: true, syncedIds: [], conflicts: [] });
    }

    const syncedIds: string[] = [];
    const conflicts: Array<{ id: string; reason: string; serverUpdatedAt: string }> = [];
    const now = new Date().toISOString();

    for (const item of annotations) {
      if (!item || !item.id || !item.documentId) continue;

      // Ownership guard: reject forged studentId
      if (item.studentId && item.studentId !== sessionUser.id) {
        conflicts.push({
          id: item.id,
          reason: "OWNERSHIP_MISMATCH",
          serverUpdatedAt: now,
        });
        continue;
      }

      const clientUpdatedMs = new Date(item.updatedAt || item.createdAt || now).getTime();

      if (item.type === "bookmark") {
        const existingIdx = dbStore.bookmarks.findIndex(
          (b) => b.id === item.id && b.studentId === sessionUser.id
        );
        if (item.deletedAt) {
          if (existingIdx !== -1) dbStore.bookmarks.splice(existingIdx, 1);
          syncedIds.push(item.id);
          continue;
        }
        if (existingIdx === -1) {
          dbStore.bookmarks.push({
            id: item.id,
            studentId: sessionUser.id,
            documentId: item.documentId,
            pageNumber: Number(item.pageNumber || 1),
            title: item.title || item.content || `Page ${item.pageNumber || 1} Bookmark`,
            createdAt: item.createdAt || now,
          });
        }
        syncedIds.push(item.id);
        continue;
      }

      if (item.type === "note" || item.type === "highlight") {
        const formattedText =
          item.type === "highlight"
            ? `[HIGHLIGHT:${item.color || "yellow"}] ${item.content || item.selectedText || ""}`.trim()
            : String(item.content || "").trim();

        const existing = dbStore.personalNotes.find(
          (n) => n.id === item.id && n.studentId === sessionUser.id
        );

        if (item.deletedAt) {
          if (existing) {
            const serverUpdatedMs = new Date(existing.updatedAt || existing.createdAt).getTime();
            if (serverUpdatedMs > clientUpdatedMs) {
              conflicts.push({
                id: item.id,
                reason: "SERVER_NEWER_THAN_DELETE",
                serverUpdatedAt: existing.updatedAt || existing.createdAt,
              });
              continue;
            }
            dbStore.personalNotes = dbStore.personalNotes.filter(
              (n) => !(n.id === item.id && n.studentId === sessionUser.id)
            );
          }
          syncedIds.push(item.id);
          continue;
        }

        if (existing) {
          const serverUpdatedMs = new Date(existing.updatedAt || existing.createdAt).getTime();
          if (serverUpdatedMs > clientUpdatedMs) {
            // Never silently overwrite a newer server annotation with an older version
            conflicts.push({
              id: item.id,
              reason: "SERVER_VERSION_NEWER",
              serverUpdatedAt: existing.updatedAt || existing.createdAt,
            });
            continue;
          }
          existing.noteText = formattedText;
          existing.pageNumber = Number(item.pageNumber || 1);
          existing.updatedAt = item.updatedAt || now;
        } else {
          dbStore.personalNotes.push({
            id: item.id,
            studentId: sessionUser.id,
            documentId: item.documentId,
            pageNumber: Number(item.pageNumber || 1),
            noteText: formattedText,
            createdAt: item.createdAt || now,
            updatedAt: item.updatedAt || now,
          });
        }
        syncedIds.push(item.id);
        continue;
      }

      // Photo notes remain local to IndexedDB to avoid large unindexed base64 payloads on serverless memory
      if (item.type !== "photo") {
        await persistSyncedAnnotationToSupabase({
          id: item.id,
          studentId: sessionUser.id,
          documentId: item.documentId,
          pageNumber: Number(item.pageNumber || 1),
          type: item.type,
          content: item.content,
          color: item.color,
          version: item.version,
          createdAt: item.createdAt || now,
          updatedAt: item.updatedAt || now,
          deletedAt: item.deletedAt,
        });
      }
      syncedIds.push(item.id);
    }

    return NextResponse.json({
      success: true,
      syncedIds,
      conflicts,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to synchronize annotations";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
