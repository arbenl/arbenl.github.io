"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import courseSchedule from "../lib/attendance/course-schedule.json";
import { getCourseMoment } from "../lib/attendance/course-lifecycle.mjs";
import { RideScene } from "./ride-scene";
import { SemesterAdmin } from "./semester-admin";

export function StaffWorkspace({initialNow,initialSessionId}: {initialNow:string;initialSessionId?:string}) {
  // Start with the server-rendered instant so hydration stays stable at midnight.
  const [clock,setClock]=useState(()=>new Date(initialNow));
  useEffect(()=>{
    if (window.location.hash === "#course-qr-title") {
      window.location.replace("/staff/oret");
      return;
    }
    const update=()=>setClock(new Date());
    const timer=setInterval(update,60_000);
    const visible=()=>{if(!document.hidden)update();};
    document.addEventListener("visibilitychange",visible);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
  },[]);
  const moment=getCourseMoment(courseSchedule,clock);
  const focus=moment.nextWeek;
  const site="https://arbenl.github.io";
  return <>
      {focus ? <section className="admin-section course-focus" data-focus-week={focus.week} aria-labelledby="staff-focus-title">
        <RideScene/>
        <p className="eyebrow">{moment.status === "today" ? "Sot" : "Ora e radhës"} · {focus.date.split("-").reverse().join(".")}</p>
        <h2 id="staff-focus-title">Java {focus.week} · {focus.title}</h2>
        <nav className="course-actions" aria-label="Materialet e orës së radhës">
          <a className="admin-link" href={site + focus.weekUrl}>Hap javën {focus.week}</a>
          {focus.lectureUrl && <a className="secondary-link" href={site + focus.lectureUrl}>Ligjërata</a>}
          {focus.labUrl && <a className="secondary-link" href={site + focus.labUrl}>Udhëzuesi</a>}
          {focus.labUrl && <a className="secondary-link" href={site+focus.weekUrl+"prezantimi-ushtrimeve.html"}>Ushtrimet në projektor</a>}
          {focus.week===15 && <a className="admin-link" href="/staff/rideshare">RideShare · Projektori</a>}
          {focus.week===14 && <a className="secondary-link" href={site+focus.weekUrl+"demo.html"}>Demonstrimi</a>}
          {focus.week === 12 && <Link className="admin-link" href="/staff/colloquium?test=2">Kolokviumi II · Grupet dhe fillimi</Link>}
          {focus.week === 7 && <Link className="admin-link" href="/staff/colloquium">Kolokviumi I · Grupet dhe fillimi</Link>}
        </nav>
        {!focus.lectureUrl && <p>Plani i javës është publikuar. Prezantimi ende nuk është shtuar.</p>}
      </section> : <section className="admin-section"><h2>Orari i semestrit përfundoi</h2><p>Regjistrat, rezultatet dhe materialet mbeten të arritshme nga kalendari dhe historiku.</p></section>}
    <SemesterAdmin key={initialSessionId} initialSessionId={initialSessionId} nowIso={clock.toISOString()} />
      <details className="admin-section course-history">
        <summary>Historiku · Vlerësimet dhe materialet e javëve të kaluara</summary>
        <nav className="course-actions" aria-label="Historiku i lëndës">
          <a className="secondary-link" href={site+"/lendet/2026-2027/mobile/#javet"}>Të gjitha javët</a>
          <Link className="secondary-link" href="/staff/colloquium/preview?test=2">Provë private e Kollokviumit II</Link>
          <Link className="secondary-link" href="/staff/colloquium#cq-results">Kolokviumi I · Java 7 · Rezultatet dhe grupet</Link>
          <Link className="secondary-link" href="/staff/colloquium/preview">Provë private e Kolokviumit I</Link>
          <Link className="secondary-link" href="/staff/materials/week-07">Java 7 · Arkiva e materialeve të profesorit</Link>
          <Link className="secondary-link" href="/staff/colloquium?test=2">Kolokviumi II · 3 dhjetor · Grupet dhe rezultatet</Link>
        </nav>
      </details>
  </>;
}
