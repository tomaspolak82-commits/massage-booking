import { afterEach, describe, expect, it, vi } from "vitest";
import { createPool } from "@/db/client";

describe("createPool", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("limits each instance to 2 connections and a 10 s wait for a connection", async () => {
    const pool = createPool(process.env.DATABASE_URL ?? "");

    expect(pool.options.max).toBe(2);
    expect(pool.options.connectionTimeoutMillis).toBe(10_000);
    expect(pool.options.idleTimeoutMillis).toBe(10_000);
    await pool.end();
  });

  it("survives an idle connection failure and logs no error message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = createPool(process.env.DATABASE_URL ?? "");
    const client = await pool.connect();
    client.release();

    const failure = Object.assign(new Error("connection to postgres://user:secret@host failed"), { code: "57P01" });
    // Without a listener EventEmitter throws on "error" – this line would fail the test.
    expect(() => client.emit("error", failure)).not.toThrow();

    // Technical log format: src/shared/log.ts (spec L-2, allow-listed fields only)
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ event: "DB_IDLE_CONNECTION_FAILED", operation: "pool", dbCode: "57P01" });
    expect(log.mock.calls.flat().join(" ")).not.toContain("secret");
    await pool.end();
  });

  it("gives up waiting for a connection after the timeout instead of hanging", async () => {
    const pool = createPool(process.env.DATABASE_URL ?? "");
    const held = [await pool.connect(), await pool.connect()];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    const third = pool.connect();
    vi.advanceTimersByTime(10_000);
    await expect(third).rejects.toThrow(/timeout/i);

    vi.useRealTimers();
    for (const client of held) client.release();
    await pool.end();
  });
});
