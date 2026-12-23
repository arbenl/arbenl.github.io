import {gradebook} from "./gradebook";
import {loadGradedWork} from "./submissions";
import { summarizeAttendance, type SessionEvidence } from "./gradebook-attendance";
import { sql } from "drizzle-orm";
import { CURRENT_COURSE } from "./current-course";
import { getSubmissionAccounts } from "./submission-accounts";
import type { Profile, Values } from "./gradebook";
import type { StaffIdentity } from "../auth/session";
const database = async () => (await import("../db/client")).db;
export async function readRoster(staff: StaffIdentity) {
  return courseProfiles(staff.githubId);
}
export async function verifiedEmailMarks(id:string, email:string) {
 const db=await database()
 const matches=await db.execute(sql`select r.id from roster r join semesters s on s.id=r.semester_id where r.id=${id} and s.title=${CURRENT_COURSE.title} and s.status='active' and lower(trim(r.email))=${email} and r.group_name in ('G1','G2') and not exists(select 1 from staff f where f.user_id=r.user_id)`)
 if(matches.length!==1)return null
 const [profiles,work]=await Promise.all([courseProfiles(process.env.PROFESSOR_GITHUB_ID!),loadGradedWork().catch(()=>null)])
 const row=gradebook(profiles,work).rows.find(r=>r.id===id)
 return row?{marks:[row.lab,...row.points],total:row.total,partial:row.partial}:null
}
async function courseProfiles(professorId:string) {
  const db = await database();
  const semesters = await db.execute(
    sql`select id from semesters where title=${CURRENT_COURSE.title} and status='active'`,
  );
  if (semesters.length !== 1) throw Error("semester");
  const semester = String(semesters[0].id);
  const profiles =
    await db.execute(sql`select r.id,r.full_name,r.group_name,r.student_id,u.github_id,u.github_username
 from roster r left join users u on u.id=r.user_id where r.semester_id=${semester} and (u.github_id is null or u.github_id<>${professorId}) order by r.full_name,r.id`);
  const attendance = await db.execute(sql`
    select c.week_number as week, c.kind, c.group_name as "group",
           a.roster_id as "rosterId", a.status
    from class_sessions c
    left join attendance_records a on a.session_id=c.id and a.status in ('present','excused')
    where c.semester_id=${semester} and c.state='closed'
    order by c.week_number,c.kind,c.group_name
  `) as unknown as SessionEvidence[];
  const aliases = await getSubmissionAccounts(semester);
  const results = await db.execute(
    sql`select a.roster_id,a.week_number,max(a.score) as score from colloquium_attempts a join colloquium_rooms c on c.id=a.room_id where a.semester_id=${semester} and c.deadline<=clock_timestamp() and a.score is not null group by a.roster_id,a.week_number having count(*)=1`,
  );
  const [ready] = await db.execute(
    sql`select to_regclass('public.course_grade_entries') is not null as ok`,
  );
  const grades = ready.ok
    ? await db.execute(
        sql`select distinct on (roster_id) roster_id,revision,marks from course_grade_entries where semester_id=${semester} order by roster_id,revision desc`,
      )
    : [];
  return profiles.map((p): Profile => {
    const g = grades.find((g) => g.roster_id === p.id);
    return {
      id: String(p.id),
      attendance: summarizeAttendance(attendance, String(p.id), String(p.group_name)),
      name: String(p.full_name),
      group: String(p.group_name),
      index: String(p.student_id),
      login: p.github_username ? String(p.github_username) : null,
      accounts: [
        ...(p.github_id ? [String(p.github_id)] : []),
        ...aliases.filter((a) => a.rosterId === p.id).map((a) => a.githubId),
      ],
      tests: [7, 12].map((w) => {
        const t = results.find(
          (t) => t.roster_id === p.id && Number(t.week_number) === w,
        );
        return t ? Number(t.score) : null;
      }),
      manual: g ? (g.marks as Values) : [null, null, null, null],
      version: Number(g?.revision ?? 0),
    };
  });
}
// Append-only professor overrides. Do not modify exam attempts, attendance or GitHub records.
export async function saveMarks(
  staff: StaffIdentity,
  id: string,
  version: number,
  marks: Values,
) {
  const db = await database();
  return db.transaction(async (tx) => {
    const [target] = await tx.execute(
      sql`select r.semester_id from roster r join semesters s on s.id=r.semester_id left join users u on u.id=r.user_id where r.id=${id} and s.title=${CURRENT_COURSE.title} and s.status='active' and (u.github_id is null or u.github_id<>${staff.githubId}) for update of r`,
    );
    if (!target) return false;
    await tx.execute(
      sql`create table if not exists course_grade_entries (semester_id uuid not null references semesters(id),roster_id uuid not null references roster(id),revision integer not null,marks jsonb not null,editor uuid not null references users(id),created_at timestamptz not null default now(),primary key(semester_id,roster_id,revision))`,
    );
    // Older clients only post four fields. Preserve any exercise override.
    if(marks.length===4){
      const [previous]=await tx.execute(sql`select marks from course_grade_entries where semester_id=${target.semester_id} and roster_id=${id} and revision=${version}`)
      const lab=(previous?.marks as Values|undefined)?.[4]
      if(lab!=null)marks=[...marks,lab]
    }
    const inserted = await tx.execute(
      sql`insert into course_grade_entries(semester_id,roster_id,revision,marks,editor) select ${target.semester_id},${id},${version + 1},${JSON.stringify(marks)}::jsonb,${staff.userId} where (select coalesce(max(revision),0) from course_grade_entries where semester_id=${target.semester_id} and roster_id=${id})=${version} on conflict do nothing returning revision`,
    );
    return inserted.length === 1;
  });
}

// Only accept the server-resolved membership of the current viewer.
export async function readOwnMarks(report: {viewerIsStaff:boolean;viewerRosterId:string|null;students:{rosterId:string}[]}):Promise<Values>{
 const id=report.viewerRosterId
 if(report.viewerIsStaff||!id||report.students.length!==1||report.students[0].rosterId!==id) throw Error('membership')
 const db=await database()
 const [table]=await db.execute(sql`select to_regclass('public.course_grade_entries') is not null as ok`)
 if(!table.ok)return [null,null,null,null]
 const [entry]=await db.execute(sql`select g.marks from course_grade_entries g
 join roster r on r.id=g.roster_id and r.semester_id=g.semester_id
 join semesters s on s.id=r.semester_id
 where r.id=${id} and s.title=${CURRENT_COURSE.title} and s.status='active'
 order by g.revision desc limit 1`)
 return entry ? entry.marks as Values : [null,null,null,null]
}
