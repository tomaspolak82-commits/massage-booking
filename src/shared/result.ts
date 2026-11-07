// Uniform output of every module operation (docs/architecture.md, "Jednotný výstup operací").
// Business failures are codes from the module's contracts.ts, never exceptions or texts.
export type Result<T, E extends string> = { ok: true; data: T } | { ok: false; error: E };

export function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

export function fail<E extends string>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}
