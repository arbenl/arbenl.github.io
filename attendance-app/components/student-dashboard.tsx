"use client";
import { viewIndex, viewPath } from "../lib/attendance/student-views";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Icon } from "./dashboard-icon";
import { RideScene } from "./ride-scene";
import type { Dashboard } from "../lib/attendance/student-dashboard";
import { categories, gradedWeeks, limits } from "../lib/attendance/gradebook";
import { StudentGitHubLink } from "./student-github-link";
import { SwitchAccount } from "./student-access";
const tabs = [
  ["Karta ime", "grid"],
  ["Pikët", "chart"],
  ["Detyrat", "file"],
  ["Vijueshmëria", "check"],
];
const styles = [
  ["code", "", "#078774"],
  ["file", "blue", "#5071d3"],
  ["file", "violet", "#8a68c5"],
  ["check", "gold", "#c97b19"],
  ["screen", "rose", "#ad467b"],
];
const labels = ["Ushtrimet", ...categories];
labels[3] = "Vijueshmëria dhe angazhimi";
const caps = [30, ...limits];
const portal = "https://arbenl.github.io";
const course = portal + "/lendet/2026-2027/mobile/";
const number = (v: number | null) =>
  v === null ? "—" : String(v).replace(".", ",");
const submit = (w: number) =>
  "https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/new?template=mobile-submission.yml&week=Java%20" +
  w;
function Tile({ icon, tone = "" }: { icon: string; tone?: string }) {
  return (
    <span className={"tile " + tone}>
      <Icon name={icon} />
    </span>
  );
}
export default function StudentDashboard({
  data: d,
  initialTab = 0,
  status,
}: {
  data: Dashboard;
  initialTab?: number;
  status?: string;
}) {
  const [tab, setTab] = useState(initialTab),
    [filter, setFilter] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [modal, setModal] = useState<{ title: string; content: ReactNode }>();
  function show(title: string, content: ReactNode) {
    setModal({ title, content });
    dialog.current?.showModal();
  }
  useEffect(() => {
    function restore() {
      dialog.current?.close();
      setTab(viewIndex(new URLSearchParams(window.location.search).get("view")));
      setFilter(0);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function go(index: number, nextFilter = 0) {
    if (tab !== index) window.history.pushState(null, "", viewPath(index));
    dialog.current?.close();
    setTab(index);
    setFilter(nextFilter);
    window.scrollTo(0, 0);
  }
  const a = d.attendance;
  const count = d.work.filter((w) => w.submission).length;
  const ready = d.access === "available";
  const missing = d.work.filter(w => w.known && !w.submission);
  const review = d.work.filter(w => w.graded && w.submission && w.credited === false);
  const pending = labels.filter((_, j) => j > 0 && d.marks[j] === null);
  const ratio = a.held ? Math.round((100 * a.present) / a.held) : null;
  const notice =
    d.access === "unlinked"
      ? "Lidh GitHub-in te profili për të parë dorëzimet."
      : !ready
        ? "Dorëzimet nuk u verifikuan. Provo përsëri më vonë."
        : d.creditedWeeks === null
          ? "Pikët e ushtrimeve nuk mund të verifikohen tani."
          : "";
  function metric(
    idx: number,
    label: string,
    value: number | null,
    max: number,
    sub: string,
    color: string,
  ) {
    const percent =
      value !== null && max ? Math.min(100, (value / max) * 100) : 0;
    return (
      <button className="card metric" onClick={() => go(idx)}>
        <span
          className="ring"
          style={{
            background:
              "conic-gradient(" +
              color +
              " " +
              percent +
              "%, " +
              (idx === 1 ? "#33796f" : "#e8edf4") +
              " 0)",
          }}
        >
          <i style={{ color }}>
            <Icon name={tabs[idx][1]} />
          </i>
        </span>
        <span>
          <span className="label">{label}</span>
          <strong>
            {number(value)} {max > 0 && <span>/ {max}</span>}
          </strong>
          <small>{sub}</small>
        </span>
        <Icon name="go" />
      </button>
    );
  }
  function reason(j: number) {
    if (j === 0 && d.manual?.[4]) return "Pikët e ushtrimeve janë caktuar nga profesori. Dorëzimet në GitHub shfaqen veçmas.";
    if (j === 0)
      return d.creditedWeeks === null
        ? notice
        : "3 pikë paraprake për secilën javë me dorëzim të vlefshëm në GitHub. " +
            (d.creditedWeeks.length
              ? "Javët me pikë janë " + d.creditedWeeks.join(", ") + "."
              : "Ende pa dorëzim të vlefshëm me pikë.");
    if (!d.manual)
      return "Regjistri i pikëve nuk u lexua. Provo përsëri më vonë.";
    if (d.manual[j - 1]) return "Vlerësimi i regjistruar nga profesori.";
    if (j === 3)
      return a.held
        ? a.present +
            " prani nga " +
            a.held +
            " seanca të llogaritura. Vijueshmëria dhe angazhimi vlejnë së bashku deri në 10 pikë."
        : "Nuk ka ende seanca të mbyllura me evidencë.";
    if (j === 4)
      return "Profesori ende nuk e ka regjistruar vlerësimin e prezantimit.";
    return !d.testsAvailable
      ? "Rezultatet nuk mund të lexohen tani."
      : d.marks[j] === null
        ? "Nuk ka ende rezultat të konfirmuar."
        : "Rezultati i publikuar i kollokviumit.";
  }
  const scores = (
    <section className="card marks">
      <div className="flex">
        <h2>Pikët sipas kategorive</h2>
        <button
          className="link"
          onClick={() =>
            show(
              "Si llogariten pikët?",
              <>
                <p>{reason(0)}</p>
                <p>{reason(3)}</p>
                <p>
                  Totali përfshin vetëm pikët e njohura. Një rezultat në pritje
                  nuk llogaritet si zero.
                </p>
              </>,
            )
          }
        >
          Llogaritja <Icon name="arrow" />
        </button>
      </div>
      {d.marks.map((val, j) => (
        <button
          key={j}
          className="line"
          onClick={() =>
            show(
              labels[j],
              <>
                <p>{reason(j)}</p>
                {(j === 0 || j === 3) && (
                  <button className="link" onClick={() => go(j === 0 ? 2 : 3)}>
                    Shiko hollësitë →
                  </button>
                )}
              </>,
            )
          }
        >
          <Tile icon={styles[j][0]} tone={styles[j][1]} />
          <span className="grow">
            <b>{labels[j]}</b>
            {d.manual?.[j===0?4:j-1] && <small>Vlerësim nga profesori</small>}
            {val === null ? (
              <small>Deri në {caps[j]} pikë</small>
            ) : (
              <span className="bar" style={{ display: "block" }}>
                <span
                  style={{
                    width: (val / caps[j]) * 100 + "%",
                    background: styles[j][2],
                  }}
                />
              </span>
            )}
          </span>
          {val === null ? (
            <span className="chip warn">
              {j === 0 || !d.manual || (j < 3 && !d.testsAvailable)
                ? "Pa të dhëna"
                : "Në pritje"}
            </span>
          ) : (
            <strong>
              {number(val)} <span>/ {caps[j]}</span>
            </strong>
          )}
        </button>
      ))}
      <div className="note">
        {d.partial
          ? "Totali është i pjesshëm. Përfshihen vetëm pikët e konfirmuara."
          : "Totali përfshin edhe kategoritë me zero pikë."}{" "}
        10 javë me vlerësim × 3 pikë. Pikët e ushtrimeve janë paraprake.
      </div>
    </section>
  );
  const week = d.focus;
  const sent = d.work.find((w) => w.week === week?.week)?.submission;
  const feature = week ? (
    <section className="feature">
      <RideScene />
      <span className="chip">Java {week.week}</span>
      <h2>{week.title}</h2>
      <p>
        {sent ? "Dorëzuar" : week.date.split("-").reverse().join(".")} ·{" "}
        {gradedWeeks.includes(week.week)
          ? "Deri në 3 pikë"
          : "Pa pikë ushtrimesh"}
      </p>
      <div className="inline">
        <a className="action" href={sent?.url ?? submit(week.week)}>
          <Icon name="send" />
          {sent ? "Shiko dorëzimin" : "Dorëzo detyrën"}
        </a>
        <a className="link" href={portal + week.weekUrl}>
          Hap javën <Icon name="arrow" />
        </a>
      </div>
    </section>
  ) : (
    <a className="card" href={course}>
      Materialet e semestrit →
    </a>
  );
  function row(w: Dashboard["work"][number]) {
    const url = course + "java-" + String(w.week).padStart(2, "0") + "/";
    const needsReview = w.graded && w.submission && w.credited === false;
    const text = !w.graded
      ? "Pa pikë"
      : w.credited
        ? "3 pikë"
        : needsReview ? "0 / 3 pikë" : "Deri në 3 pikë";
    return (
      <button
        key={w.week}
        className="line"
        onClick={() =>
          show(
            "Java " + w.week,
            <>
              <p>
                {w.title} · {text}
              </p>
              {w.graded && w.submission && w.credited === false && (
                <p>
                  Ky dorëzim nuk është llogaritur për pikë. Verifiko formatin
                  dhe pronësinë e projektit me profesorin.
                </p>
              )}
              {w.submission ? (
                <a href={w.submission.url}>Hap dorëzimin në GitHub ↗</a>
              ) : w.known ? (
                <a href={submit(w.week)}>Dorëzo detyrën ↗</a>
              ) : (
                <p>{notice}</p>
              )}
              {w.repositoryUrl && (
                <a href={w.repositoryUrl}>Hap projektin ↗</a>
              )}
              <a href={url}>Hap materialet e javës ↗</a>
            </>,
          )
        }
      >
        <Tile
          icon={w.submission ? "check" : "code"}
          tone={w.submission ? "" : "gold"}
        />
        <span className="grow">
          <b>
            Java {w.week} · {text}
          </b>
          <small>{w.title}</small>
        </span>
        <span className={"chip " + (w.submission && !needsReview ? "" : "warn")}>
          {w.submission
            ? needsReview ? "Për kontroll" : "Dorëzuar"
            : w.known
              ? "Pa dorëzuar"
              : "Pa verifikuar"}
        </span>
      </button>
    );
  }
  const recent = d.work.filter((w) => w.submission).slice(0, 3);
  const filtered = d.work.filter(
    (w) => [true, missing.includes(w), !!w.submission, review.includes(w), w.graded, !w.graded][filter],
  );
  const nav = (j: number) => (
    <button className="link" onClick={() => go(j)}>
      {j === 2 ? "Të gjitha" : "Hollësitë"} <Icon name="arrow" />
    </button>
  );
  return (
    <div className="a2">
      <header>
        <nav>
          <a href={portal} aria-label="Ballina e lëndëve">
            <Image
              unoptimized
              src="/aab_logo_transparent.png"
              alt="Kolegji AAB"
              width={132}
              height={26}
              style={{ height: "auto" }}
            />
          </a>
          <div className="tab">
            {tabs.map(([label, icon], j) => (
              <button
                key={label}
                aria-current={tab === j ? "page" : undefined}
                onClick={() => go(j)}
              >
                <Icon name={icon} />
                {label}
              </button>
            ))}
          </div>
          <div className="identity">
            <button
              onClick={() =>
                document
                  .getElementById("profile")
                  ?.scrollIntoView({ block: "center" })
              }
              aria-label="Profili im"
            >
              <span className="avatar">{d.name[0]}</span>
              <span>{d.name.split(" ")[0]}</span>
            </button>
          </div>
        </nav>
      </header>
      <main id="permbajtja-kryesore">
        <div className="flex">
          <div>
            <div className="eyebrow">
              Programimi për Pajisje Mobile · 2026–2027
            </div>
            <h1>{tab ? tabs[tab][0] : d.name}</h1>
            <p>
              {tab === 0 ? (
                <>
                  <span>Karta jote</span> · {d.group}
                </>
              ) : tab === 1 ? (
                number(d.total) +
                " / 100 pikë" +
                (d.partial ? " · Totali i pjesshëm" : "")
              ) : tab === 2 ? (
                ready ? (
                  count + " nga " + d.work.length + " javë të dorëzuara."
                ) : (
                  "Dorëzimet në GitHub"
                )
              ) : ratio === null ? (
                "Në pritje të evidencës"
              ) : (
                ratio + "% pjesëmarrje"
              )}
            </p>
          </div>
          <a className="desktop chip" href="#profile">
            {d.linked ? "✓ GitHub i lidhur" : "Lidh GitHub-in"}
          </a>
        </div>
        {status === "linked" && (
          <p role="status">
            GitHub-i u konfirmua. Dorëzimet përditësohen brenda 5 minutave.
          </p>
        )}
        {status === "link_failed" && (
          <p role="alert">
            GitHub-i nuk u lidh. Profili yt nuk u ndryshua. Provo përsëri ose
            ndërro llogarinë.
          </p>
        )}
        {notice && (
          <p className="note" role="status">
            {notice} <a href="#profile">Shiko profilin</a>
          </p>
        )}
        {!d.manual && (
          <p role="status">
            Regjistri i pikëve nuk u lexua. Provo përsëri më vonë.
          </p>
        )}
        {tab === 0 && (
          <div className="metrics">
            {metric(
              1,
              "Pikë deri tani",
              d.total,
              100,
              d.partial ? "Rezultat i pjesshëm" : "Totali",
              "#86efc7",
            )}
            {metric(
              2,
              "Dorëzimet",
              ready ? count : null,
              d.work.length,
              d.creditedWeeks === null
                ? "Pa verifikim"
                : d.creditedWeeks.length + " ushtrime me pikë",
              "#5273d6",
            )}
            {metric(
              3,
              "Prania në orë",
              a.held ? a.present : null,
              a.held,
              ratio === null ? "Pa evidencë të orëve" : ratio + "% pjesëmarrje",
              "#c97b19",
            )}
          </div>
        )}
        {(tab === 0 || tab === 3) && <a className="action pin-link" href="/check-in">Regjistro praninë · Kodi 4-shifror</a>}
        {tab === 0 && (
          <section className="summary-strip" aria-label="Ecuria e semestrit">
            <button onClick={() => go(2, 2)}>Të dorëzuara <b>{ready ? count : "—"}</b></button>
            <button onClick={() => go(2, 1)}>Pa dorëzuar <b>{ready ? missing.length : "—"}</b></button>
            <button onClick={() => go(2, 3)}>Për kontroll <b>{d.creditedWeeks === null || !ready ? "—" : review.length}</b></button>
          </section>
        )}
        {tab < 2 && (
          <div className={"grid " + (tab ? "section" : "")}>
            {scores}
            <div className="stack">
              {tab===1 && <section className="card remaining">
                <h2>Çfarë mbetet?</h2>
                <p>{pending.length ? "Pa rezultat të regjistruar · " + pending.join(", ") : "Vlerësimet e kolokviumeve, vijueshmërisë dhe prezantimit janë regjistruar."}</p>
                {ready && <button className="link" onClick={()=>go(2,1)}>Pa dorëzuar · {missing.length} javë →</button>}
                {review.length>0 && <button className="link" onClick={()=>go(2,3)}>Për kontroll · {review.length} dorëzime →</button>}
              </section>}
              {feature}
              <section className="card rows">
                <div className="flex">
                  <h2>Dorëzimet e fundit</h2>
                  {nav(2)}
                </div>
                {recent.length ? (
                  recent.map(row)
                ) : (
                  <p className="note">
                    {notice || "Ende nuk ka dorëzime të regjistruara."}
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
        {tab === 2 && (
          <section className="card section list">
            <h2>Detyrat sipas javëve</h2>
            {ready && <p className="note">{count} të dorëzuara · {missing.length} pa dorëzuar. {d.creditedWeeks !== null && <>{d.creditedWeeks.length}/10 javë në GitHub · {number(d.marks[0])}/30 pikë. {review.length>0 && "Hap dorëzimet për kontroll që të shohësh pse nuk janë llogaritur."}</>}</p>}
            <div className="filters">
              {["Të gjitha", "Pa dorëzuar", "Të dorëzuara", "Për kontroll", "Me vlerësim", "Pa pikë"].map(
                (f, k) => (
                  <button
                    key={f}
                    aria-pressed={filter === k}
                    onClick={() => setFilter(k)}
                  >
                    {f}
                  </button>
                ),
              )}
            </div>
            {filtered.length ? (
              filtered.map(row)
            ) : (
              <p className="note">
                {notice || "Nuk ka javë në këtë kategori."}
              </p>
            )}
          </section>
        )}
        {tab === 2 && d.upcoming.length > 0 && (
          <section className="card section">
            <h2>Javët në vijim</h2>
            <p className="note">Këto javë nuk numërohen si detyra të padorëzuara.</p>
            {d.upcoming.map(w=><a key={w.week} className="line" href={portal+w.url}>
              <span className="grow"><b>Java {w.week} · {w.title}</b><small>{w.date.split("-").reverse().join(".")}</small></span>
              <Icon name="arrow" />
            </a>)}
          </section>
        )}
        {tab === 3 && (
          <section className="card section">
            <h2>
              {a.present} prani nga {a.held} seanca të llogaritura
            </h2>
            <p className="note">
              <strong>Vijueshmëria dhe angazhimi · {number(d.marks[3])}/10 pikë</strong>
              {d.manual?.[2] ? " · Vlerësim nga profesori" : a.held && d.marks[3] !== null ? " · Llogaritur nga prania" : " · Pa vlerësim"}
              <br />Ligjërata {a.lecture.present}/{a.lecture.held} · Ushtrime{" "}
              {a.lab.present}/{a.lab.held}. Seancat pa evidencë dhe mungesat e
              arsyetuara nuk e ulin përqindjen.
            </p>
            {[...d.active, ...a.entries.slice().reverse()].map((s, j) => (
              <div key={j} className="line">
                <Tile icon={s.kind === "lecture" ? "book" : "code"} />
                <span className="grow">
                  Java {s.week} ·{" "}
                  {s.kind === "lecture" ? "Ligjëratë" : "Ushtrime"}
                </span>
                <span
                  className={
                    "chip " +
                    (("label" in s ? s.label === "Prani" : s.present)
                      ? ""
                      : "warn")
                  }
                >
                  {"label" in s
                    ? s.label + " · Seancë e hapur"
                    : s.present
                      ? "Prani"
                      : s.excused
                        ? "E arsyetuar"
                        : s.held
                          ? "Pa konfirmim"
                          : "Pa evidencë"}
                </span>
              </div>
            ))}
          </section>
        )}
        <section className="identity-card" id="profile">
          <h2>Profili im</h2>
          <p>
            {d.name} · {d.group}
          </p>
          <StudentGitHubLink />
          <SwitchAccount callbackUrl={viewPath(tab)} />
        </section>
        <footer>
          <a href={course}>Faqja e lëndës</a>
          <a href="/student">Historiku i regjistrimeve</a>
          <a href="/report">Raporti javor</a>
        </footer>
      </main>
      <dialog ref={dialog}>
        <div className="flex">
          <h2>{modal?.title}</h2>
          <button aria-label="Mbyll" onClick={() => dialog.current?.close()}>
            ✕
          </button>
        </div>
        {modal?.content}
      </dialog>
    </div>
  );
}
