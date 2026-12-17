import {sql} from "drizzle-orm";
import {requireCurrentStaff, AuthorizationError} from "@/lib/auth/session";
import {CURRENT_COURSE} from "@/lib/attendance/current-course";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  try{await requireCurrentStaff()}catch(error){
    if(error instanceof AuthorizationError)return new Response(null,{status:403});
    throw error;
  }
  const week=Number(new URL(request.url).searchParams.get("week"));
  if(!Number.isInteger(week)||week<1||week>CURRENT_COURSE.weekCount)return new Response(null,{status:400});
  const {db}=await import("@/lib/db/client");
  // A completed identity check alone is never evidence of a confirmed attendance.
  const rows=await db.execute(sql`
    select c.title,c.state,c.checkin_ends_at,
      count(distinct a.roster_id) filter(where a.status='present') as confirmed,
      count(distinct a.roster_id) filter(where a.status in ('excused','rejected')) as reviewed,
      count(distinct cr.roster_id) as classroom_logins,
      coalesce(json_agg(json_build_object('name',r.full_name,'index',r.student_id,'time',cr.created_at))
        filter(where cr.id is not null and a.id is null),'[]'::json) as unconfirmed
    from class_sessions c join semesters s on s.id=c.semester_id
    join roster r on r.semester_id=c.semester_id
    left join attendance_records a on a.session_id=c.id and a.roster_id=r.id
    left join classroom_registrations cr on cr.session_id=c.id and cr.roster_id=r.id
    where s.title=${CURRENT_COURSE.title} and s.status='active' and c.week_number=${week}
    group by c.id order by c.checkin_ends_at desc nulls last
  `);
  return Response.json(rows,{headers:{"Cache-Control":"private, no-store","Vary":"Cookie",
    "Content-Disposition":`attachment; filename="prania-kontroll-java-${week}.json"`}});
}
