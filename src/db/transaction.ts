import "server-only";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb } from "./client";

// Handing one transaction from module to module (docs/architecture.md, "Data a transakce").
// Tx is an opaque handle: api.ts may only pass it on (type-only import, rule A-18),
// it cannot run queries with it. Only db/ layers turn it back into a query builder.
declare const txBrand: unique symbol;
export type Tx = { readonly [txBrand]: true };

type Transaction = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];

export function inTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction((transaction) => work(transaction as unknown as Tx));
}

export function queries(tx: Tx): Transaction {
  return tx as unknown as Transaction;
}
