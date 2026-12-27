import { NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth/user-store";
import { createClient } from "@/lib/supabase/server";

export interface AuthenticatedRequestUser {
  id: string;
  email: string;
  role: string;
  fullName: string;
}

/**
 * Resolves the authenticated user from the signed `somaug_session` HTTP-only cookie,
 * falling back to Supabase SSR auth when not running in unit-test mode.
 * Never trusts userId/adminId query parameters or request body fields.
 */
export async function getAuthenticatedRequestUser(
  req: NextRequest
): Promise<AuthenticatedRequestUser | null> {
  const token = req.cookies.get("somaug_session")?.value;
  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      return {
        id: verified.id,
        email: verified.email,
        role: verified.role,
        fullName: verified.fullName,
      };
    }
  }

  if (!process.env.VITEST) {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const meta = user.user_metadata || {};
        return {
          id: user.id,
          email: user.email || "",
          role: String(meta.role || "student"),
          fullName: String(meta.full_name || "Authenticated User"),
        };
      }
    } catch { }
  }

  return null;
}
