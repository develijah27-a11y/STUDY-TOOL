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

  const response = NextResponse.json({ success: true, message: "Signed out successfully." });
  response.cookies.delete("somaug_session");
  for (const cookie of req.cookies.getAll()) {
    if (cookie.name.startsWith("sb-")) {
      response.cookies.delete(cookie.name);
    }
  }
  return response;
}
