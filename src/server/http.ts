import "server-only";
import type { NextRequest } from "next/server";

export function getClientMeta(req: Request | NextRequest) {
  const vercelForwarded = req.headers.get("x-vercel-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const forwarded = req.headers.get("x-forwarded-for");
  const ip =
    vercelForwarded?.split(",")[0]?.trim() ||
    realIp?.trim() ||
    forwarded?.split(",")[0]?.trim() ||
    "127.0.0.1";
  const userAgent = req.headers.get("user-agent") || "unknown";
  return { ip, userAgent };
}

function getAllowedHosts(req: Request | NextRequest): string[] {
  const hosts: string[] = [];
  const host = req.headers.get("host")?.trim();
  if (host) hosts.push(host);
  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  if (forwardedHost && !hosts.includes(forwardedHost)) {
    hosts.push(forwardedHost);
  }
  return hosts;
}

export function verifyOrigin(req: Request | NextRequest): boolean {
  const allowedHosts = getAllowedHosts(req);
  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow same-origin requests without Origin header only in non-browser/curl tests when Referer isn't cross-origin
    const referer = req.headers.get("referer");
    if (!referer) return true;
    try {
      const refHost = new URL(referer).host;
      return allowedHosts.includes(refHost);
    } catch {
      return false;
    }
  }

  try {
    const originUrl = new URL(origin);
    if (allowedHosts.includes(originUrl.host)) {
      return true;
    }
    const appUrl = process.env.APP_URL;
    if (appUrl) {
      const expected = new URL(appUrl);
      if (originUrl.origin === expected.origin) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function parseHttpRange(
  rangeHeader: string | null,
  totalSize: number
): { start: number; end: number } | undefined {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=") || totalSize <= 0) {
    return undefined;
  }
  const spec = rangeHeader.slice("bytes=".length).split(",")[0]?.trim();
  if (!spec) return undefined;
  const [rawStart, rawEnd] = spec.split("-");
  if (rawStart === "" && rawEnd) {
    const suffix = Number.parseInt(rawEnd, 10);
    if (Number.isNaN(suffix) || suffix <= 0) return undefined;
    return {
      start: Math.max(0, totalSize - suffix),
      end: totalSize - 1,
    };
  }
  const start = Number.parseInt(rawStart, 10);
  const end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;
  if (
    Number.isNaN(start) ||
    Number.isNaN(end) ||
    start < 0 ||
    end < start ||
    start >= totalSize
  ) {
    return undefined;
  }
  return { start, end: Math.min(totalSize - 1, end) };
}
