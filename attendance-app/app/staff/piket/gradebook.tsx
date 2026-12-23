"use client";
import {searchKey} from "@/lib/attendance/profile-keys";
import { FacultyNav } from "../../../components/faculty-nav";
import Link from "next/link";
import { useEffect, useState, useMemo, useRef } from "react";
import {
  gradebook,
  gradedWeeks,
  limits,editLimits,
  categories,
  type Profile,
  type Work,
  type Values,
} from "@/lib/attendance/gradebook";
import st from "./page.module.css";
const endpoint = "/api/staff/piket";
const show = (v: number | null) => v ?? "—";
function notifySaved(){localStorage.setItem(syncKey,String(Date.now()))}
const syncKey = "mobile-2026:gradebook-updated";
const filters = [
  "Të gjithë",
  "Pa dorëzime të vlefshme",
  "Pa GitHub për hyrje",
  "Pa ushtrime me pikë",
  "Me 10 ushtrime",
  "Emra të përsëritur",
  "Për verifikim",
  "Indekse të ngjashme",
  "Pa prani të konfirmuar",
  "Me prezantim të vlerësuar",
  "Pa pikë prezantimi",
];
function csvCell(v: unknown) {
  const s = String(v ?? "")
    .replace(/^[\s]*[=+@-]/, "'$&")
    .replaceAll('"', '""');
  return '"' + s + '"';
}
export default function Gradebook() {
  const [people, setPeople] = useState<Profile[]>([]),
    [work, setWork] = useState<Work[] | null>(null);
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const [term, search] = useState(""),
    [filter, select] = useState(()=>typeof window!=="undefined"&&new URLSearchParams(window.location.search).get("prezantimet")==="1"?9:0),
    [group, setGroup] = useState(""),
    [edit, setEdit] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const [refresh, setRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  const [stale, setStale] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden) return;
        if (modal.current?.open) {
          pending.current = true;
          return;
        }
        setRefreshing(true);setRefresh((n) => n + 1);
      }, 120);
    }
    function sync(e: StorageEvent) {
      if (e.key === syncKey) update();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: c.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data: Profile[] = await res.json();
        if (c.signal.aborted) return;
        if (modal.current?.open) {
          pending.current = true;
          return;
        }
        setPeople((old) => {
          const known = new Map(old.map((p) => [p.id, p]));
          return data.map((p) => {
            const prior = known.get(p.id);
            return prior && prior.version > p.version ? prior : p;
          });
        });
        setFailed(false);
        setStale(false);
      })
      .catch(() => {
        if (c.signal.aborted) return;
        if (refresh === 0) setFailed(true);
        else setStale(true);
      })
      .finally(() => {
        if (!c.signal.aborted) setRefreshing(false);
      });
    return () => c.abort();
  }, [refresh]);
  useEffect(() => {
    const c = new AbortController();
    async function get(path: string) {
      const res = await fetch(endpoint + path, {
        cache: "no-store",
        signal: c.signal,
      });
      if (!res.ok) throw Error();
      return res.json();
    }
    get("?source=github")
      .then(data=>{if(!c.signal.aborted)setWork(data)})
      .catch(() => {
        if (!c.signal.aborted) setWork(null);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [retry]);
  const { rows, unmatched } = useMemo(
    () => gradebook(people, work),
    [people, work],
  );
  const current = rows.find((r) => r.id === edit);
  const none = (r: (typeof rows)[number]) =>
    r.verified && !!work && !Object.keys(r.issues).length;
  const visible = rows.filter(
    (r) =>
      [
        true,
        none(r),
        !r.login,
        r.lab === 0,
        r.githubLab === 30,
        rows.some((o) => o.id !== r.id && searchKey(o.name) === searchKey(r.name)),
        !r.verified,
        r.similarIndex,
        r.attendance?.present === 0,
        r.points[3] != null,
        r.points[3] == null,
      ][filter] && (!group||r.group===group) &&
      searchKey([r.name,r.login,r.index,r.group].join(" ")).includes(searchKey(term).replace(/^@/,"")),
  );
  const scope = filters[filter]+(group?" · "+group:"")+(term.trim() ? " · kërkim aktiv" : "");
  function refreshAll() {
    setRefreshing(true);
    setRefresh(n => n + 1);
    setLoading(true);
    setRetry(n => n + 1);
  }
  function exportCsv() {
    const lines = [
      [
        "Emri dhe mbiemri",
        "Grupi",
        "Indeksi",
        "GitHub",
        "Prani të konfirmuara",
        "Ligjërata të ndjekura",
        "Ligjërata të evidentuara",
        "Ushtrime të ndjekura",
        "Ushtrime të evidentuara",
        "Vijueshmëria automatike /10",
        "Burimi i pikëve të vijueshmërisë",
        ...gradedWeeks.map((w) => "Java " + w + " (paraprake)"),
        "Ushtrime nga GitHub","Burimi i ushtrimeve","Ushtrime /30",
        ...categories,
        "Totali (paraprak)",
        "Gjendja",
      ],
      ...visible.map((r) => [
        r.name,
        r.group,
        r.index,
        r.login,
        r.attendance?.confirmations,
        r.attendance?.lecture.present,
        r.attendance?.lecture.held,
        r.attendance?.lab.present,
        r.attendance?.lab.held,
        r.attendance?.suggested,
        r.manual[2] != null
          ? "Profesor"
          : r.attendance?.held
            ? "Automatik"
            : "Pa evidencë",
        ...gradedWeeks.map((w) =>
          r.githubLab === null ? null : r.issues[w] ? 3 : 0,
        ),
        r.githubLab, r.manual[4]!=null?"Profesor":r.githubLab===null?"Pa të dhëna":"GitHub",r.lab,
        ...r.points,
        r.total,
        r.partial ? "I pjesshëm · paraprak" : "Paraprak",
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const date = new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Belgrade"}).format(new Date());
    const slug = searchKey(scope).replace(/[^a-z0-9]+/g,"-");
    a.download = `mobile-2026-27-piket-${slug}-${visible.length}-nga-${rows.length}-${date}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function save(form: HTMLFormElement) {
    if (!current || busy) return;
    const values = new FormData(form);
    const marks: Values = editLimits.map((_,i)=>{
      const value=values.get(String(i))
      return value==null||value===""?null:Number(value)
    })
    setBusy(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: current.id,
          version: current.version,
          marks,
        }),
      });
      if (res.status === 409) {
        setError(
          "Profili ndryshoi ndërkohë. Rifresko raportin para se të ruash.",
        );
        return;
      }
      if (!res.ok) throw Error();
      const { version } = await res.json();
      setPeople((list) =>
        list.map((r) =>
          r.id === current.id ? { ...r, version, manual: marks } : r,
        ),
      );
      try {
        // Other tabs fetch their own authorized data. No grades or identifiers are shared.
        notifySaved();
      } catch {
        /* Focus refresh still works when storage is blocked. */
      }
      modal.current?.close();
      setNotice("Pikët u ruajtën për " + current.name + ".");
    } catch {
      setError(
        "Ruajtja nuk u konfirmua. Rifresko raportin për të kontrolluar rezultatin.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="permbajtja-kryesore" className={"admin-shell grade-page " + st.shell}>
      <FacultyNav active="/staff/piket"/>
      <header>

        <p className="eyebrow">Mobile 2026/27 · Vetëm për profesorin</p>
        <h1>Raportimi i pikëve</h1>
      </header>
      {failed || (stale && !people.length) ? (
        <p role="alert">
          Regjistri nuk u lexua.{" "}
          <Link href="/signin?callbackUrl=/staff/piket">Kontrollo hyrjen</Link>
          <button onClick={refreshAll}>
            Provo përsëri
          </button>
        </p>
      ) : !people.length ? (
        <p role="status">Po lexohet regjistri…</p>
      ) : (
        <>
          <div className={st.stats}>
            {[
              "Profile në regjistër",
              "Pa dorëzime të vlefshme",
              "Pa GitHub për hyrje",
              "Me prani të konfirmuar",
            ].map((t, i) => (
              <div key={t}>
                {t}
                <strong>
                  {
                    [
                      rows.length,
                      work ? rows.filter(none).length : "—",
                      rows.filter((r) => !r.login).length,
                      rows.filter((r) => r.attendance?.present).length,
                    ][i]
                  }
                </strong>
              </div>
            ))}
          </div>
          <section className={st.panel}>
            <div className={st.tools}>
              <input
                aria-label="Kërko studentin"
                placeholder="Kërko studentin" title="Emri, mbiemri, indeksi ose GitHub"
                type="search"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
              <select aria-label="Grupi" value={group} onChange={e=>setGroup(e.target.value)}>
                <option value="">Të gjitha grupet</option>
                {[...new Set(rows.map(r=>r.group))].sort().map(g=><option key={g}>{g}</option>)}
              </select>
              <select
                aria-label="Filtro regjistrin"
                value={filter}
                onChange={(e) => select(Number(e.target.value))}
              >
                {filters.map((f, i) => (
                  <option key={f} value={i}>
                    {f}
                  </option>
                ))}
              </select>
              <button
                disabled={refreshing||loading}
                onClick={refreshAll}
              >
                {refreshing || loading ? "Po rifreskohen pikët…" : "Rifresko pikët"}
              </button>
              <button onClick={exportCsv} disabled={!work || !visible.length || loading || stale || refreshing}>
                Eksporto CSV · {visible.length} nga {rows.length} · {scope} ↓
              </button>
            </div>
            {(group||term||filter!==0)&&<button onClick={()=>{setGroup("");search("");select(0)}}>Pastro filtrat</button>}
            {stale && (
              <p role="alert">
                Pikët nuk u rifreskuan. Provo përsëri ose kontrollo hyrjen.
              </p>
            )}
            <p role="status">
              <strong>
                Prezantime të vlerësuara ·{" "}
                {rows.filter((r) => r.points[3] != null).length}/{rows.length}
              </strong>
              {" · "}
              {visible.length} nga {rows.length} profile.{" "}
              {loading
                ? "Po lexohen dorëzimet…"
                : work
                  ? "GitHub · " + unmatched + " llogari dorëzuesish pa lidhje me këtë regjistër."
                  : "GitHub nuk u lexua. Korrigjimet e profesorit mbeten në fuqi."}{" "}
              {notice}
            </p>
            {!work && !loading && (
              <button
                onClick={() => {
                  setLoading(true);
                  setRetry((n) => n + 1);
                }}
              >
                Provo përsëri
              </button>
            )}
            {!visible.length&&<p role="status">Asnjë student nuk përputhet me filtrat.</p>}
            <p>* Total i pjesshëm · 10 javë me vlerësim × 3 pikë. Dorëzimet mund të duan deri në 5 minuta për t’u shfaqur.</p>
            <details><summary>Si lexohen pikët dhe vijueshmëria?</summary>
            <p>
              3 pikë paraprake për çdo javë me dorëzim të vlefshëm, pa kontroll
              cilësie. Ylli (*) tregon total të pjesshëm. Viza (—) tregon pikët
              që mungojnë.
            </p>
            <p>
              <strong>Vijueshmëria dhe angazhimi · deri në 10 pikë në total</strong> ·{" "}
              {rows.reduce((n, r) => n + (r.attendance?.confirmations ?? 0), 0)}{" "}
              prani të konfirmuara. Pikët përditësohen pas mbylljes së orës.
            </p>

              <p>
                Pranitë e konfirmuara ndahen në ligjërata dhe ushtrime.
                Numërohen vetëm orët e mbyllura me prani të regjistruar. Për çdo
                javë, prania në të njëjtin lloj ore vlen një herë, edhe kur
                studenti ka ndjekur grupin tjetër. Mungesat e arsyetuara
                përjashtohen.
              </p>
              <p>
                Në total hyjnë deri në 10 pikë për ligjërata dhe ushtrime së
                bashku. Pikët llogariten si 10 × pranitë e numëruara / orët e
                evidentuara. Korrigjimi i profesorit ka përparësi. Pa konfirmim
                të pranisë nuk mund të provohet mungesa.
              </p>
            </details>
            <div className={st.table}>
              <table>
                <thead>
                  <tr>
                    {[
                      "Studenti",
                      "Ushtrime /30",
                      "K1 /10",
                      "K2 /10",
                      "Vijueshmëria /10",
                      "Prezant. /40",
                      "Totali /100",
                      "Veprimi",
                    ].map((t) => (
                      <th scope="col" key={t}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">
                        {r.name}
                        {r.similarIndex && (
                          <small>
                            Indeks i ngjashëm · Kontrollo profilin para
                            vlerësimit
                          </small>
                        )}
                        <small>
                          {r.group} · {r.index} ·{" "}
                          {r.login ? "@" + r.login : "Pa GitHub për hyrje"}
                        </small>
                      </th>
                      <td data-label="Ushtrime /30">
                        {r.manual[4]!=null?<strong>{r.lab} / 30 <small>Profesor</small></strong>:!r.verified ? (
                          "Për verifikim"
                        ) : r.lab === null ? (
                          "—"
                        ) : (
                          <strong>
                            {r.lab} / 30 <small>{r.lab / 3}/10 javë me pikë</small>
                          </strong>
                        )}
                      </td>
                      {r.points.map((v, i) => (
                        <td key={i} data-label={categories[i]+" /"+limits[i]}>
                          {i === 2 && r.attendance ? (
                            <>
                              <strong>
                                {show(v)} / 10 ·{" "}
                                {r.manual[2] != null
                                  ? "Manual"
                                  : r.attendance.held
                                    ? "Auto"
                                    : "Pa evidencë"}
                              </strong>
                              <small>
                                {r.attendance.present}/{r.attendance.held} orë ·{" "}
                                {r.attendance.confirmations} konfirmime
                              </small>
                              <small>
                                Ligj. {r.attendance.lecture.present}/
                                {r.attendance.lecture.held} · Ushtr.{" "}
                                {r.attendance.lab.present}/
                                {r.attendance.lab.held}
                              </small>
                            </>
                          ) : (
                            show(v)
                          )}
                        </td>
                      ))}
                      <td data-label="Totali /100">
                        <b>
                          {show(r.total)}
                          {r.partial && r.total !== null ? " *" : ""}
                        </b>
                      </td>
                      <td>
                        <button
                          onClick={() => {
                            setEdit(r.id);
                            setError("");
                            setNotice("");
                            modal.current?.showModal();
                          }}
                        >
                          Pikët dhe javët
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <dialog
        ref={modal}
        aria-labelledby="student-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setEdit("");
          if (pending.current) {
            pending.current = false;
            setRefreshing(true);setRefresh((n) => n + 1);
          }
        }}
      >
        {current && (
          <form
            key={current.id}
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <h2 id="student-title">{current.name}</h2>
            <p>
              {current.index} · {current.group}
            </p>
            {current.attendance && (
              <details className={st.evidence}>
                <summary>
                  Vijueshmëria · {current.attendance.present}/
                  {current.attendance.held} orë · Shiko javët
                </summary>
                <p>
                  {current.attendance.confirmations} konfirmime gjithsej.
                  Ligjërata {current.attendance.lecture.present}/
                  {current.attendance.lecture.held} · Ushtrime{" "}
                  {current.attendance.lab.present}/{current.attendance.lab.held}
                </p>
                {current.attendance.entries.map((slot) => (
                  <div key={slot.week + slot.kind} className={st.week}>
                    Java {slot.week} ·{" "}
                    {slot.kind === "lecture" ? "Ligjëratë" : "Ushtrime"}
                    <strong>
                      {slot.present
                        ? "Prani"
                        : slot.excused
                          ? "E arsyetuar"
                          : slot.held
                            ? "Pa konfirmim"
                            : "Pa evidencë"}
                    </strong>
                  </div>
                ))}
              </details>
            )}
            <div className={st.fields}>
              {[...categories,"Ushtrime"].map((name, i) => (
                <label key={name}>
                  {name} / {editLimits[i]}
                  <input
                    name={String(i)}
                    type="number"
                    min={0}
                    max={editLimits[i]}
                    step=".01"
                    defaultValue={current.manual[i] ?? ""}
                    placeholder={String(show(i===4?current.githubLab:current.points[i]))}
                  />
                  {i===4&&<small>Nga GitHub · {show(current.githubLab)} / 30</small>}
                  {i === 2 && current.attendance && (
                    <small>
                      Nga prania · {show(current.attendance.suggested)} / 10
                    </small>
                  )}
                  {i < 2 && (
                    <small>Testi origjinal · {show(current.tests[i])}</small>
                  )}
                </label>
              ))}
            </div>
            <p>
              Shkruaj vetëm pikët që do të ndryshosh. Fusha bosh rikthen vlerën automatike ose heq vlerësimin e prezantimit. Zero ruhet si pikë. Evidenca origjinale ruhet.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className={st.tools}>
              <button
                type="button"
                disabled={busy}
                onClick={() => modal.current?.close()}
              >
                Anulo
              </button>
              <button disabled={busy}>
                {busy ? "Po ruhet…" : "Ruaj pikët"}
              </button>
            </div>
            <h3>Dorëzimet në GitHub · {show(current.githubLab)} / 30</h3>
            {current.githubLab === null ? (
              <p>
                {current.verified
                  ? "Dorëzimet nuk janë ngarkuar."
                  : "Lidhja me GitHub kërkon verifikim."}
              </p>
            ) : (
              gradedWeeks.map((w) => (
                <div key={w} className={st.week}>
                  Java {w}
                  {current.issues[w] ? (
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={
                        "https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/" +
                        current.issues[w]
                      }
                    >
                      Dorëzimi #{current.issues[w]} · 3/3 ↗
                    </a>
                  ) : (
                    <span>Pa dorëzim · 0/3</span>
                  )}
                </div>
              ))
            )}
          </form>
        )}
      </dialog>
    </main>
  );
}
