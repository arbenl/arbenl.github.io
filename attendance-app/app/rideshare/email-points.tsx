"use client";
import { useState, useEffect } from "react";
import { categories, limits } from "@/lib/attendance/gradebook";
type Score = {
  marks: (number | null)[];
  total: number | null;
  partial: boolean;
};
export default function EmailPoints({ test = false }: { test?: boolean }) {
  const [sent, next] = useState(false),
    [busy, work] = useState(false),
    [error, warn] = useState(""),
    [score, display] = useState<Score | null>(null),
    [ok, verified] = useState(false);
  function reset() {
    next(false);
    warn("");
    display(null);
    verified(false);
  }
  useEffect(() => {
    if (!score) return;
    const timer = setTimeout(reset, 600000);
    window.addEventListener("pagehide", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", reset);
    };
  }, [score]);
  return (
    <details className="rd-score" open={test || undefined}>
      <summary>
        {test
          ? "Prova e emailit të profesorit"
          : "Pikët e mia · Verifiko emailin"}
      </summary>
      {ok ? (
        <p>Emaili u verifikua. Prova përfundoi.</p>
      ) : score ? (
        <>
          <h3>
            {score.total == null ? "Pa vlerësime" : score.total + " / 100"}
          </h3>
          {["Ushtrime", ...categories].map((s, i) => (
            <div key={s} className="rd-grade">
              {s}
              <b>
                {score.marks[i] ?? "—"} / {[30, ...limits][i]}
              </b>
            </div>
          ))}
          {score.partial && (
            <p>Total i pjesshëm. Viza tregon se vlerësimi mungon.</p>
          )}
          <button onClick={reset}>Mbyll dhe fshih pikët</button>
        </>
      ) : (
        <form
          className="rd-visit"
          key={String(sent)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const input = Object.fromEntries(new FormData(e.currentTarget));
            work(true);
            warn("");
            try {
              const response = await fetch("/api/ride/points/email", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...input, test }),
                cache: "no-store",
              });
              const result = await response.json();
              if (!response.ok) {
                warn(result.error || "Nuk u konfirmua kërkesa.");
                return;
              }
              if (!sent) next(true);
              else if (test) verified(result.verified === true);
              else display(result);
            } catch {
              warn("Nuk u konfirmua lidhja. Provo përsëri.");
            } finally {
              work(false);
            }
          }}
        >
          {!sent ? (
            test ? (
              <p>Provo një kod te emaili i profesorit. Nuk dërgohen pikë.</p>
            ) : (
              <>
                <p>
                  Shiko pikët pa GitHub dhe pa kodin e pranisë. Kodi personal
                  vjen vetëm në emailin e regjistruar.
                </p>
                <label>
                  Emaili i lëndës
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                  />
                </label>
                <label>
                  Indeksi i studentit
                  <input
                    name="index"
                    required
                    maxLength={100}
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                </label>
              </>
            )
          ) : (
            <>
              <p>
                Nëse të dhënat përputhen, kontrollo emailin dhe dosjen Spam.
                Shkruaje kodin këtu brenda 5 minutash. Mos ia dërgo askujt.
              </p>
              <label>
                Kodi personal
                <input
                  name="otp"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  placeholder="6 shifra"
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="rd-main" disabled={busy}>
            {busy
              ? "Duke u lidhur…"
              : sent
                ? "Verifiko kodin"
                : "Dërgo kodin në email"}
          </button>
          {sent && (
            <button type="button" disabled={busy} onClick={reset}>
              Kërko kod të ri
            </button>
          )}
        </form>
      )}
    </details>
  );
}
