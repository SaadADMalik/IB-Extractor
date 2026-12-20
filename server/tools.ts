import { record } from "./activity";
import { z } from "zod";
import type { Db } from "./db";
const sql = {
  lookupPlot: "SELECT code, status, marla FROM plots WHERE code=upper($1)",
  lookupOwner:
    "SELECT owner FROM plots WHERE code=upper($1) AND owner IS NOT NULL",
  lookupDealer:
    "SELECT name, active, representative FROM dealers WHERE lower(name)=lower($1)",
  lookupDues:
    "SELECT ledger, overdue_count, dues_pkr FROM plots WHERE code=upper($1)",
};
export type Tool = keyof typeof sql;
export const names = Object.keys(sql) as Tool[];
export const descriptions = {
  lookupPlot: "Check a plot code for availability and size",
  lookupDealer: "Check a dealer agency by exact name",
  lookupOwner: "Get registered owner for a plot code",
  lookupDues: "Check outstanding PKR and installment count for a plot code",
};
export const input = z
  .object({ query: z.string().trim().min(1).max(100) })
  .strict();
export async function lookup(
  db: Db,
  name: Tool,
  args: unknown,
  actor: "agent" | "register" = "register",
) {
  if (!names.includes(name)) throw Error("Unsupported lookup");
  const { query } = input.parse(args);
  const row = (await db.query(sql[name], [query]))[0] ?? null;
  record({ type: "tool", actor, name, found: row !== null });
  return row;
}
