import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { findUserById } from "@/lib/auth/user-store";
import { syncWalletAndEntitlementsFromSupabase } from "@/lib/supabase/persistence";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId") || "";

  if (!documentId) {
    return NextResponse.json({ error: "documentId is required" }, { status: 400 });
  }

  const reviews = dbStore.reviews
    .filter((r) => r.documentId === documentId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number(
          (reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1)
        )
      : 0;

  return NextResponse.json({
    success: true,
    documentId,
    averageRating,
    totalReviews,
    reviews,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { documentId, studentId, rating, comment } = body;

    if (!documentId || !studentId) {
      return NextResponse.json(
        { error: "documentId and studentId are required." },
        { status: 400 }
      );
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return NextResponse.json(
        { error: "Rating must be an integer between 1 and 5." },
        { status: 400 }
      );
    }

    await syncWalletAndEntitlementsFromSupabase(studentId, "student");

    const hasEntitlement = dbStore.entitlements.some(
      (e) => e.studentId === studentId && e.documentId === documentId && e.isActive
    );

    if (!hasEntitlement) {
      return NextResponse.json(
        {
          error:
            "VERIFIED_PURCHASE_REQUIRED: Only students who purchased this material can submit a review.",
        },
        { status: 403 }
      );
    }

    const user = findUserById(studentId);
    const profile = dbStore.profiles.find((p) => p.id === studentId);
    const studentName =
      user?.fullName || profile?.fullName || "Verified Student";

    const existing = dbStore.reviews.find(
      (r) => r.documentId === documentId && r.studentId === studentId
    );

    if (existing) {
      existing.rating = numericRating;
      existing.comment = String(comment || "").trim();
      return NextResponse.json({ success: true, review: existing });
    }

    const review = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      documentId,
      studentId,
      studentName,
      rating: numericRating,
      comment: String(comment || "").trim(),
      verifiedPurchase: true,
      createdAt: new Date().toISOString(),
    };

    dbStore.reviews.unshift(review);

    return NextResponse.json({ success: true, review });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to submit review";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
