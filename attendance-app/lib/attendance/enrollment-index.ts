import { sql } from "drizzle-orm";
import { indexKey } from "./profile-keys";
type Tx = Pick<(typeof import("../db/client"))["db"], "execute">;

// Serialize all self-enrollment paths on spelling variants within the semester.
// Never resolve an account or grant access from this key.
export async function lockIndex(tx: Tx, semester: string, value: string) {
  const key = JSON.stringify(["classroom-enroll",semester,indexKey(value)]);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key},0))`);
}
export async function hasSimilarIndex(tx: Tx, semester: string, value: string) {
  const key=indexKey(value);
  if (!key) return true;
  const indices=await tx.execute(sql`select student_id from roster where semester_id=${semester}`);
  return indices.some(row=>indexKey(String(row.student_id))===key);
}
