import "server-only";
import { cookies } from "next/headers";

// Session cookie (spec Z-1/AK4): the __Host- prefix makes the browser refuse it unless it is Secure,
// has Path=/ and no Domain, so it never goes to another (sub)domain.
export const SESSION_COOKIE = "__Host-session";

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}
