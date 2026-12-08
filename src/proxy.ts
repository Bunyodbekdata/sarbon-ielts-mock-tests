import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "sarbon_session";

const PUBLIC_PORTAL_PATHS = new Set([
  "/student/login",
  "/student/activate",
  "/teacher/login",
  "/teacher/activate",
  "/admin/login",
]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PORTAL_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (!hasSession) {
    if (pathname === "/student" || pathname.startsWith("/student/")) {
      return NextResponse.redirect(new URL("/student/login", request.url));
    }
    if (pathname === "/teacher" || pathname.startsWith("/teacher/")) {
      return NextResponse.redirect(new URL("/teacher/login", request.url));
    }
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/student/:path*",
    "/teacher/:path*",
    "/admin/:path*",
  ],
};
