// Owner login (spec Z-1, Z-2). Error codes only; texts are in src/texts/cs.ts.
export type LoginError = "LOGIN_FAILED" | "LOGIN_LOCKED";
export type SessionError = "NOT_LOGGED_IN";

export type NewSession = { token: string; expiresAt: Date };

// Longest password accepted (scripts/owner-set-password.mjs uses the same limit); longer input is refused without hashing.
export const PASSWORD_MAX_LENGTH = 256;
