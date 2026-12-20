import type { Db } from "../server/db";
import type { Case } from "./cases";
import { randomUUID } from "node:crypto";

// Only called with the runner's disposable database. Check the whole row,
// so updating an existing record cannot masquerade as a successful rejection.
export async function prepareFilings(db: Db, fixture: Case) {
  const snapshot = async () =>
    JSON.stringify(await db.query("SELECT * FROM filings ORDER BY id"));
  if ((await snapshot()) !== "[]")
    throw Error("Unexpected pre-existing filing");
  const id = randomUUID();
  if (fixture.existingPayment) {
    await db.query(
      "INSERT INTO filings(id,plot,kind,summary,evidence,reference) VALUES ($1,$2,'payment','Prior payment','Synthetic seed',$3)",
      [id, fixture.plot, fixture.existingPayment],
    );
  }
  const baseline = await snapshot();
  return async () => {
    if ((await snapshot()) !== baseline)
      throw Error("Unexpected filing change");
    if (fixture.existingPayment)
      await db.query("DELETE FROM filings WHERE id=$1", [id]);
  };
}
