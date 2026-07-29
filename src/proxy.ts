import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hashSessionToken } from "@/lib/auth/tokens";
import { getValidSessionByTokenHash } from "@/lib/db/repositories/sessions";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

// Next.js 16 renamed `middleware` to `proxy` — Node runtime only, no Edge
// ambiguity. See docs/ARCHITECTURE.md ("Security") for the reasoning behind
// every check below. Route handlers ALSO re-check session ownership per call
// (see CLAUDE.md) — this is defense in depth, not the only gate, per Next's
// own guidance in node_modules/next/dist/docs/.../proxy.md.

const PUBLIC_PAGE_PATHS = new Set(["/login", "/signup"]);
const PUBLIC_API_PATHS = new Set(["/api/auth/login", "/api/auth/signup"]);
const IS_DEV = process.env.NODE_ENV === "development";

/**
 * Nonce-based CSP per Next's own guide (node_modules/next/dist/docs/.../
 * content-security-policy.md) — a plain `script-src 'self'` with no
 * 'unsafe-inline'/nonce blocks Next's own inline hydration scripts and
 * breaks the app (this is what happened before this was added). The nonce
 * is regenerated every request, forwarded via the `x-nonce` request header,
 * and Next automatically stamps it onto its own framework/hydration scripts
 * during SSR — this only works for dynamically-rendered pages, which is why
 * `export const dynamic = "force-dynamic"` is set on the root layout.
 *
 * `style-src` intentionally keeps 'unsafe-inline' in both dev and prod —
 * Radix UI (our component base) positions popovers/dialogs/dropdowns via
 * direct `element.style.*` mutations, which CSP treats as inline styles
 * with no practical nonce mechanism. This is a deliberate, narrow
 * deviation from Next's example: inline-*style* injection is a much
 * smaller XSS surface than inline-*script*, which stays nonce-only.
 */
function buildCspHeader(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(IS_DEV ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "geolocation=(), camera=(), microphone=(), payment=(), usb=()");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith("/api");

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const cspHeader = buildCspHeader(nonce);

  // Every downstream branch needs these two on the *request* headers (so
  // Next can read the nonce during SSR) and the CSP on the *response*
  // headers (so the browser enforces it) — build once, reuse everywhere.
  function next(init?: Parameters<typeof NextResponse.next>[0]) {
    const requestHeaders = new Headers(init?.request?.headers ?? request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", cspHeader);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", cspHeader);
    return applySecurityHeaders(response);
  }

  function terminal(response: NextResponse) {
    response.headers.set("Content-Security-Policy", cspHeader);
    return applySecurityHeaders(response);
  }

  // --- CSRF: explicit Origin check on every state-changing request. Route
  // Handlers get no automatic CSRF protection in Next.js (that's Server-
  // Actions-only) — SameSite=Lax on the cookie is not sufficient alone.
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== request.nextUrl.origin) {
      return terminal(NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 }));
    }
  }

  const isPublic = isApiRoute ? PUBLIC_API_PATHS.has(pathname) : PUBLIC_PAGE_PATHS.has(pathname);
  if (isPublic) {
    return next();
  }

  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = rawToken ? await getValidSessionByTokenHash(hashSessionToken(rawToken)) : null;

  if (!session) {
    if (isApiRoute) {
      return terminal(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return terminal(NextResponse.redirect(loginUrl));
  }

  // Forward the resolved userId so route handlers/pages avoid a second DB hit
  // for this same lookup — they still re-verify ownership per row via the
  // repository layer, this header only saves a redundant session lookup.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-eo-user-id", session.userId);
  return next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|logo.svg|robots.txt|sitemap.xml).*)",
  ],
};
