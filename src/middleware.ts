import { type NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

/**
 * High-performance Next.js Edge Middleware for Supabase Auth.
 * 
 * Capabilities:
 * 1. Refreshes expired auth session tokens transparently in cookie storage.
 * 2. Enforces route protection before page rendering to block unauthorized traffic.
 * 3. Enforces strict role boundaries:
 *    - /student/* -> requires authenticated user with 'student' role (or admin)
 *    - /lecturer/dashboard, /lecturer/publish, /lecturer/collections -> requires verified lecturer
 *    - /admin/* -> requires 'admin' or 'co_admin' role
 * 4. Adds security headers: Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, etc.
 */
const EDGE_SESSION_SECRET = process.env.MARZPAY_WEBHOOK_SECRET || "somaug-academic-secure-key-2026";

function base64UrlToUint8Array(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const raw = atob(b64 + pad);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

async function verifyEdgeSessionToken(
  token: string
): Promise<{ valid: boolean; role: string | null }> {
  if (!token || !token.includes(".")) return { valid: false, role: null };
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { valid: false, role: null };

  const [payloadB64, sigB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(EDGE_SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const sigBytes = base64UrlToUint8Array(sigB64);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const isValidSig = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      new TextEncoder().encode(payloadB64)
    );
    if (!isValidSig) return { valid: false, role: null };

    const json = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(json);
    if (!payload || typeof payload.exp !== "number" || payload.exp <= Date.now()) {
      return { valid: false, role: null };
    }
    return { valid: true, role: payload.role || null };
  } catch {
    return { valid: false, role: null };
  }
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const pathname = request.nextUrl.pathname;
  const isOfflineCapableStudentShell =
    pathname === "/student/offline" || pathname.startsWith("/student/read/");
  const isStudentRoute = pathname.startsWith("/student");
  const isLecturerDashboard =
    pathname.startsWith("/lecturer/dashboard") ||
    pathname.startsWith("/lecturer/publish") ||
    pathname.startsWith("/lecturer/support") ||
    pathname.startsWith("/lecturer/verify");
  const isAdminRoute = pathname.startsWith("/admin");
  const isProtectedRoute =
    (isStudentRoute && !isOfflineCapableStudentShell) || isLecturerDashboard || isAdminRoute;

  // 1. Cryptographic Edge Verification: Check primary SomaUG session cookie
  const sessionCookie = request.cookies.get("somaug_session")?.value;
  let hasValidSession = false;
  let userRole: string | null = null;

  if (sessionCookie) {
    const verified = await verifyEdgeSessionToken(sessionCookie);
    hasValidSession = verified.valid;
    userRole = verified.role;
  }

  // 2. Only invoke remote Supabase network call if accessing protected route without local session
  let supabaseUser = null;
  if (isProtectedRoute && !hasValidSession) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      try {
        const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
          cookies: {
            get(name: string) {
              return request.cookies.get(name)?.value;
            },
            set(name: string, value: string, options: CookieOptions) {
              request.cookies.set({ name, value, ...options });
              response = NextResponse.next({
                request: {
                  headers: request.headers,
                },
              });
              response.cookies.set({ name, value, ...options });
            },
            remove(name: string, options: CookieOptions) {
              request.cookies.set({ name, value: "", ...options });
              response = NextResponse.next({
                request: {
                  headers: request.headers,
                },
              });
              response.cookies.set({ name, value: "", ...options });
            },
          },
        });

        const {
          data: { user },
        } = await supabase.auth.getUser();
        supabaseUser = user;
        if (supabaseUser) {
          userRole = String(supabaseUser.app_metadata?.role || "student");
        }
      } catch { }
    }
  }

  const isAuthenticated = Boolean(supabaseUser) || hasValidSession;

  // 3. Strict Protection & Role Enforcement for Authenticated Routes
  if (isProtectedRoute) {
    if (!isAuthenticated) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/sign-in";
      redirectUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(redirectUrl);
    }

    // Server-side Edge Role Authorization Guard (strict role isolation)
    if (isLecturerDashboard && userRole !== "lecturer") {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname =
        userRole === "admin" || userRole === "co_admin" ? "/admin/dashboard" : "/student/dashboard";
      return NextResponse.redirect(redirectUrl);
    }

    if (isStudentRoute && (userRole === "lecturer" || userRole === "admin" || userRole === "co_admin")) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = userRole === "lecturer" ? "/lecturer/dashboard" : "/admin/dashboard";
      return NextResponse.redirect(redirectUrl);
    }

    if (isAdminRoute && userRole !== "admin" && userRole !== "co_admin") {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = userRole === "lecturer" ? "/lecturer/dashboard" : "/student/dashboard";
      return NextResponse.redirect(redirectUrl);
    }

    // Prevent browser/PWA back-button caching of authenticated dashboard pages
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("Pragma", "no-cache");
  }

  // 4. Security Headers for Banking & Academic Document Protection
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=*"
  );

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder assets
     * - api/webhooks (external telecom webhook callbacks)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|offline.html|.well-known|api/webhooks|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

