import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";
import { dbStore } from "@/lib/db/in-memory-store";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * DELETE /api/auth/account
 * Permanently deletes or deactivates the authenticated user's account and clears the session cookie.
 */
export async function DELETE(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  try {
    // Remove lecturer profile & personal records in in-memory store
    dbStore.lecturerProfiles = dbStore.lecturerProfiles.filter(
      (l) => l.userId !== sessionUser.id
    );
    dbStore.profiles = dbStore.profiles.filter((p) => p.id !== sessionUser.id);
    dbStore.notifications = dbStore.notifications.filter((n) => n.userId !== sessionUser.id);

    // Best-effort Supabase deletion when configured
    if (!process.env.VITEST) {
      try {
        const supabaseAdmin = createAdminClient();
        await supabaseAdmin.from("profiles").delete().eq("id", sessionUser.id);
        await supabaseAdmin.auth.admin.deleteUser(sessionUser.id);
      } catch { }
    }

    const res = NextResponse.json({
      success: true,
      message: "Your account has been deleted.",
    });

    res.cookies.set({
      name: "somaug_session",
      value: "",
      httpOnly: true,
      path: "/",
      maxAge: 0,
    });

    return res;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
