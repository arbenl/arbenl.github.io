import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  getCurrentSession,
  getSessionIdentity,
  requireStaff,
  AuthorizationError,
} from "@/lib/auth/session";
import { CURRENT_COURSE } from "@/lib/attendance/current-course";
import {
  areas,
  Rule,
  play,
  project,
  type Identity,
  type State,
  type View,
  type Command,
} from "@/lib/ride";
export const dynamic = "force-dynamic";
const schema = z
  .object({
    action: z.enum([
      "start",
      "stop",
      "join",
      "switch",
      "request",
      "accept",
      "reject",
      "cancel",
    ]),
    scope: z.enum(["G1", "G2", "both"]).optional(),
    round: z.string().uuid().optional(),
    area: z
      .number()
      .int()
      .min(0)
      .max(areas.length - 1)
      .optional(),
    capacity: z.number().int().min(0).max(4).optional(),
    target: z.number().int().positive().optional(),
  })
  .strict();
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
// Requests in the same worker can share one commit. Row locks still serialize
// writes from different workers, and no response is released before commit.
type DB = typeof import("@/lib/db/client").db;
type Ticket = {
  user: Identity;
  cmd: Command;
  resolve: (v: View) => void;
  reject: (e: unknown) => void;
};
const batches = new Map<string, Ticket[]>();
async function flush(db: DB, semester: string) {
  const queue = batches.get(semester)!;
  batches.delete(semester);
  try {
    const results = await db.transaction(async (tx) => {
      const [record] = await tx.execute(
        sql`select body from ride15_rounds where semester=${semester} for update`,
      );
      const state = record?.body as State | null;
      if (!state) throw new Rule("Raundi ka përfunduar.");
      const before = state.version;
      const errors = queue.map(({ user, cmd }) => {
        try {
          play(state, user, cmd, Date.now());
          return null;
        } catch (e) {
          if (e instanceof Rule) return e;
          throw e;
        }
      });
      if (before !== state.version)
        await tx.execute(
          sql`update ride15_rounds set body=${JSON.stringify(state)}::jsonb where semester=${semester}`,
        );
      return { state, errors };
    });
    queue.forEach(({ resolve, reject, user }, i) => {
      const error = results.errors[i];
      if (error) reject(error);
      else resolve(project(results.state, user, false, Date.now()));
    });
  } catch (error) {
    queue.forEach(({ reject }) => reject(error));
  }
}
function submit(db: DB, semester: string, user: Identity, cmd: Command) {
  return new Promise<View>((resolve, reject) => {
    const ticket = { resolve, reject, user, cmd };
    const batch = batches.get(semester);
    if (batch) batch.push(ticket);
    else {
      batches.set(semester, [ticket]);
      setTimeout(() => void flush(db, semester), 18);
    }
  });
}
let initialized = false;
async function handle(request: Request) {
  try {
    const session = await getCurrentSession();
    const id = getSessionIdentity(session);
    if (!id) return reply({ error: "Hyr në portal për të vazhduar." }, 401);
    const { db } = await import("@/lib/db/client");
    const staff =
      id.authMethod !== "classroom" &&
      id.githubId === process.env.PROFESSOR_GITHUB_ID;
    if (staff) await requireStaff(session);
    const result = await db.execute(
      staff
        ? sql`select id as semester from semesters where status='active' and title=${CURRENT_COURSE.title}`
        : sql`
 select s.id as semester, r.id,r.full_name,r.group_name from roster r join semesters s on s.id=r.semester_id
 join users u on u.id=r.user_id where s.status='active' and s.title=${CURRENT_COURSE.title}
 and r.group_name in ('G1','G2') and not exists(select 1 from staff where user_id=u.id) and
 ${id.authMethod === "classroom" ? sql`r.id=${id.rosterId} and r.user_id=${id.userId} and r.semester_id=${id.semesterId} and lower(trim(r.email))=${id.email}` : sql`u.github_id=${id.githubId}`}`,
    );
    if (result.length !== 1)
      return reply(
        {
          error:
            "Nuk u gjet një profil i vetëm aktiv. Kontrollo profilin me profesorin.",
        },
        403,
      );
    const row = result[0],
      semester = String(row.semester);
    const user: Identity | null = staff
      ? null
      : {
          key: String(row.id),
          name: String(row.full_name),
          group: row.group_name as Identity["group"],
        };
    const cmd =
      request.method === "POST"
        ? schema.parse(await request.json().catch(() => null))
        : null;
    if (cmd && staff !== ["start", "stop"].includes(cmd.action))
      return reply({ error: "Veprim i palejuar." }, 403);
    if (!initialized) {
      if (cmd?.action === "start" && staff) {
        await db.execute(
          sql`create table if not exists ride15_rounds(semester uuid primary key references semesters(id) on delete cascade, body jsonb, expires timestamptz)`,
        );
      } else {
        const [table] = await db.execute(
          sql`select to_regclass('public.ride15_rounds') is not null as ready`,
        );
        if (!table.ready) return reply(project(null, user, staff, Date.now()));
      }
      initialized = true;
    }
    if (!cmd) {
      const [rec] = await db.execute(
        sql`select body,expires<=now() as expired from ride15_rounds where semester=${semester}`,
      );
      if (rec?.expired) {
        await db.execute(
          sql`delete from ride15_rounds where semester=${semester} and expires<=now()`,
        );
        return reply(project(null, user, staff, Date.now()));
      }
      return reply(project(rec?.body as State | null, user, staff, Date.now()));
    }
    if (user) return reply(await submit(db, semester, user, cmd));
    const view = await db.transaction(async (tx) => {
      if (cmd.action === "start")
        await tx.execute(
          sql`insert into ride15_rounds(semester) values(${semester}) on conflict do nothing`,
        );
      const [rec] = await tx.execute(
        sql`select body from ride15_rounds where semester=${semester} for update`,
      );
      const now = Date.now();
      let state = rec?.body as State | null;
      if (cmd.action === "start") {
        if (state && state.until > now)
          throw new Rule("Një raund është aktiv.");
        state = {
          id: crypto.randomUUID(),
          version: 1,
          scope: cmd.scope ?? "both",
          until: now + 90 * 60 * 1000,
          people: [],
          members: {},
          events: [],
        };
      } else {
        if (!state || cmd.round !== state.id)
          throw new Rule("Raundi ka ndryshuar.");
        if (cmd.action === "stop") state = null;
      }
      await tx.execute(
        sql`update ride15_rounds set body=${state ? JSON.stringify(state) : null}::jsonb,expires=${state ? new Date(state.until).toISOString() : null}::timestamptz where semester=${semester}`,
      );
      return project(state, user, staff, now);
    });
    return reply(view);
  } catch (error) {
    if (error instanceof AuthorizationError)
      return reply({ error: "Hyr përsëri në portal." }, error.status);
    if (error instanceof z.ZodError)
      return reply({ error: "Kontrollo të dhënat e kërkesës." }, 400);
    if (error instanceof Rule) return reply({ error: error.message }, 409);
    return reply(
      { error: "Lidhja u ndërpre. Rifresko për të kontrolluar veprimin." },
      503,
    );
  }
}
export const GET = handle;
export function POST(request: Request) {
  const configured = new URL(process.env.NEXTAUTH_URL!);
  const origin = request.headers.get("origin");
  const local =
    process.env.VERCEL === undefined &&
    configured.hostname === "127.0.0.1" &&
    origin === "http://localhost:" + configured.port;
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (!local && origin !== configured.origin)
  )
    return reply({ error: "Kërkesë e pavlefshme." }, 403);
  return handle(request);
}
