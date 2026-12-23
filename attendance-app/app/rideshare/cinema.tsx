"use client";
import {
  useSyncExternalStore,
  useRef,
  useState,
  useEffect,
  type CSSProperties,
} from "react";
import { areas, seats, type Round } from "@/lib/ride";
import { demoAt, stages } from "./scenario";
import "./cinema.css";
import { hhmm, scheduleFor } from "@/lib/ride-timing";

const subscribe = () => () => {};
function Car({ number: n, progress }: { number: number; progress: number }) {
  return (
    <div className="rs-track" data-arrived={progress === 1}>
      <div className="rs-trail" style={{ width: progress * 100 + "%" }} />
      <div className="rs-auto" style={{ left: progress * 100 + "%" }}>
        <svg viewBox="0 0 64 36" aria-hidden="true">
          <path
            d="M10 5H53M10 31H53"
            stroke="#020d18"
            strokeWidth="9"
            strokeDasharray="11 20"
          />
          <rect
            x="2"
            y="3"
            width="60"
            height="30"
            rx="11"
            fill="currentColor"
          />
          <path
            fill="#10253b"
            d="M14 6L21 9V27L14 30Q7 17 14 6M42 6L51 9Q55 18 51 27L42 30L44 18Z"
          />
          <path d="M59 8V14M59 22V28" stroke="white" strokeWidth="4" />
          <path d="M5 9V15M5 21V27" stroke="#ed624a" strokeWidth="4" />
          <text
            x="32"
            y="23"
            textAnchor="middle"
            fill="#10253b"
            fontSize="14"
            fontWeight="900"
          >
            {n}
          </text>
        </svg>
      </div>
    </div>
  );
}
function Diagnostics({ round }: { round: Round }) {
  const [report, show] = useState("Në pritje të veprimeve");
  const stats = useRef({ version: 1, peak: 0, frames: 0 });
  useEffect(() => {
    if (
      !round.sample ||
      round.version <= stats.current.version ||
      !round.events.length
    )
      return;
    const { received, server, rtt } = round.sample;
    const unseen = round.events.slice(0, round.version - stats.current.version);
    const oldest = unseen[unseen.length - 1].time;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const current = stats.current;
        if (current.version >= round.version) return;
        current.version = round.version;
        current.frames++;
        const ms = Math.round(
          Math.max(0, server - oldest + rtt / 2 + performance.now() - received),
        );
        current.peak = Math.max(current.peak, ms);
        const accepted = round.people.filter(
          (p) => p.status === "accepted",
        ).length;
        show(
          "Prova · " +
            round.people.length +
            " profile · " +
            accepted +
            " rezervime · " +
            current.frames +
            " përditësime · vonesa ≈ " +
            ms +
            " ms · maksimumi ≈ " +
            current.peak +
            " ms",
        );
      }),
    );
  }, [round]);
  return (
    <div style={{ textAlign: "center", fontSize: "0.92em", color: "#c2ff95" }}>
      {report}
    </div>
  );
}
export default function Cinema({
  live,
  close,
  lost = false,
  roster,
}: {
  live?: Round;
  close?: () => void;
  lost?: boolean;
  roster?: { name: string; group: "G1" | "G2" }[];
}) {
  // Don't present server-rendered controls as interactive before hydration.
  const interactive = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [clock, setClock] = useState(0),
    [paused, pause] = useState(false),
    [trip, depart] = useState<Round | null>(null);
  const active = !!trip || !live;
  useEffect(() => {
    if (!active || paused) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = (now - previous) / 1000;
      setClock((x) => Math.min(60, x + dt));
      previous = now;
    }, 100);
    return () => clearInterval(timer);
  }, [active, paused]);
  const frame = trip || live || demoAt(clock);
  const r = roster
    ? {
        ...frame,
        people: frame.people.map((p) => ({ ...p, ...roster[p.id - 1] })),
      }
    : frame;
  const plan = scheduleFor(r.scope);
  const first = Math.min(
    plan.arrival - 1,
    ...r.people.filter((d) => d.capacity).map((d) => plan.departures[d.area]),
  );
  const now =
    first +
    Math.max(0, Math.min(1, (clock - 39) / 20)) * (plan.arrival - first);
  const drivers = r.people.filter((p) => p.capacity),
    riders = r.people.filter((p) => !p.capacity);
  const ready = riders.filter((p) => p.status === "accepted").length,
    pending = riders.filter((p) => p.status === "waiting").length;
  const rows = Math.max(10, drivers.length, Math.ceil(riders.length / 3));
  // Fill booked seats on the driver's row first. CSS places other riders in the remaining cells.
  const seatMap = new Map<number, CSSProperties>();
  drivers.forEach((d, i) => {
    riders
      .filter((p) => p.driver === d.id)
      .sort(
        (a, b) =>
          Number(b.status === "accepted") - Number(a.status === "accepted"),
      )
      .slice(0, 3)
      .forEach((p, j) =>
        seatMap.set(p.id, { gridRow: i + 1, gridColumn: j + 1 }),
      );
  });
  const progress = drivers.map((d) =>
    seats(r.people, d.id)
      ? Math.max(
          0,
          Math.min(
            1,
            (now - plan.departures[d.area]) /
              (plan.arrival - plan.departures[d.area]),
          ),
        )
      : 0,
  );
  const arrived = progress.filter((x) => x === 1).length;
  const latest = r.events[0];
  const name = (id?: number) => r.people.find((p) => p.id === id)?.name;
  const seek = (t: number) => {
    setClock(t);
    pause(false);
  };
  if (!interactive)
    return (
      <main className="rs-cinema">
        <strong role="status">RideShare · Duke përgatitur projektorin…</strong>
      </main>
    );
  const phase = stages.filter((s) => s[0] <= clock).length - 1;
  return (
    <main className="rs-cinema" style={{ "--rows": rows } as CSSProperties}>
      <div className="rs-top">
        <strong>
          <i>↗</i> RideShare{" "}
          <small>
            {!live
              ? roster
                ? "PROVË PRIVATE · ROLE TË SIMULUARA"
                : "DEMO · 40 PROFILE SINTETIKE"
              : trip
                ? "SIMULIM I NISJES"
                : lost
                  ? "LIDHJA U NDËRPRE"
                  : "● LIVE · " + (r.scope === "both" ? "G1 + G2" : r.scope)}
          </small>
          {live?.invite && !trip && (
            <small>Kodi RideShare · {live.invite}</small>
          )}
        </strong>
        <div>
          {live && !trip && (
            <button
              disabled={!ready || lost}
              onClick={() => {
                depart(live);
                seek(39);
              }}
            >
              Simulo nisjen →
            </button>
          )}
          {active && (
            <>
              <button onClick={() => seek(trip ? 39 : 0)}>↻ Përsërit</button>
              <button
                onClick={() =>
                  clock >= 60 ? seek(trip ? 39 : 0) : pause(!paused)
                }
              >
                {paused || clock >= 60 ? "▶ Luaj" : "Ⅱ Pauzë"}
              </button>
            </>
          )}
          <button
            onClick={() =>
              document.fullscreenElement
                ? void document.exitFullscreen()
                : void document.documentElement.requestFullscreen?.()
            }
          >
            ⛶ Ekran i plotë
          </button>
          {trip ? (
            <button
              onClick={() => {
                depart(null);
                setClock(0);
              }}
            >
              Kthehu live
            </button>
          ) : close ? (
            <button onClick={close}>
              {live?.rehearsal ? "Mbyll provën" : "Paneli"}
            </button>
          ) : (
            <a href="https://arbenl.github.io/lendet/2026-2027/mobile/java-15/">
              Java 15
            </a>
          )}
        </div>
      </div>
      {!live && (
        <nav aria-label="Fazat e demonstrimit">
          {stages.map(([t, s], i) => (
            <button
              key={s}
              aria-current={i === phase ? "step" : undefined}
              onClick={() => seek(t)}
            >
              <b>0{i + 1}</b> {s}
            </button>
          ))}
        </nav>
      )}
      {live?.rehearsal && !trip && <Diagnostics round={live} />}
      <section className="rs-head">
        <div>
          SHOFERË <b>{drivers.length}</b>
        </div>
        <div>
          UDHËTARË <b>{riders.length}</b>
          <span className="rs-wait">◷ {pending} në pritje</span>
          <span className="rs-ok">✓ {ready} pranuar</span>
        </div>
        <div>
          <b>{hhmm(now)}</b> → AAB {hhmm(plan.arrival)}{" "}
          <span>Ligjërata {hhmm(plan.start)}</span>
        </div>
      </section>
      <div className="rs-stage">
        <div className="rs-drivers">
          {drivers.map((d, i) => (
            <div className="rs-driver" key={d.id}>
              <b>{String(i + 1).padStart(2, "0")}</b>
              <div>
                {d.name}
                <small>
                  {areas[d.area]} · {hhmm(plan.departures[d.area])} · {d.group}
                </small>
              </div>
              <em>
                {seats(r.people, d.id)}/{d.capacity}
              </em>
            </div>
          ))}
        </div>
        <div className="rs-riders">
          {riders.map((p) => {
            const refused = p.notice?.startsWith("Kërkesa nuk");
            const driver = drivers.findIndex((d) => d.id === p.driver) + 1;
            return (
              <div
                className={
                  "rs-person " + (p.status || (refused ? "refused" : ""))
                }
                key={p.id}
                style={seatMap.get(p.id)}
                title={
                  p.name +
                  " · " +
                  p.group +
                  " · " +
                  (name(p.driver) || "Kërkon vend")
                }
              >
                <span>{p.name}</span>
                <b key={p.status || p.notice || "new"}>
                  {driver
                    ? (p.status === "accepted" ? "✓ " : "◷ ") +
                      String(driver).padStart(2, "0")
                    : refused
                      ? "✕"
                      : p.group}
                </b>
              </div>
            );
          })}
        </div>
        <div className="rs-roads">
          {drivers.map((d, i) => (
            <div className="rs-lane" key={d.id}>
              <Car number={i + 1} progress={progress[i]} />
              <strong>{progress[i] === 1 ? "✓" : "AAB"}</strong>
            </div>
          ))}
        </div>
      </div>
      <footer>
        <b>
          {clock >= 59 ? "NË AAB" : clock >= 39 ? "NË RRUGË" : "AKTIVITETI"}
        </b>
        <strong key={latest?.time}>
          {clock >= 39
            ? (clock >= 60
                ? "Udhëtimi përfundoi"
                : "Simulim nga zona e nisjes deri në AAB") +
              " · " +
              arrived +
              " automjete në kampus"
            : latest
              ? [name(latest.actor), latest.action, name(latest.other)].join(
                  " ",
                )
              : "Zgjidhni rolin në telefon për të hyrë në klasë."}
        </strong>
        <span>
          {clock >= 39
            ? "Orar i simuluar · 15 min para ligjëratës"
            : "◷ Pritje　✓ Pranim　✕ Refuzim"}
        </span>
      </footer>
      {active && (
        <progress
          aria-label="Koha e simulimit"
          max={trip ? 21 : 60}
          value={clock - (trip ? 39 : 0)}
        />
      )}
    </main>
  );
}
