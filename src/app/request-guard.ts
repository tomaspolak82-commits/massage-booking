import "server-only";
import { headers } from "next/headers";

// Spec Z-3/AK1: every form that changes data must come from this site. Next.js already rejects
// a foreign Origin for server actions, but lets a request without Origin through; this check refuses
// a missing or "null" Origin too (Codex review 2026-11-07). The site address is the Host the request
// came to (x-forwarded-host behind Vercel), the same comparison Next.js makes.
export async function isFromThisSite(): Promise<boolean> {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!origin || origin === "null" || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Visitor's IP address for the login attempt limit (Z-1/AK3). Vercel overwrites x-forwarded-for,
// so a visitor cannot fake it there (Vercel docs, request headers, checked 2026-11-07).
export async function clientAddress(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}
