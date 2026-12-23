"use client";
import { useState, useEffect } from "react";
import { categories, limits } from "@/lib/attendance/gradebook";
type Score = {
  marks: (number | null)[];
  total: number | null;
  partial: boolean;
};
export default function MyScore() {
  const [data, set] = useState<Score | null>(),
    [version, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/ride/points", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const row = await res.json();
        if (!controller.signal.aborted) set(row);
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [version]);
  return (
    <details className="rd-score">
      <summary>
        Pikët e mia{" "}
        <strong>
          {data === undefined
            ? "Duke lexuar…"
            : data === null
              ? "Provo përsëri"
              : data.total === null
                ? "Pa vlerësime"
                : data.total + " / 100" + (data.partial ? " *" : "")}
        </strong>
      </summary>
      {data && (
        <>
          {["Ushtrimet", ...categories].map((label, i) => (
            <div className="rd-grade" key={label}>
              {label}
              <b>
                {data.marks[i] ?? "—"} / {[30, ...limits][i]}
              </b>
            </div>
          ))}
          {data.partial && (
            <p>
              * Totali përfshin vetëm pikët e disponueshme. Viza tregon vlerësim
              që mungon.
            </p>
          )}
        </>
      )}
      {data === null && <p>Pikët nuk u lexuan. Mund të vazhdosh udhëtimin.</p>}
      <div className="rd-grade">
        <a href="/progress?view=piket">Shiko kartën time ↗</a>
        <button
          type="button"
          disabled={data === undefined}
          onClick={() => {
            set(undefined);
            reload((v) => v + 1);
          }}
        >
          Rifresko
        </button>
      </div>
    </details>
  );
}
