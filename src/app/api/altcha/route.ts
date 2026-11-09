import { connection } from "next/server";
import { issueChallenge } from "@/modules/protection";

// A new ALTCHA challenge for the booking form (spec R-18; docs/decisions.md 2026-11-08). Every request gets its own:
// connection() keeps the route out of prerendering, so no challenge is made at build time and shared by everyone.
export async function GET() {
  await connection();
  const challenge = await issueChallenge();
  const noStore = { "Cache-Control": "no-store" };
  if (!challenge.ok) return Response.json({ error: challenge.error }, { status: 503, headers: noStore });
  return Response.json(challenge.data, { headers: noStore });
}
