import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { encode, decode } from "next-auth/jwt";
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
export const preferredRegion = "fra1";
const schema = z
  .object({
    action: z.enum([
      "start",
      "rehearse",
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
const tableName = (practice: boolean) =>
  practice ? "ride15_rehearsals" : "ride15_rounds";
const room = (practice: boolean) => sql.identifier(tableName(practice));
const batches = new Map<string, Ticket[]>();
async function flush(db: DB, semester: string, practice: boolean) {
  const queue = batches.get(semester + practice)!;
  batches.delete(semester + practice);
  try {
    const results = await db.transaction(async (tx) => {
      const [record] = await tx.execute(
        sql`select body from ${room(practice)} where semester=${semester} for update`,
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
          sql`update ${room(practice)} set body=${JSON.stringify(state)}::jsonb where semester=${semester}`,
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
function submit(
  db: DB,
  semester: string,
  user: Identity,
  cmd: Command,
  practice = false,
) {
  return new Promise<View>((resolve, reject) => {
    const ticket = { resolve, reject, user, cmd };
    const batch = batches.get(semester + practice);
    if (batch) batch.push(ticket);
    else {
      batches.set(semester + practice, [ticket]);
      setTimeout(() => void flush(db, semester, practice), 18);
    }
  });
}
const visitor = z.object({
  action: z.literal("visit"),
  guest: z.object({
    code: z.string().regex(/^\d{8}$/),
    name: z
      .string()
      .trim()
      .min(2)
      .max(26)
      .regex(/^[\p{L}\p{M}][\p{L}\p{M}0-9 .'-]+$/u),
    group: z.enum(["G1", "G2"]),
  }),
});
const pass = z.object({
  semester: z.string().uuid(),
  practice: z.boolean(),
  round: z.string().uuid(),
  key: z.string().startsWith("guest:"),
  name: z.string(),
  group: z.enum(["G1", "G2"]),
});
const cookie = "ride15-visitor";
async function guestRide(raw: unknown) {
  const jar = await cookies();
  const auth = { salt: cookie, secret: process.env.NEXTAUTH_SECRET! };
  const { db } = await import("@/lib/db/client");
  const token = jar.get(cookie)?.value;
  const saved = token
    ? pass.safeParse(await decode({ ...auth, token }).catch(() => null))
    : null;
  if (
    raw &&
    typeof raw === "object" &&
    "action" in raw &&
    raw.action === "visit"
  ) {
    const { guest } = visitor.parse(raw);
    const practice = guest.code.startsWith("9");
    const [table] = await db.execute(
      sql`select to_regclass(${"public." + tableName(practice)}) is not null as ready`,
    );
    if (!table.ready) throw new Rule("Prit hapjen e raundit të RideShare.");
    const [row] = await db.execute(
      sql`select semester,body from ${room(practice)} join semesters s on s.id=semester where s.status='active' and s.title=${CURRENT_COURSE.title} and expires>now() and body->>'invite'=${guest.code}`,
    );
    const state = row?.body as State | undefined;
    if (
      !state ||
      state.until <= Date.now() ||
      (state.scope !== "both" && state.scope !== guest.group)
    )
      throw new Rule("Kontrollo kodin e RideShare dhe grupin te projektori.");
    const key =
      saved?.success && saved.data.round === state.id
        ? saved.data.key
        : "guest:" + crypto.randomUUID();
    const user = {
      key,
      name: guest.name.replace(/ +/g, " ") + " · V",
      group: guest.group,
    };
    const maxAge = Math.ceil((state.until - Date.now()) / 1000);
    const signed = await encode({
      ...auth,
      token: {
        ...user,
        practice,
        semester: String(row.semester),
        round: state.id,
      },
      maxAge,
    });
    jar.set(cookie, signed, {
      path: "/api/ride",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.VERCEL !== undefined,
      maxAge,
    });
    return reply(project(state, user, false, Date.now()));
  }
  if (!saved?.success) return null;
  const user = saved.data;
  if (raw) {
    const cmd = schema.parse(raw);
    if (
      ["start", "stop", "rehearse"].includes(cmd.action) ||
      cmd.round !== user.round
    )
      return reply({ error: "Raundi nuk përputhet." }, 403);
    return reply(await submit(db, user.semester, user, cmd, user.practice));
  }
  const [row] = await db.execute(
    sql`select body from ${room(user.practice)} where semester=${user.semester} and expires>now()`,
  );
  const state = row?.body as State | undefined;
  if (!state || state.id !== user.round || state.until <= Date.now()) {
    jar.set(cookie, "", { path: "/api/ride", maxAge: 0 });
    return null;
  }
  return reply(project(state, user, false, Date.now()));
}
const initialized = new Set<boolean>();
async function handle(request: Request) {
  try {
    const session = await getCurrentSession();
    const id = getSessionIdentity(session);
    const raw =
      request.method === "POST"
        ? await request.json().catch(() => ({}))
        : undefined;
    if (
      (!id ||
        id.authMethod === "classroom" ||
        id.githubId !== process.env.PROFESSOR_GITHUB_ID) &&
      (!id || raw?.action === "visit" || (await cookies()).has(cookie))
    ) {
      const response = await guestRide(raw);
      if (response) return response;
    }
    if (!id) return reply({ error: "Hyr në portal për të vazhduar." }, 401);
    const { db } = await import("@/lib/db/client");
    const staff =
      id.authMethod !== "classroom" &&
      id.githubId === process.env.PROFESSOR_GITHUB_ID;
    if (staff) await requireStaff(session);
    const practice = new URL(request.url).searchParams.get("practice") === "1";
    if (
      (practice && !staff) ||
      (raw?.action === "rehearse" && !practice) ||
      (raw?.action === "start" && practice)
    )
      return reply({ error: "Zgjidh raundin përkatës." }, 403);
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
    const cmd = request.method === "POST" ? schema.parse(raw) : null;
    if (cmd && staff !== ["start", "rehearse", "stop"].includes(cmd.action))
      return reply({ error: "Veprim i palejuar." }, 403);
    if (!initialized.has(practice)) {
      if ((cmd?.action === "start" || cmd?.action === "rehearse") && staff) {
        await db.execute(
          sql`create table if not exists ${room(practice)}(semester uuid primary key references semesters(id) on delete cascade, body jsonb, expires timestamptz)`,
        );
      } else {
        const [table] = await db.execute(
          sql`select to_regclass(${"public." + tableName(practice)}) is not null as ready`,
        );
        if (!table.ready) return reply(project(null, user, staff, Date.now()));
      }
      initialized.add(practice);
    }
    if (!cmd) {
      const [rec] = await db.execute(
        sql`select body,expires<=now() as expired from ${room(practice)} where semester=${semester}`,
      );
      if (rec?.expired) {
        await db.execute(
          sql`delete from ${room(practice)} where semester=${semester} and expires<=now()`,
        );
        return reply(project(null, user, staff, Date.now()));
      }
      const snapshot = project(
        rec?.body as State | null,
        user,
        staff,
        Date.now(),
      );
      return reply(
        staff && snapshot.round?.rehearsal
          ? { ...snapshot, server: Date.now() }
          : snapshot,
      );
    }
    if (user) return reply(await submit(db, semester, user, cmd));
    const view = await db.transaction(async (tx) => {
      if (cmd.action === "start" || cmd.action === "rehearse")
        await tx.execute(
          sql`insert into ${room(practice)}(semester) values(${semester}) on conflict do nothing`,
        );
      const [rec] = await tx.execute(
        sql`select body from ${room(practice)} where semester=${semester} for update`,
      );
      const now = Date.now();
      let state = rec?.body as State | null;
      if (cmd.action === "start" || cmd.action === "rehearse") {
        if (state && state.until > now)
          throw new Rule("Një raund është aktiv.");
        state = {
          id: crypto.randomUUID(),
          version: 1,
          scope: cmd.scope ?? "both",
          invite: String(
            practice
              ? randomInt(90000000, 100000000)
              : randomInt(10000000, 90000000),
          ),
          rehearsal: cmd.action === "rehearse",
          until: now + (cmd.action === "rehearse" ? 12 : 90) * 60 * 1000,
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
        sql`update ${room(practice)} set body=${state ? JSON.stringify(state) : null}::jsonb,expires=${state ? new Date(state.until).toISOString() : null}::timestamptz where semester=${semester}`,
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
