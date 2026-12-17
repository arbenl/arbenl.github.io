"use client";

import { indexWarning } from "../lib/attendance/profile-keys";
import { signIn } from "next-auth/react";
import { type FormEvent, useEffect, useState } from "react";

const registrationErrors: Record<string, string> = {
  invalid_qr: "QR-ja ka skaduar ose nuk është më aktive. Skano QR-në e re të profesorit.",
  similar_index: indexWarning,
  profile_conflict: "Të dhënat nuk përputhen me profilin ekzistues. Kontrollo emrin, indeksin dhe emailin ose kërko ndihmën e profesorit.",
  invalid_registration: "Kontrollo emrin, mbiemrin, indeksin, grupin dhe emailin para se të provosh sërish.",
  staff_forbidden: "Kjo hyrje është vetëm për studentët. Profesori hyn nga faqja e mbrojtur me GitHub.",
  rate_limited: "Prit pak para se të provosh sërish. Nëse QR-ja skadon, skano QR-në e re të profesorit.",
  classroom_unavailable: "Regjistrimi është përkohësisht i padisponueshëm. Kërko ndihmën e profesorit.",
};

interface ClassroomLoginProps {
  week?: number;
  token: string;
  onAuthenticated: (acceptedToken: string) => void;
}

export function ClassroomLogin({ token, week, onAuthenticated }: ClassroomLoginProps) {
  const [readiness, setReadiness] = useState<"loading" | "ready" | "unavailable">("loading");
  const [readinessAttempt,setReadinessAttempt]=useState(0);
  const [submitting, setSubmitting] = useState(false);
  const isPin = token.length === 4;
  const [replacement, setReplacement] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/classroom/status", { cache: "no-store" })
      .then(async (response) => {
        const body = response.ok ? await response.json() as { enabled?: boolean } : null;
        if (active) setReadiness(body?.enabled === true ? "ready" : "unavailable");
      })
      .catch(() => { if (active) setReadiness("unavailable"); });
    return () => { active = false; };
  }, [readinessAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    setSubmitting(true);
    setMessage(null);
    try {
      const result = await signIn("classroom", {
        redirect: false,
        token: replacement ?? token,
        ...(week ? {week:String(week)} : {}),
        email: String(data.get("email") ?? "").trim(),
        firstName: String(data.get("firstName") ?? "").trim(),
        lastName: String(data.get("lastName") ?? "").trim(),
        studentId: String(data.get("studentId") ?? "").trim(),
        groupName: String(data.get("groupName") ?? ""),
      });
      if (result?.ok && !result.error) {
        onAuthenticated(replacement ?? token);
      } else {
        const error = result?.error ?? "";
        if (isPin && error === "invalid_qr") {
          setReplacement("");
          setMessage("Kodi është i gabuar ose ka skaduar. Shkruaj kodin aktiv të kësaj jave më poshtë. Të dhënat e tua janë ende në formular.");
        } else if (isPin && error === "rate_limited") {
          setMessage("Prit pak para se të provosh sërish. Nëse kodi skadon, kërko rihapjen nga profesori.");
        } else if (isPin && (!Object.hasOwn(registrationErrors, error) || error === "classroom_unavailable")) {
          setMessage("Hyrja nuk u krye. Kontrollo indeksin, emailin e regjistrimit të parë dhe kodin aktiv. Nëse problemi vazhdon, njofto profesorin.");
        } else {
          setMessage(registrationErrors[error] ?? "Hyrja nuk u krye. Kontrollo të dhënat dhe skano QR-në e re të profesorit.");
        }
      }
    } catch {
      setMessage(isPin ? "Lidhja dështoi. Kontrollo internetin dhe provo përsëri me kodin aktiv." : "Lidhja dështoi. Provo sërish; nëse QR-ja ka skaduar, skano QR-në e re të profesorit.");
    } finally {
      setSubmitting(false);
    }
  }

  if (readiness === "loading") return <p role="status">Duke kontrolluar regjistrimin…</p>;
  if (readiness === "unavailable") return <div><p role="alert">Regjistrimi është përkohësisht i padisponueshëm. Kontrollo internetin dhe provo përsëri.</p><button className="student-control" type="button" onClick={()=>{setReadiness("loading");setReadinessAttempt(n=>n+1);}}>Provo përsëri</button></div>;

  return <form aria-label={token.length===4 ? "Regjistrohu me kod" : "Regjistrohu me QR"} className="student-form" onSubmit={submit}>
    <h2>Hyr me të dhënat e studentit</h2>
    <p className="form-guidance">Nëse ke profil, shkruaj indeksin dhe emailin e regjistrimit të parë. Mos krijo profil tjetër. Pranohet emaili i fakultetit ose privat; nuk duhet fjalëkalim apo kod emaili.</p>
    <label htmlFor="classroom-firstName">Emri</label>
    <input id="classroom-firstName" name="firstName" autoComplete="given-name" maxLength={100} className="student-control" required disabled={submitting} />
    <label htmlFor="classroom-lastName">Mbiemri</label>
    <input id="classroom-lastName" name="lastName" autoComplete="family-name" maxLength={100} className="student-control" required disabled={submitting} />
    <label htmlFor="classroom-studentId">Student ID</label>
    <input id="classroom-studentId" name="studentId" autoComplete="off" inputMode="text" maxLength={100} className="student-control" required disabled={submitting} autoCapitalize="none" spellCheck={false} aria-describedby="index-format" />
      <small id="index-format">Përdor indeksin e plotë, me të njëjtat shkronja të mëdha e të vogla, viza dhe pjerrëse si në regjistrimin e parë.</small>
    <label htmlFor="classroom-groupName">Grupi i ushtrimeve</label>
    <select id="classroom-groupName" name="groupName" className="student-control" required disabled={submitting}>
      <option value="">Zgjidh grupin tënd</option>
      <option value="G1">Grupi 1 · 14:45</option>
      <option value="G2">Grupi 2 · 18:15</option>
    </select>
    <label htmlFor="classroom-email">Emaili i fakultetit ose emaili privat</label>
    <input id="classroom-email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={254} aria-describedby="classroom-email-help" className="student-control" required disabled={submitting} />
    <p id="classroom-email-help" className="form-guidance">Përdor emailin tënd dhe kontrolloje para ruajtjes. Përdor të njëjtin shfletues dhe shmang dritaren private. Nëse je nga grupi tjetër, mund të regjistrohesh në këtë orë.</p>
    {message ? <p role="alert">{message} Nëse nuk arrin të hysh, kërko nga profesori ta kontrollojë indeksin dhe praninë në regjistër.</p> : null}
    {replacement !== null && <>
      <label htmlFor="retry-pin">Kodi i ri 4-shifror</label>
      <input id="retry-pin" className="student-control" type="text" inputMode="numeric" autoComplete="off"
        required pattern="[0-9]{4}" maxLength={4} disabled={submitting} value={replacement}
        onChange={event => setReplacement(event.target.value.replace(/[^0-9]/g, "").slice(0,4))} />
    </>}
    <button className="student-control primary-action" type="submit" disabled={submitting}>{submitting ? "Duke regjistruar…" : "Regjistrohu dhe konfirmo vijueshmërinë"}</button>
  </form>;
}
