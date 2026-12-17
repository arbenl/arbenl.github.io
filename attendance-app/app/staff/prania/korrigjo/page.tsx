import { sql } from "drizzle-orm";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { requireCurrentStaff } from "@/lib/auth/session";
import { CURRENT_COURSE } from "@/lib/attendance/current-course";
import { registrationNamesMatch } from "@/lib/attendance/normalize";

export const dynamic = "force-dynamic";
export const metadata = {title:"Korrigjimi i pranisë",robots:{index:false}};

const ids = z.object({hour:z.string().uuid(),source:z.string().uuid(),target:z.string().uuid(),manual:z.string().uuid()});
const contact = z.string().trim().toLowerCase().email().max(254).refine(s=>s.endsWith("@universitetiaab.com"));

export default async function Review({searchParams}:{searchParams:Promise<Record<string,string>>}) {
  const staff = await requireCurrentStaff().catch(()=>null);
  if(staff?.role!=="professor") notFound();
  const query=await searchParams;
  const {hour,source,target,manual}=ids.parse(query);
  if(new Set([source,target,manual]).size!==3) notFound();
  const {db}=await import("@/lib/db/client");
  const rows=await db.execute(sql`
    select r.id,r.full_name,r.student_id,c.title,c.semester_id,r.email,a.status
    from class_sessions c join semesters s on s.id=c.semester_id
    join roster r on r.semester_id=s.id
    left join attendance_records a on a.session_id=c.id and a.roster_id=r.id
    where c.id=${hour} and c.created_by=${staff.userId} and c.state='closed'
    and s.status='active' and s.title=${CURRENT_COURSE.title} and r.group_name=c.group_name
    and r.id in (${source},${target},${manual})`);
  const old=rows.find(r=>r.id===source),primary=rows.find(r=>r.id===target),added=rows.find(r=>r.id===manual);
  if(!old||!primary||!added||!registrationNamesMatch(String(old.full_name),String(primary.full_name))||
    String(old.student_id).replace(/^RE-/i,"")!==String(primary.student_id).replace(/^RE-/i,"")) notFound();
  if(old.status!=="present"||primary.status||added.status) redirect("/staff/prania?sessionId="+hour);
  const priorEmail=String(added.email);
  const semester=String(old.semester_id);
  const manualName=String(added.full_name);
  const sameName=String(primary.full_name);
  async function save(form:FormData) {
    "use server";
    const actor=await requireCurrentStaff();
    if(actor.role!=="professor") throw Error("Kërkohet profesori.");
    const email=contact.parse(form.get("email"));
    const {db}=await import("@/lib/db/client");
    const reason="Korrigjim i verifikuar nga profesori sipas indeksit dhe pranisë në klasë.";
    await db.transaction(async tx=>{
      const [slot]=await tx.execute(sql`select c.id from class_sessions c join semesters s on s.id=c.semester_id
        where c.id=${hour} and c.created_by=${actor.userId} and c.state='closed' and s.id=${semester}
        and s.status='active' and s.title=${CURRENT_COURSE.title} for update of c`);
      if(!slot) throw Error("Ora ka ndryshuar");
      const locked=await tx.execute(sql`select id,full_name from roster where semester_id=${semester}
        and id in (${source},${target},${manual}) order by id for update`);
      if(locked.length!==3 || locked.some(r=>!registrationNamesMatch(String(r.full_name),r.id===manual?manualName:sameName))) throw Error("Rikontrollo regjistrin");
      const [moved]=await tx.execute(sql`update attendance_records set roster_id=${target},verified_at=now(),verified_by=${actor.userId},
        correction_reason=${reason},updated_at=now() where session_id=${hour} and roster_id=${source} and status='present' returning id`);
      if(!moved) throw Error("Rikontrollo praninë");
      const [corrected]=await tx.execute(sql`update roster set email=${email},updated_at=now() where id=${manual} and email=${priorEmail} returning id`);
      if(!corrected) throw Error("Rikontrollo emailin");
      const [record]=await tx.execute(sql`insert into attendance_records(session_id,roster_id,status,verified_at,verified_by,correction_reason)
        values(${hour},${manual},'present',now(),${actor.userId},${reason}) returning id`);
      await tx.execute(sql`insert into audit_log(actor_user_id,action,subject_type,subject_id,reason,metadata) values
        (${actor.userId},'attendance.reassign','attendance_record',${moved.id},${reason},jsonb_build_object('from',${source}::uuid,'to',${target}::uuid)),
        (${actor.userId},'roster.email.correct','roster',${manual},${reason},'{}'),
        (${actor.userId},'attendance.manual','attendance_record',${record.id},${reason},'{"status":"present"}')`);
    });
    redirect("/staff/prania?sessionId="+hour);
  }
  return <main className="admin-shell staff-home"><section className="admin-section">
    <h1>Korrigjimi i pranisë</h1><p>{String(old.title)}</p>
    <p>{sameName} · Transfero praninë nga {String(old.student_id)} te {String(primary.student_id)}. Llogaritë mbeten të ndara.</p>
    <p>{manualName} · {String(added.student_id)} · Shto prani dhe korrigjo emailin.</p>
    <form action={save} className="student-form">
      <label htmlFor="institution">Emaili i konfirmuar i fakultetit</label>
      <input id="institution" className="student-control" type="email" name="email" required autoComplete="off" />
      <button className="admin-link" type="submit">Ruaj korrigjimet e verifikuara</button>
    </form>
  </section></main>
}
