"use client";

import { FormEvent, useEffect, useState } from "react";

import { CURRENT_COURSE, CURRENT_COURSE_SESSIONS } from "../lib/attendance/current-course";
import courseSchedule from "../lib/attendance/course-schedule.json";
import { getCourseMoment } from "../lib/attendance/course-lifecycle.mjs";
import { SessionAdmin } from "./session-admin";
import { CHECKIN_WINDOW_SECONDS } from "../lib/attendance/policy";

interface Semester {
  id: string;
  title: string;
  weekCount: number;
  status: "draft" | "active" | "archived";
}

interface CreatedSession {
  id: string;
  title: string;
}

interface ExistingSession extends CreatedSession {
  semesterTitle: string;
  kind: "lecture" | "lab";
  weekNumber: number;
  groupName: string;
  checkinEndsAt?: string | null;
  state: "draft" | "open" | "closed" | "cancelled";
}

interface ErrorBody {
  error?: { message?: string };
}

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json()) as T | ErrorBody;
  if (!response.ok) {
    throw new Error((body as ErrorBody).error?.message ?? "Kërkesa dështoi.");
  }
  return body as T;
}

export function SemesterAdmin({ initialSessionId, nowIso }: { initialSessionId?: string; nowIso?: string }) {
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [sessions, setSessions] = useState<ExistingSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadSemesters() {
    try {
      const [semesters, sessions] = await Promise.all([
        jsonRequest<Semester[]>("/api/semesters", { cache: "no-store" }),
        jsonRequest<ExistingSession[]>("/api/class-sessions", { cache: "no-store" }),
      ]);
      setSemesters(semesters);
      setSessions(sessions);
      setSelectedSessionId((current) => {
        if (current || sessions.length === 0) {
          return current;
        }
        const today = new Intl.DateTimeFormat("de-DE", {
          timeZone: "Europe/Belgrade",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(new Date());
        const todaysSessions = sessions.filter(({ title }) => title.startsWith(`${today} ·`));
        return todaysSessions.find(({ state }) => state === "open")?.id
          ?? todaysSessions.filter(s=>s.state==="closed").sort((a,b)=>(b.checkinEndsAt??"").localeCompare(a.checkinEndsAt??""))[0]?.id
          ?? todaysSessions.find(({ state }) => state === "draft")?.id
          ?? todaysSessions[0]?.id;
      });
      setMessage(null);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Paneli nuk mund të ngarkohet.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(async () => {
      try {
        await jsonRequest("/api/admin/course-setup", { method: "POST" });
        await loadSemesters();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Kalendari nuk mund të përgatitet.");
        setLoading(false);
      }
    });
  }, []);

  async function createSemester(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await jsonRequest<Semester>("/api/semesters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: form.get("title"),
          weekCount: Number(form.get("weekCount")),
        }),
      });
      formElement.reset();
      if (await loadSemesters()) {
        setMessage("Semestri u krijua.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Semestri nuk mund të krijohet.");
    }
  }

  async function importRoster(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const rows = String(form.get("rows") ?? "")
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(line.includes("\t") ? "\t" : ",").map((cell) => cell.trim()))
      .filter(([studentId]) => studentId?.toLocaleLowerCase("sq") !== "student id")
      .map(([studentId, fullName, groupName]) => ({ studentId, fullName, groupName }));
    if (!rows.length || rows.some((row) => !row.studentId || !row.fullName || !row.groupName)) {
      setMessage("Përdor një rresht për student: Student ID, Emri i plotë, Grupi.");
      return;
    }
    try {
      await jsonRequest("/api/roster/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ semesterId: form.get("semesterId"), rows }),
      });
      formElement.reset();
      if (await loadSemesters()) {
        setMessage(`${rows.length} studentë u importuan në një transaksion.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Regjistri nuk mund të importohet.");
    }
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const created = await jsonRequest<CreatedSession>("/api/class-sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          semesterId: form.get("semesterId"),
          weekNumber: Number(form.get("weekNumber")),
          kind: form.get("kind"),
          groupName: form.get("groupName"),
          title: form.get("title"),
        }),
      });
      setSelectedSessionId(created.id);
      window.history.replaceState(null, "", `/staff?sessionId=${encodeURIComponent(created.id)}`);
      formElement.reset();
      if (await loadSemesters()) {
        setMessage("Sesioni u krijua. Jep arsyen dhe hape kur të fillojë ora.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sesioni nuk mund të krijohet.");
    }
  }

  const moment = getCourseMoment(courseSchedule, nowIso ? new Date(nowIso) : new Date());
  const liveSession = sessions.find(item => item.semesterTitle === CURRENT_COURSE.title && item.state === "open");
  const currentTime = new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:courseSchedule.timeZone}).format(nowIso ? new Date(nowIso) : new Date());
  const currentSlot = moment.status === "today" ? CURRENT_COURSE_SESSIONS.filter(s=>s.weekNumber===moment.nextWeek?.week && s.startTime<=currentTime).sort((a,b)=>b.startTime.localeCompare(a.startTime))[0] : undefined;
  const focusWeek = liveSession?.weekNumber ?? moment.nextWeek?.week ?? null;
  const lectures = CURRENT_COURSE_SESSIONS.filter(item => item.kind === "lecture" && (item.groupName === CURRENT_COURSE.groupName || item.groupName === "G1"));
  const activeSemesters = semesters.filter(({ status }) => status === "active");

  function renderWeek(lecture: typeof lectures[number]) {
    const historicalShared = lecture.weekNumber >= 3 ? sessions.find(item =>
      item.semesterTitle === CURRENT_COURSE.title && item.weekNumber === lecture.weekNumber &&
      item.kind === "lecture" && item.groupName === CURRENT_COURSE.groupName && item.state !== "draft") : undefined;
    return <article className="semester-row" key={lecture.weekNumber}>
      <div><strong>Java {lecture.weekNumber} · {lecture.title.split(" · ")[0]}</strong></div>
      {historicalShared && <a className="admin-link" href={historicalShared.state === "open"
        ? `/staff/project/${historicalShared.id}` : `/staff?sessionId=${historicalShared.id}#session-admin-title`}>
        Ligjëratë historike · G1 + G2 · hap regjistrin
      </a>}
      {CURRENT_COURSE_SESSIONS.filter(item => item.weekNumber === lecture.weekNumber && !(historicalShared && item.kind === "lecture"))
        .sort((left,right) => left.startTime.localeCompare(right.startTime)).map(planned => {
          const existing = sessions.find(item => item.semesterTitle === CURRENT_COURSE.title && item.weekNumber === planned.weekNumber && item.kind === planned.kind && (item.groupName === planned.groupName ||
            planned.kind === "lecture" && planned.weekNumber <= 2 && planned.groupName === CURRENT_COURSE.groupName && item.groupName === "G1"));
          const finished = existing?.state === "closed" || existing?.state === "cancelled";
          const live = existing?.state === "open";
          const href = finished ? `/staff?sessionId=${existing.id}#session-admin-title` : live ? `/staff/project/${existing.id}` : `/staff/qr?week=${planned.weekNumber}&kind=${planned.kind}${planned.groupName === CURRENT_COURSE.groupName ? "" : `&group=${planned.groupName}`}`;
          return <a data-priority={live || (!finished && !liveSession && currentSlot===planned) ? "yes" : undefined} title={finished ? "Ora ka përfunduar. Hap regjistrin e kësaj ore." : live ? "Shfaq kodin e orës që është e hapur." : "Hap kodin vetëm kur klasa është gati."} className="admin-link" key={`${planned.kind}-${planned.groupName}`} href={href}>
            {finished ? "Regjistri " : live ? "Kodi aktiv · " : "Kodi · "}{planned.kind === "lecture" ? `Ligjëratë · ${planned.groupName === CURRENT_COURSE.groupName ? "G1 + G2" : planned.groupName}` : `Ushtrime · ${planned.groupName}`} <span className="qr-time">{planned.startTime}</span>
            {finished && <span className="session-link-status">{existing.state === "cancelled" ? "E anuluar" : "E mbyllur"}</span>}
          </a>;
        })}
    </article>;
  }

  return (
    <div className="admin-stack">
      {loading ? <p role="status">Duke ngarkuar panelin…</p> : null}
      {message ? <p className="admin-message" role="status">{message}</p> : null}

      <section className="admin-section" aria-labelledby="course-qr-title">
        <h2 id="course-qr-title">Hap kodin e pranisë</h2>
        <p>Hape kodin kur klasa të jetë gati. Regjistrimi zgjat {CHECKIN_WINDOW_SECONDS / 60} minuta.</p>
        {focusWeek ? <div className="semester-list" data-current-qr-week={focusWeek}>
          <p>{liveSession ? "Orë e hapur" : moment.status === "today" ? "Ora e sotme" : "Ora e radhës"} · Java {focusWeek}</p>
          {lectures.filter(item => item.weekNumber === focusWeek).map(renderWeek)}
        </div> : <p>Orari i semestrit përfundoi. Për orë zëvendësuese përdor administrimin manual.</p>}
        <details><summary>Si funksionon regjistrimi?</summary>
          <p>Studentët e të dy grupeve mund ta shkruajnë kodin 4-shifror ose ta skanojnë QR-në. Ata që nuk kanë GitHub përdorin emailin e regjistruar. Pas konfirmimeve mund ta mbyllësh orën nga regjistri. Pas skadimit serveri e mbyll automatikisht regjistrimin.</p>
        </details>
        <details className="calendar-history">
          <summary>Javët e tjera · Kalendari i plotë</summary>
          <p>Orët e kaluara dhe të ardhshme mbeten këtu. Hap kodin vetëm kur klasa është gati; për orët e mbyllura hapet regjistri.</p>
          <div className="semester-list">{lectures.filter(item => item.weekNumber !== focusWeek).map(renderWeek)}</div>
        </details>
      </section>
      {selectedSessionId ? <SessionAdmin key={selectedSessionId} sessionId={selectedSessionId} /> : null}
      <details className="admin-manual-tools">
        <summary>Regjistri i studentëve, eksportet dhe administrimi</summary>
        <p><a className="admin-link" href="/staff/report">Raporti sipas javëve · Prezent Po/Jo</a></p>
      <section className="admin-section" aria-labelledby="semesters-title">
        <h2 id="semesters-title">Semestrat</h2>
        <p>Semestri aktual dhe kalendari 15-javor sinkronizohen automatikisht.</p>
        <div className="semester-list">
          {semesters.map((semester) => (
            <SemesterRow key={semester.id} semester={semester} onChanged={async () => { await loadSemesters(); }} onError={setMessage} />
          ))}
        </div>
      </section>

      <div className="admin-grid">
        <section className="admin-section" aria-labelledby="roster-title">
          <h2 id="roster-title">Importo regjistrin</h2>
          <form className="admin-form" onSubmit={importRoster}>
            <label htmlFor="roster-semester">Semestri</label>
            <select id="roster-semester" name="semesterId" required>
              {semesters.filter(({ status }) => status !== "archived").map((semester) => (
                <option key={semester.id} value={semester.id}>{semester.title}</option>
              ))}
            </select>
            <label htmlFor="roster-rows">Student ID, Emri i plotë, Grupi</label>
            <textarea id="roster-rows" name="rows" rows={7} placeholder="12345, Arta Kola, G1" required />
            <button type="submit">Importo të gjithë rreshtat</button>
          </form>
        </section>

        <section className="admin-section" aria-labelledby="new-session-title">
          <h2 id="new-session-title">Ndryshime manuale</h2>
          <details className="admin-manual-tools">
            <summary>Orë zëvendësuese ose semestër tjetër</summary>
            <h3>Krijo sesion shtesë</h3>
            <form className="admin-form" onSubmit={createSession}>
              <label htmlFor="session-semester">Semestri aktiv</label>
              <select id="session-semester" name="semesterId" required>
                <option value="">Zgjidh</option>
                {activeSemesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.title}</option>)}
              </select>
              <label htmlFor="session-title">Titulli</label>
              <input id="session-title" name="title" maxLength={200} required />
              <label htmlFor="session-week">Java</label>
              <input id="session-week" name="weekNumber" type="number" min={1} max={52} required />
              <label htmlFor="session-kind">Lloji</label>
              <select id="session-kind" name="kind"><option value="lecture">Ligjëratë</option><option value="lab">Ushtrime</option></select>
              <label htmlFor="session-group">Grupi</label>
              <input id="session-group" name="groupName" maxLength={100} defaultValue="G1" required />
              <button type="submit">Krijo sesionin</button>
            </form>
            <h3>Krijo semestër tjetër</h3>
            <form className="admin-form" onSubmit={createSemester}>
              <label htmlFor="semester-title">Titulli</label>
              <input id="semester-title" name="title" maxLength={200} required />
              <label htmlFor="semester-weeks">Javë</label>
              <input id="semester-weeks" name="weekCount" type="number" min={1} max={52} defaultValue={15} required />
              <button type="submit">Krijo semestrin</button>
            </form>
          </details>
        </section>
      </div>

      <section className="admin-section" aria-labelledby="existing-sessions-title">
        <h2 id="existing-sessions-title">Sesionet ekzistuese</h2>
        {!loading && sessions.length === 0 ? <p>Nuk ka sesione.</p> : null}
        <div className="semester-list">
          {sessions.map((session) => (
            <article className="semester-row" key={session.id}>
              <div>
                <strong>{session.title}</strong>
                <span>{session.semesterTitle} · Java {session.weekNumber} · {session.groupName} · {session.state}</span>
              </div>
              <a href={`/staff?sessionId=${encodeURIComponent(session.id)}`}>Menaxho {session.title}</a>
            </article>
          ))}
        </div>
      </section>

      </details>
    </div>
  );
}

function SemesterRow({
  semester,
  onChanged,
  onError,
}: {
  semester: Semester;
  onChanged: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [reason, setReason] = useState("");

  async function transition() {
    const state = semester.status === "draft" ? "active" : "archived";
    if (!reason.trim()) {
      onError("Aktivizimi dhe arkivimi kërkojnë arsye auditi.");
      return;
    }
    try {
      await jsonRequest(`/api/semesters/${semester.id}/state`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state, reason: reason.trim() }),
      });
      setReason("");
      await onChanged();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Gjendja nuk mund të ndryshohet.");
    }
  }

  return (
    <article className="semester-row">
      <div><strong>{semester.title}</strong><span>{semester.weekCount} javë · {semester.status}</span></div>
      <a href={`/api/semesters/${semester.id}/export`} download>Eksporto CSV</a>
      <a href={`/api/semesters/${semester.id}/roster`} download>Regjistri me email · privat</a>
      {semester.status !== "archived" ? (
        <>
          <label className="sr-only" htmlFor={`semester-reason-${semester.id}`}>Arsyeja për {semester.title}</label>
          <input
            id={`semester-reason-${semester.id}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Arsye auditi"
            maxLength={500}
          />
          <button type="button" onClick={() => void transition()}>
            {semester.status === "draft" ? "Aktivizo" : "Arkivo"}
          </button>
        </>
      ) : null}
    </article>
  );
}
