import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  // Best-effort non-blocking Supabase sign-out so HTTP response returns immediately
  try {
    const supabase = createClient();
    await Promise.race([
      supabase.auth.signOut().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 150)),
    ]);
  } catch {
    // Ignore Supabase sign out error
  }

  const response = NextResponse.json(
    { success: true, message: "Signed out successfully." },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  );
  response.cookies.set({
    name: "somaug_session",
    value: "",
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    maxAge: 0,
  });
  for (const cookie of req.cookies.getAll()) {
    if (cookie.name.startsWith("sb-")) {
      response.cookies.set({
        name: cookie.name,
        value: "",
        path: "/",
        maxAge: 0,
      });
    }
  }
  return response;
}
