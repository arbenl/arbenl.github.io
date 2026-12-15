"use client";
import Link from "next/link";
import { useEffect, useState, useMemo, useRef } from "react";
import {
  gradebook,
  gradedWeeks,
  limits,
  categories,
  type Profile,
  type Work,
  type Values,
} from "@/lib/attendance/gradebook";
import st from "./page.module.css";
const endpoint = "/api/staff/piket";
const show = (v: number | null) => v ?? "—";
const filters = [
  "Të gjithë",
  "Pa dorëzime të vlefshme",
  "Pa GitHub për hyrje",
  "Pa ushtrime me pikë",
  "Me 10 ushtrime",
  "Emra të përsëritur",
  "Për verifikim",
  "Indekse të ngjashme",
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
    [filter, select] = useState(0),
    [edit, setEdit] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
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
    get("")
      .then(setPeople)
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    get("?source=github")
      .then(setWork)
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
        r.lab === 30,
        rows.some((o) => o.id !== r.id && o.name === r.name),
        !r.verified,
        r.similarIndex,
      ][filter] &&
      [r.name, r.login, r.index, r.group]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase().replace(/^@/, "")),
  );
  function exportCsv() {
    const lines = [
      [
        "Emri dhe mbiemri",
        "Grupi",
        "Indeksi",
        "GitHub",
        ...gradedWeeks.map((w) => "Java " + w),
        "Ushtrime",
        ...categories,
        "Totali",
        "Gjendja",
      ],
      ...visible.map((r) => [
        r.name,
        r.group,
        r.index,
        r.login,
        ...gradedWeeks.map((w) =>
          r.lab === null ? null : r.issues[w] ? 3 : 0,
        ),
        r.lab,
        ...r.points,
        r.total,
        r.partial ? "I pjesshëm" : "I plotë",
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    a.download = "mobile-2026-27-piket.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function save(form: HTMLFormElement) {
    if (!current || busy) return;
    const values = new FormData(form);
    const marks: Values = limits.map((_, i) => {
      const v = values.get(String(i));
      return v === "" || v === null || Number(v) === current.tests[i]
        ? null
        : Number(v);
    });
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
    <main id="permbajtja-kryesore" className={"admin-shell " + st.shell}>
      <header>
        <nav>
          <Link href="/staff">← Paneli i profesorit</Link> ·{" "}
          <Link href="/progress">Regjistri</Link> ·{" "}
          <Link href="/staff/report">Vijueshmëria</Link>
        </nav>
        <p className="eyebrow">Mobile 2026/27 · Vetëm për profesorin</p>
        <h1>Raportimi i pikëve</h1>
      </header>
      {failed ? (
        <p role="alert">
          Regjistri nuk u lexua.{" "}
          <Link href="/signin?callbackUrl=/staff/piket">Kontrollo hyrjen</Link>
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
            ].map((t, i) => (
              <div key={t}>
                {t}
                <strong>
                  {
                    [
                      rows.length,
                      work ? rows.filter(none).length : "—",
                      rows.filter((r) => !r.login).length,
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
                placeholder="Emri, mbiemri, indeksi ose GitHub"
                type="search"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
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
              <button onClick={exportCsv} disabled={!visible.length || loading}>
                Eksporto CSV ↓
              </button>
            </div>
            <p role="status">
              {visible.length} nga {rows.length} profile.{" "}
              {loading
                ? "Po lexohen dorëzimet…"
                : work
                  ? "GitHub · " + unmatched + " llogari pa përputhje të sigurt."
                  : "GitHub nuk u lexua. Ushtrimet mbeten pa vlerësim."}{" "}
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
            <p>
              3 pikë paraprake për çdo javë me dorëzim të vlefshëm, pa kontroll
              cilësie. Ylli (*) tregon total të pjesshëm. Viza (—) tregon pikët
              që mungojnë.
            </p>
            <div className={st.table}>
              <table>
                <thead>
                  <tr>
                    {[
                      "Studenti",
                      "Ushtrime /30",
                      "K1 /10",
                      "K2 /10",
                      "Vij. /10",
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
                        {r.similarIndex && <small>Indeks i ngjashëm · Kontrollo profilin para vlerësimit</small>}
                        <small>
                          {r.group} · {r.index} ·{" "}
                          {r.login ? "@" + r.login : "Pa GitHub për hyrje"}
                        </small>
                      </th>
                      <td>
                        {!r.verified ? (
                          "Për verifikim"
                        ) : r.lab === null ? (
                          "—"
                        ) : (
                          <strong>
                            {r.lab} / 30 · {r.lab / 3}/10
                          </strong>
                        )}
                      </td>
                      {r.points.map((v, i) => (
                        <td key={i}>{show(v)}</td>
                      ))}
                      <td>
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
        onClose={() => setEdit("")}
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
            <div className={st.fields}>
              {categories.map((name, i) => (
                <label key={name}>
                  {name} / {limits[i]}
                  <input
                    name={String(i)}
                    type="number"
                    min={0}
                    max={limits[i]}
                    step=".01"
                    defaultValue={current.points[i] ?? ""}
                  />
                  {i < 2 && (
                    <small>Testi origjinal · {show(current.tests[i])}</small>
                  )}
                </label>
              ))}
            </div>
            <p>
              Fusha bosh heq korrigjimin. Për kolokviumet rikthehet rezultati
              origjinal. Zero ruhet si pikë.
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
            <h3>Ushtrimet · {show(current.lab)} / 30</h3>
            {current.lab === null ? (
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
