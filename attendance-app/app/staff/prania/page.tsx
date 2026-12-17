import {redirect} from "next/navigation";
import {AuthorizationError, getCurrentSession, requireStaff} from "../../../lib/auth/session";
import {attendanceService} from "../../../lib/attendance/service";
import {CURRENT_COURSE} from "../../../lib/attendance/current-course";
import {PrintList,Reopen} from "./print";
import "./list.css";

export const dynamic="force-dynamic";
export const metadata={title:"Të pranishmit · AAB",robots:{index:false}};
const localTime = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Belgrade",timeStyle:"medium"});

export default async function AttendanceList({searchParams}:{searchParams:Promise<{sessionId?:string}>}){
  const {sessionId}=await searchParams;
  const viewer=await getCurrentSession();
  try { await requireStaff(viewer); }
  catch(error){
    if(error instanceof AuthorizationError){
      const dest="/staff/prania"+(sessionId?"?sessionId="+encodeURIComponent(sessionId):"");
      redirect("/signin?callbackUrl="+encodeURIComponent(dest));
    }
    throw error;
  }
  const sessions=(await attendanceService.listClassSessions(viewer))
    .filter(s=>s.semesterTitle===CURRENT_COURSE.title && ["open","closed"].includes(s.state))
    .sort((a,b)=>(b.checkinEndsAt??"").localeCompare(a.checkinEndsAt??""));
  const selected=sessionId?sessions.find(s=>s.id===sessionId):sessions[0];
  if(!selected)return <main className="presence"><a href="/staff">← Paneli i profesorit</a> · <a href="/staff/prania">Hap listën e fundit</a><h1>Nuk ka orë të hapur ose të mbyllur për këtë përzgjedhje.</h1></main>;
  const {records,session}=await attendanceService.getSessionRecords(viewer,selected.id);
  const present=records.filter(r=>r.status==="present").sort((a,b)=>a.fullName.localeCompare(b.fullName,"sq"));
  return <main className="presence" id="permbajtja-kryesore">
    <nav><a href="/staff">← Paneli i profesorit</a>
      <a href={`/staff?sessionId=${selected.id}#session-admin-title`}>Regjistri i plotë</a>
      {present.length>0 && <PrintList/>}
    </nav>
    <form action="/staff/prania">
      <label htmlFor="ora">Zgjidh orën</label>
      <select name="sessionId" id="ora" defaultValue={selected.id}>
        {sessions.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
      </select><button type="submit">Shfaq listën</button>
    </form>
    <article>
      <b>AAB · Programimi për Pajisje Mobile · 2026/2027</b>
      <h1>Lista e të pranishmëve</h1>
      <p>{session.title}</p>
      <h2>{present.length} të pranishëm · {session.state==="open"?"Regjistrimi vazhdon":"Ora e mbyllur"}</h2>
      {session.state==="open" && <a href={`/staff/project/${selected.id}`}>Shiko konfirmimet drejtpërdrejt →</a>}
      {session.state==="closed" && <Reopen id={selected.id}/>}
      <table><thead><tr><th>Nr.</th><th>Emri dhe mbiemri</th><th>Indeksi</th><th>Grupi</th><th>Ora</th></tr></thead>
        <tbody>{present.map((r,i)=><tr key={r.rosterId}><td>{i+1}</td><td>{r.fullName}</td><td>{r.studentId}</td><td>{r.groupName}</td><td>{r.recordedAt?localTime.format(new Date(r.recordedAt)):"—"}</td></tr>)}</tbody>
      </table>
      <a download href={`/api/staff/attendance-review?week=${session.weekNumber}`}>Shkarko kontrollin e hyrjeve pa konfirmim</a>
      <p>Grupi tregon regjistrimin e studentit. Orari sipas kohës së Prishtinës.</p>
    </article>
  </main>;
}
