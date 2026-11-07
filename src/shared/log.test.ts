import { afterEach, expect, test, vi } from "vitest";
import { logError } from "./log";

afterEach(() => vi.restoreAllMocks());

test("L-2/AK1 technical log keeps only allowed fields, never personal data, secrets or the database address", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const planted = new Error("insert failed for Jana Nováková +420 777 123 456, token tok_abc123", {
    cause: Object.assign(new Error("connect postgres://massage_app:hunter2@db.example:5432/x"), { code: "23505" }),
  });

  const id = logError("OPERATION_FAILED", "bookings.create", planted);

  const output = spy.mock.calls.map((call) => call.join(" ")).join("\n");
  expect(JSON.parse(output)).toEqual({ level: "error", event: "OPERATION_FAILED", operation: "bookings.create", dbCode: "23505", id });
  for (const secret of ["Jana", "777", "tok_abc123", "hunter2", "postgres://", "db.example"]) {
    expect(output).not.toContain(secret);
  }
});

test("a code that is not a database error code is not logged", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  logError("OPERATION_FAILED", "bookings.create", Object.assign(new Error("x"), { code: "+420777123456" }));
  expect(JSON.parse(String(spy.mock.calls[0][0])).dbCode).toBe("none");
});
