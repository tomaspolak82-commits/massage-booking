import { connection } from "next/server";
import { checkDatabase } from "@/db/health";

// Health check: app and database status. Never cached, never prerendered.
export async function GET() {
  await connection();
  const database = await checkDatabase();
  const body = { app: "ok", database: database.ok ? "ok" : database.error };
  return Response.json(body, { status: database.ok ? 200 : 503 });
}
