"use client";
import { useState, type ReactNode } from "react";
import { StaffSubmissionAccount } from "./staff-submission-account";
import type { ProgressCard } from "../lib/attendance/progress";
import { searchKey as normalize } from "../lib/attendance/profile-keys";
import { gradedWeeks } from "../lib/attendance/gradebook";
interface StudentProgressProps {
  cards: ProgressCard[];
  viewerId: string | null;
  isStaff?: boolean;
  selfTools?: ReactNode;
}
function StudentAssignments({ card, own }: { card: ProgressCard; own: boolean }) {
  const verified = card.submissionAccess === "available";
  const completed = card.work.filter((week) => week.submission);
  const remaining = card.work.filter((week) => week.known && !week.submission).sort((a,b)=>Number(gradedWeeks.includes(b.week))-Number(gradedWeeks.includes(a.week)));
  const renderWeeks = (weeks: ProgressCard["work"]) => (
    <ul className="progress-work">
      {weeks.map((week) => (
        <li key={week.week} className={!week.known ? "work-unknown" : week.submission ? "work-done" : "work-missing"}>
          <small>{gradedWeeks.includes(week.week) ? "Me pikë · deri në 3" : "Pa pikë"}</small><br />
          {week.submission ? (
            <>
              <a href={week.submission.url}>Java {week.week} · ✓ Dorëzuar</a>
              {own && week.repositoryUrl && (
                <>
                  <br />
                  <a href={week.repositoryUrl} aria-label={`Hap detyrën e Javës ${week.week}`}>
                    Hap detyrën
                  </a>
                </>
              )}
            </>
          ) : (
            <>
              <a href={`https://arbenl.github.io/lendet/2026-2027/mobile/java-${String(week.week).padStart(2, "0")}/`}>
                Java {week.week} · Materialet
              </a>
              <br />
              <small>
                {week.known ? "Pa dorëzim të gjetur" : card.submissionAccess === "unlinked" ? "GitHub i palidhur" : "Dorëzimi nuk mund të verifikohet tani"}
              </small>
            </>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="student-assignments-heading">
      <h3 id="student-assignments-heading">{own ? "Detyrat e mia sipas javëve" : "Detyrat sipas javëve"}</h3>
      {own && verified ? (
        <>
          <p>{completed.length} nga {card.work.length} javë të dorëzuara deri sot.</p>
          <h4>Javët e dorëzuara ({completed.length})</h4>
          {completed.length ? renderWeeks(completed) : <p>Ende pa dorëzime të gjetura.</p>}
          <h4>Javët që të kanë mbetur ({remaining.length})</h4>
          {remaining.length ? renderWeeks(remaining) : (
            <p>{card.work.length ? "I ke dorëzuar të gjitha javët deri sot." : "Ende nuk ka javë për dorëzim."}</p>
          )}
        </>
      ) : (
        <>
          {card.submissionAccess === "unavailable" && (
            <p role="status">Dorëzimet nga GitHub përkohësisht nuk lexohen. Materialet hapen nga lidhja e secilës javë.</p>
          )}
          {own && card.submissionAccess === "unlinked" && (
            <p>Hape “Lidh GitHub-in dhe repository-n tim” dhe konfirmo të njëjtën llogari GitHub që përdore për dorëzim.</p>
          )}
          {renderWeeks(card.work)}
        </>
      )}
    </section>
  );
}

export function StudentProgress(props: StudentProgressProps) {
  const viewerId = props.isStaff ? null : props.viewerId;
  return <ProgressRegistry key={`${props.isStaff ? 'staff' : 'student'}:${viewerId ?? ''}`} {...props} viewerId={viewerId} />;
}
function ProgressRegistry({
  cards,
  viewerId,
  isStaff = false,
  selfTools,
}: StudentProgressProps) {
  const [query, setQuery] = useState(""),
    [group, setGroup] = useState(""),
    [registration, setRegistration] = useState(""),
    [test, setTest] = useState(""),
    [selection, setSelection] = useState<string | null>(viewerId);
  const filtered = cards.filter(
    (c) =>
      normalize(c.name).includes(normalize(query)) &&
      (!group || c.group === group) &&
      (!registration || (registration === "linked" ? c.linked : !c.linked)) &&
      (!test ||
        (test === "unknown"
          ? c.tests === null
          : test === "taken"
            ? !!c.tests?.length
            : c.tests !== null && c.tests.length === 0)),
  );
  const current =
    filtered.find((c) => c.id === selection) ??
    ((query || group || registration || test) && filtered.length === 1 ? filtered[0] : null);
  function change() {
    setSelection(null);
  }
  return (
    <>
      {isStaff && <>
      <details className="progress-search" open={!viewerId}>
        <summary>Kërko studentin dhe filtro regjistrin</summary>
        <section
          className="admin-section progress-filters"
          aria-label="Filtro studentët"
        >
          <label>
            Kërko emrin ose mbiemrin
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                change();
              }}
              placeholder="p.sh. Arta Krasniqi"
            />
          </label>
          <label>
            Grupi
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                change();
              }}
            >
              <option value="">Të gjitha grupet</option>
              {[...new Set(cards.map((c) => c.group))].sort().map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Regjistrimi
            <select
              value={registration}
              onChange={(e) => {
                setRegistration(e.target.value);
                change();
              }}
            >
              <option value="">Të gjithë të regjistruarit</option>
              <option value="linked">Me GitHub të lidhur</option>
              <option value="unlinked">Pa GitHub të lidhur</option>
            </select>
          </label>
          <label>
            Testi i mbajtur
            <select
              value={test}
              onChange={(e) => {
                setTest(e.target.value);
                change();
              }}
            >
              <option value="">Të gjithë</option>
              <option value="taken">Me rezultat të publikuar</option>
              <option value="missing">Pa rezultat të publikuar</option>
              <option value="unknown">Të dhënat të padisponueshme</option>
            </select>
          </label>
          <div className="progress-actions">
            <button
              onClick={() => {
                setQuery("");
                setGroup("");
                setRegistration("");
                setTest("");
                setSelection(viewerId);
              }}
            >
              Pastro filtrat{viewerId ? " · Karta ime" : ""}
            </button>
          </div>
        </section>
      </details>
      <p role="status">
        {filtered.length} nga {cards.length} studentë të regjistruar
      </p>
      </>}
      {current && (
        <article className="identity-card" aria-labelledby="identity-name">
          <p><strong>{!isStaff && current.id === viewerId ? 'Karta jote' : 'Karta e studentit të zgjedhur'}</strong></p>
          <p className="eyebrow">AAB · Karta akademike · Mobile 2026/2027</p>
          <div className="identity-avatar" aria-hidden="true">
            {current.name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </div>
          <h2 id="identity-name">{current.name}</h2>
          <p>Grupi {current.group}</p>
          {current.submissionLogins.length > 0 && (
            <p>
              Dorëzime të verifikuara nga: {current.submissionLogins.join(", ")}
            </p>
          )}
          {isStaff && (
            <StaffSubmissionAccount key={current.id} rosterId={current.id} />
          )}
          {current.possibleDuplicate && (
            <p role="status">
              Në regjistër ekziston edhe një profil me këtë emër. Profesori
              duhet të verifikojë identifikuesit para se të bashkojë të dhënat.
            </p>
          )}
          {current.githubLogin && (
            <p>
              Llogaria e hyrjes:{" "}
              <a href={`https://github.com/${current.githubLogin}`}>
                {current.githubLogin}
              </a>
            </p>
          )}
          {current.total === 0 && (
            <p>
              Nuk u gjet check-in i konfirmuar për këtë profil. Nëse ke marrë
              pjesë, kërko verifikimin e profesorit; mos krijo profil tjetër.
            </p>
          )}
          <dl className="identity-metrics">
            <div>
              <dt>Ligjërata</dt>
              <dd>{current.lecture}</dd>
            </div>
            <div>
              <dt>Ushtrime</dt>
              <dd>{current.lab}</dd>
            </div>
            <div>
              <dt>Pjesëmarrje totale</dt>
              <dd>{current.total}</dd>
            </div>
            <div>
              <dt>Pikë në teste</dt>
              <dd>
                {current.tests === null
                  ? "E panjohur"
                  : current.tests.length
                    ? `${current.tests.reduce((n, t) => n + t.score, 0)}/${current.tests.reduce((n, t) => n + t.maxScore, 0)}`
                    : "Pa rezultat"}
              </dd>
            </div>
            <div>
              <dt>Detyra të dorëzuara</dt>
              <dd>
                {current.submissionAccess === "unlinked"
                  ? "GitHub i palidhur"
                  : current.submissionAccess === "unavailable"
                    ? "Përkohësisht pa të dhëna"
                    : current.percentage === null
                      ? "Ende pa detyra"
                      : `${current.percentage}%`}
              </dd>
            </div>
          </dl>
          <p>
            Numërohen check-in-et me status “i pranishëm”.{" "}
            {current.percentage !== null &&
              `Përqindja tregon ${current.submitted}/${current.work.length} javë të dorëzuara deri sot; nuk është vlerësim i zgjidhjes.`}
          </p>
          <StudentAssignments card={current} own={!isStaff && current.id === viewerId} />
          <h3>Testet</h3>
          {current.tests === null ? (
            <p role="alert">
              Rezultatet nuk mund të lexohen tani. Provo përsëri më vonë.
            </p>
          ) : current.tests.length ? (
            <ul>
              {current.tests.map((t) => (
                <li key={t.week}>
                  Java {t.week} · {t.score}/{t.maxScore} pikë
                </li>
              ))}
            </ul>
          ) : (
            <p>
              Nuk ka rezultat të publikuar për këtë student. Kjo nuk është e
              barabartë me zero pikë.
            </p>
          )}
          <details>
            <summary>Vijueshmëria sipas orëve</summary>
            <ul className="history-list">
              {current.attendance.map((s) => (
                <li key={s.id}>
                  <span>
                    Java {s.week} ·{" "}
                    {s.kind === "lecture" ? "Ligjëratë" : "Ushtrime"} ·{" "}
                    {s.groupName}
                  </span>
                  <strong>
                    {s.label}
                  </strong>
                </li>
              ))}
            </ul>
          </details>
          {!isStaff && current.id === viewerId ? selfTools : null}
        </article>
      )}
      {isStaff && (!filtered.length ? (
        <p>Nuk u gjet student. Ndrysho ose pastro filtrat.</p>
      ) : (
        <section className="admin-section">
          <h2>Studentët e regjistruar</h2>
          <p>Zgjidh emrin për të hapur kartën.</p>
          <div className="progress-roster">
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setSelection(c.id);
                  document
                    .querySelector(".identity-card")
                    ?.scrollIntoView({ block: "start" });
                }}
                aria-pressed={current?.id === c.id}
              >
                <strong>{c.name}</strong>
                <span>
                  {c.group} · {c.total} pjesëmarrje
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
