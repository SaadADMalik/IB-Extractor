import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
export async function database(
  url = process.env.DATABASE_URL,
  path = "./.data",
  readOnly = false,
) {
  const db = url
    ? new Pool({
        connectionString: url,
        ...(readOnly ? { options: "-c default_transaction_read_only=on" } : {}),
      })
    : new PGlite(path);
  async function query(sql: string, args: unknown[] = []) {
    return (
      db instanceof Pool
        ? await db.query(sql, args)
        : await db.query<any>(sql, args)
    ).rows;
  }
  const connection = {
    query,
    close: () => (db instanceof Pool ? db.end() : db.close()),
  };
  if (readOnly) return connection;
  await query(
    "CREATE TABLE IF NOT EXISTS plots (code text PRIMARY KEY, ledger text NOT NULL)",
  );
  await query(
    `ALTER TABLE plots ADD COLUMN IF NOT EXISTS status text, ADD COLUMN IF NOT EXISTS owner text, ADD COLUMN IF NOT EXISTS marla integer, ADD COLUMN IF NOT EXISTS dues_pkr integer, ADD COLUMN IF NOT EXISTS overdue_count integer`,
  );
  const seed =
    process.env.NODE_ENV !== "production" ||
    process.env.LOCAL_DEMO === "true" ||
    process.env.RENDER_TRIAL === "true";
  if (seed)
    await query(`INSERT INTO plots(code,ledger,status,owner,marla,dues_pkr,overdue_count) VALUES
 ('A-133','No matching payment on file','occupied','Amna Khan',5,50000,1),
 ('B-117','Three installments due','occupied','Zubair Ahmed',10,300000,3),
 ('D-42','No outstanding dues','occupied','Ali Raza',10,0,0),
 ('A-118','No outstanding dues','available',NULL,5,0,0),
 ('A-119','Booking in progress','reserved',NULL,5,0,0)
 ON CONFLICT(code) DO UPDATE SET status=excluded.status,owner=excluded.owner,marla=excluded.marla,dues_pkr=excluded.dues_pkr,overdue_count=excluded.overdue_count WHERE plots.status IS NULL`);
  await query(
    "CREATE TABLE IF NOT EXISTS dealers(name text PRIMARY KEY,active boolean NOT NULL, representative text NOT NULL)",
  );
  if (seed)
    await query(
      "INSERT INTO dealers VALUES ('Rehmat Estate',true,'Imran'),('Cedar Realty',false,'Ahmed') ON CONFLICT DO NOTHING",
    );
  await query(
    `CREATE TABLE IF NOT EXISTS filings(id uuid PRIMARY KEY, plot text REFERENCES plots(code), kind text NOT NULL, summary text NOT NULL, evidence text NOT NULL, reference text NOT NULL, created_at timestamptz DEFAULT now())`,
  );
  await query(
    "ALTER TABLE filings ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS source_id uuid, DROP CONSTRAINT IF EXISTS filings_kind_check",
  );
  await query(
    `DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='filings'::regclass AND conname='filings_route' AND pg_get_constraintdef(oid) LIKE '%transferRequest%') THEN ALTER TABLE filings DROP CONSTRAINT IF EXISTS filings_route, ADD CONSTRAINT filings_route CHECK(kind IN ('light','fee','booking','payment','lead','transfer','promise','invoice','salesRequest','financeRequest','recoveryRequest','serviceRequest','marketingRequest','transferRequest')); END IF; END $$`,
  );
  await query(
    "CREATE UNIQUE INDEX IF NOT EXISTS one_booking_per_plot ON filings(plot) WHERE kind='booking'",
  );
  await query(
    "CREATE UNIQUE INDEX IF NOT EXISTS one_payment_per_ref ON filings(lower(reference)) WHERE kind='payment'",
  );
  await query(
    "ALTER TABLE filings ADD COLUMN IF NOT EXISTS reviewer text, ADD COLUMN IF NOT EXISTS audit jsonb NOT NULL DEFAULT '[]'",
  );
  return connection;
}
export type Db = Awaited<ReturnType<typeof database>>;
