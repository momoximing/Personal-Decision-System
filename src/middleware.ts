import { NextResponse, type NextRequest } from "next/server";
import { ACTIVE_DB_COOKIE, isValidDbFilename } from "@/lib/auth";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow login page, auth API, and Next.js static assets
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const activeDb = request.cookies.get(ACTIVE_DB_COOKIE)?.value;
  if (!isValidDbFilename(activeDb)) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/api/:path*"],
};
