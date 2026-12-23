"use client";
import { itinerary, hhmm, scheduleFor } from "@/lib/ride-timing";
import MyScore from "./my-score";
import Cinema from "./cinema";
import { usePathname } from "next/navigation";
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import {
  areas,
  seats,
  type Command,
  type Person,
  type Round,
  type View,
  type Scope,
} from "@/lib/ride";
const week = "https://arbenl.github.io/lendet/2026-2027/mobile/java-15/";
const time = (stamp: number) =>
  new Date(stamp).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Belgrade",
  });
type Send = (cmd: Command) => void;
function Road({ origin = "Nisja" }: { origin?: string }) {
  return (
    <svg
      className="rd-road"
      viewBox="0 0 610 196"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="roads"
          width="120"
          height="82"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-24)"
        >
          <path
            d="M0 0H120V82H0ZM48 0V82M96 36V82M0 36H120M0 67H48"
            stroke="#32475c"
            strokeWidth="2"
          />
        </pattern>
        <linearGradient id="fade">
          <stop stopColor="#11273b" />
          <stop offset=".6" stopColor="#11273b" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill="url(#roads)" d="M0 0h610v196H0z" />
      <path
        d="M10 15L177 176L350 16L540 206M470 -20L423 74L620 29"
        stroke="#354d61"
        strokeWidth="9"
      />
      <path fill="url(#fade)" d="M0 0h610v196H0z" />
      <path
        d="M42 166L154 118Q170 112 183 120L231 147Q247 155 265 146L390 81Q406 73 419 82L456 105Q465 111 480 103L540 69"
        stroke="#0e2031"
        strokeWidth="14"
      />
      <path
        d="M42 166L154 118Q170 112 183 120L231 147Q247 155 265 146L390 81Q406 73 419 82L456 105Q465 111 480 103L540 69"
        stroke="#a8f767"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle
        cx="168"
        cy="116"
        r="8"
        fill="#fff"
        stroke="#548a47"
        strokeWidth="4"
      />
      <circle cx="540" cy="69" r="23" fill="#bcff75" opacity=".2" />
      <circle
        cx="540"
        cy="69"
        r="9"
        fill="#baff78"
        stroke="#11273b"
        strokeWidth="4"
      />
      <g transform="translate(315 120) rotate(-27)">
        <rect x="-33" y="-17" width="66" height="34" rx="12" fill="#081d29" />
        <rect x="-29" y="-15" width="58" height="28" rx="10" fill="#d7ff94" />
        <path
          d="M10 -12L18 -9V9L10 12ZM-13 -11L-21 -8V8L-13 11Z"
          fill="#153449"
        />
        <rect x="-10" y="-10" width="17" height="20" rx="4" fill="#92de54" />
        <path d="M-27 -9V-4M-27 4V9" stroke="#f07150" strokeWidth="3" />
        <path d="M26 -9V-4M26 4V9" stroke="white" strokeWidth="4" />
      </g>
      <g fill="#fff" fontSize="15" fontWeight="700">
        <text x="474" y="65">
          AAB
        </text>
        <text x="128" y="92">
          {origin}
        </text>
      </g>
    </svg>
  );
}
function Avatar({ p }: { p: Person }) {
  return (
    <span
      className="rd-avatar"
      style={{
        background: ["#d8e4ff", "#ffe3c1", "#cef3e8", "#e7dcff"][p.id % 4],
      }}
    >
      {p.name
        .split(/\s+/)
        .map((s) => s[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
function Profile({
  p,
  detail,
  children,
}: {
  p: Person;
  detail: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="rd-row">
      <Avatar p={p} />
      <div>
        <strong>{p.name}</strong>
        <small>{detail}</small>
      </div>
      {children}
    </div>
  );
}
function Lane({
  title,
  count,
  items,
  empty,
  tick,
  color,
}: {
  title: string;
  count: number;
  items: ReactNode[];
  empty: string;
  tick: number;
  color: string;
}) {
  const [fixed, setFixed] = useState<number | null>(null);
  const pages = Math.max(1, Math.ceil(count / 5)),
    page = (fixed ?? tick) % pages;
  return (
    <section className="rd-lane">
      <header>
        <i style={{ background: color }} />
        {title}
        <b>{count}</b>
      </header>
      {count ? (
        items.slice(page * 5, page * 5 + 5)
      ) : (
        <p className="rd-empty">{empty}</p>
      )}
      {pages > 1 && (
        <div className="rd-pages">
          <button
            onClick={() => setFixed((page + pages - 1) % pages)}
            aria-label={"Mbrapa " + title}
          >
            ←
          </button>
          <button onClick={() => setFixed(fixed === null ? page : null)}>
            {page + 1} / {pages} · {fixed === null ? "Ndalo" : "Vazhdo"}
          </button>
          <button
            onClick={() => setFixed((page + 1) % pages)}
            aria-label={"Para " + title}
          >
            →
          </button>
        </div>
      )}
    </section>
  );
}
function Board({
  round: r,
  send,
  showCinema,
}: {
  round: Round;
  send: Send;
  showCinema: () => void;
}) {
  const [filter, setFilter] = useState<Scope>("both"),
    [tick, setTick] = useState(0),
    [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 8000);
    return () => clearInterval(timer);
  }, []);
  const lookup = (id?: number) => r.people.find((p) => p.id === id);
  const all = r.people.filter((p) => filter === "both" || filter === p.group);
  const match = (p: Person) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase());
  const events = r.events.filter((e) =>
    all.some((p) => p.id === e.actor || p.id === e.other),
  );
  const drivers = all.filter((p) => p.capacity),
    passengers = all.filter((p) => !p.capacity);
  const waiting = passengers.filter((p) => p.status !== "accepted"),
    done = passengers.filter((p) => p.status === "accepted");
  const free = drivers.reduce(
    (n, p) => n + p.capacity - seats(r.people, p.id),
    0,
  );
  const d = drivers
    .filter(match)
    .reverse()
    .map((p) => {
      const used = seats(r.people, p.id);
      return (
        <Profile key={p.id} p={p} detail={p.group + " · " + areas[p.area]}>
          <span className="rd-chip">
            {p.capacity - used}/{p.capacity} lirë
          </span>
        </Profile>
      );
    });
  const w = waiting
    .filter(match)
    .sort((a, b) => Number(!!b.driver) - Number(!!a.driver))
    .map((p) => (
      <Profile
        key={p.id}
        p={p}
        detail={
          p.group +
          " · " +
          (p.driver ? "→ " + lookup(p.driver)?.name : areas[p.area])
        }
      >
        <span className="rd-chip amber">
          {p.driver ? "Në pritje" : "Kërkon"}
        </span>
      </Profile>
    ));
  const a = done
    .filter((p) => match(p) || match(lookup(p.driver)!))
    .reverse()
    .map((p) => (
      <Profile
        p={p}
        key={p.id}
        detail={p.group + " · Me " + lookup(p.driver)?.name}
      >
        <span className="rd-check">✓</span>
      </Profile>
    ));
  return (
    <>
      <section className="rd-hero">
        <Road />
        <div>
          <div className="rd-kicker">KOSOVË → KAMPUSI AAB</div>
          <h1>Klasa në lëvizje</h1>
          <p>
            {all.length} pjesëmarrës · Deri në {time(r.until).slice(0, 5)} ·
            Simulim
          </p>
        </div>
      </section>
      {r.invite && (
        <div className="rd-invite">
          <span>
            {r.rehearsal ? "PROVË TEKNIKE" : "VIZITORË"} · Kodi RideShare
          </span>
          <strong>{r.invite}</strong>
        </div>
      )}
      <div className="rd-metrics">
        {[
          [drivers.length, "Shoferë"],
          [free, "Vende të lira"],
          [
            passengers.filter((p) => p.status === "waiting").length,
            "Kërkesa në pritje",
          ],
          [done.length, "Rezervime"],
        ].map(([v, k]) => (
          <div key={k}>
            <b>{v}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <div className="rd-toolbar">
        {r.scope === "both" ? (
          <GroupPick scope={filter} pick={setFilter} />
        ) : (
          <b>Grupi {r.scope}</b>
        )}
        <input
          type="search"
          aria-label="Kërko emrin"
          placeholder="Kërko emrin…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button onClick={showCinema}>⛶ Projektor · Në lëvizje</button>
        <button
          className="rd-stop"
          onClick={() => {
            if (
              confirm(
                "Mbyll raundin dhe fshi kërkesat e rezervimet e simulimit?",
              )
            )
              send({ action: "stop" });
          }}
        >
          Mbyll raundin
        </button>
      </div>
      {events.length > 0 && (
        <div className="rd-live">
          <span>● TANI</span>
          <div>
            {lookup(events[0].actor)?.name} {events[0].action}{" "}
            {lookup(events[0].other)?.name}
          </div>
          <time>{time(events[0].time)}</time>
        </div>
      )}
      <div className="rd-grid">
        <Lane
          color="#6393ed"
          title="Shoferët"
          count={d.length}
          items={d}
          empty="Shoferët shfaqen kur ofrojnë vende."
          tick={tick}
        />
        <Lane
          color="#eea321"
          title="Kërkojnë vend"
          count={w.length}
          items={w}
          empty="Nuk ka udhëtarë në pritje."
          tick={tick}
        />
        <Lane
          color="#10ac78"
          title="Të konfirmuar"
          count={a.length}
          items={a}
          empty="Çdo pranim shfaqet këtu."
          tick={tick}
        />
      </div>
      <section className="rd-feed">
        <h2>Aktiviteti i fundit</h2>
        {events.slice(0, 12).map((e, i) => (
          <p key={i}>
            <time>{time(e.time)}</time>
            <span>
              <b>{lookup(e.actor)?.name}</b> {e.action}{" "}
              <b>{lookup(e.other)?.name}</b>
            </span>
          </p>
        ))}
        {!events.length && (
          <p>Hapni Javën 15 në telefon dhe zgjidhni RideShare.</p>
        )}
      </section>
    </>
  );
}
function GroupPick({
  scope,
  pick,
}: {
  scope: Scope;
  pick: (s: Scope) => void;
}) {
  return (
    <div className="rd-pick">
      {(["both", "G1", "G2"] as const).map((g) => (
        <button key={g} aria-pressed={scope === g} onClick={() => pick(g)}>
          {g === "both" ? "G1 + G2" : g}
        </button>
      ))}
    </div>
  );
}
function Student({ view, send }: { view: View; send: Send }) {
  const r = view.round!,
    all = r.people,
    p = all.find((s) => s.id === view.player);
  const [driver, role] = useState(false),
    [area, zone] = useState(0),
    [cap, capacity] = useState(3),
    [change, edit] = useState(false);
  const current = all.find((s) => s.id === p?.driver),
    requests = all.filter((s) => s.driver === p?.id && s.status === "waiting"),
    accepted = all.filter((s) => s.driver === p?.id && s.status === "accepted");
  const [find, query] = useState("");
  const cars = all
    .filter(
      (s) =>
        s.capacity > 0 &&
        s.id !== p?.id &&
        s.name.toLowerCase().includes(find.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.area === p?.area) - Number(a.area === p?.area));
  const [limit, more] = useState(8);
  const from = !p || change ? area : (current?.area ?? p.area);
  return (
    <div className="rd-phone">
      <section className="rd-hero">
        <Road origin={areas[from]} />
        <div>
          <div className="rd-kicker">JAVA 15 · {view.me?.group} · SIMULIM</div>
          <h1>{view.me?.name}</h1>
          <p>
            {!p
              ? "Zgjidh rolin për udhëtimin drejt AAB."
              : (p.capacity ? "Shofer" : "Udhëtar") +
                " · " +
                areas[from] +
                " · " +
                itinerary(from, r.scope)}
          </p>
        </div>
      </section>
      {!p || change ? (
        <section className="rd-panel">
          <h2>Si do të udhëtosh?</h2>
          <div className="rd-pick rd-roles">
            <button aria-pressed={!driver} onClick={() => role(false)}>
              <span aria-hidden="true">♙ </span>Udhëtar
            </button>
            <button aria-pressed={driver} onClick={() => role(true)}>
              <span aria-hidden="true">◉ </span>Shofer
            </button>
          </div>
          <label>
            Zona e nisjes · fiktive
            <select value={area} onChange={(e) => zone(+e.target.value)}>
              {areas.map((s, i) => (
                <option value={i} key={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <p>
            {itinerary(area, r.scope)} · Orar i simuluar me rezervë për trafik
            dhe parkim. Takimi bëhet te pika e shoferit.
          </p>
          {driver && (
            <label>
              Vende për udhëtarë
              <select value={cap} onChange={(e) => capacity(+e.target.value)}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          <p>
            Emri dhe grupi yt do të shfaqen në projektorin e klasës dhe te
            pjesëmarrësit me të cilët ndërvepron. Zgjidh një zonë të simuluar.
            Ky ushtrim nuk ndikon te pikët.
          </p>
          <button
            className="rd-main"
            onClick={() => {
              send({
                action: p ? "switch" : "join",
                area,
                capacity: driver ? cap : 0,
              });
              edit(false);
            }}
          >
            {driver ? "Ofro vende" : "Kërko vend"} →
          </button>
          {p && <button onClick={() => edit(false)}>Kthehu</button>}
        </section>
      ) : (
        <>
          {p.capacity ? (
            <section className="rd-panel">
              <div className="rd-kicker">Vendet e mia</div>
              <h2>
                {p.capacity - accepted.length} nga {p.capacity} të lira
              </h2>
              <div className="rd-seats">
                {Array.from({ length: p.capacity }, (_, i) => (
                  <span key={i} className={accepted[i] ? "used" : ""}>
                    {accepted[i] ? "✓" : "+"}
                  </span>
                ))}
              </div>
              <h3>Kërkesat · {requests.length}</h3>
              {requests.length === 0 && (
                <p>
                  {accepted.length === p.capacity
                    ? "U mbushën të gjitha vendet."
                    : "Kërkesat do të shfaqen këtu automatikisht."}
                </p>
              )}
              {requests.map((q) => (
                <div className="rd-wait" key={q.id}>
                  <Profile p={q} detail={q.group + " · " + areas[q.area]} />
                  <div className="rd-buttons">
                    <button
                      onClick={() => send({ action: "reject", target: q.id })}
                    >
                      Refuzo
                    </button>
                    <button
                      className="rd-main"
                      onClick={() => send({ action: "accept", target: q.id })}
                    >
                      Prano
                    </button>
                  </div>
                </div>
              ))}
              <h3>Rezervimet · {accepted.length}</h3>
              {accepted.map((q) => (
                <Profile
                  key={q.id}
                  p={q}
                  detail={q.group + " · " + areas[q.area]}
                >
                  <span className="rd-check">✓</span>
                </Profile>
              ))}
            </section>
          ) : current ? (
            <section className="rd-panel">
              <div className="rd-kicker">
                {p.status === "accepted"
                  ? "✓ REZERVIMI U KONFIRMUA"
                  : "KËRKESA U DËRGUA"}
              </div>
              <h2>
                {p.status === "accepted"
                  ? "Vendi është i yti."
                  : "Në pritje të shoferit"}
              </h2>
              <Profile
                p={current}
                detail={
                  areas[current.area] + " · " + itinerary(current.area, r.scope)
                }
              />
              <p>
                {p.status === "accepted"
                  ? "Shiko emrin tënd në projektor."
                  : "Përgjigjja do të shfaqet automatikisht."}
              </p>
              <button
                onClick={() => {
                  if (confirm("Dëshiron ta anulosh?"))
                    send({ action: "cancel", target: current.id });
                }}
              >
                Anulo {p.status === "accepted" ? "rezervimin" : "kërkesën"}
              </button>
            </section>
          ) : (
            <section className="rd-panel">
              <h2>Shoferë me vende · {cars.length}</h2>
              <input
                type="search"
                placeholder="Kërko shoferin…"
                aria-label="Kërko shoferin"
                value={find}
                onChange={(e) => query(e.target.value)}
              />
              {p.notice && <p role="status">{p.notice}</p>}
              <p>
                {cars.length
                  ? "Të parët janë shoferët nga zona jote. Mund të zgjedhësh edhe një zonë tjetër."
                  : find
                    ? "Nuk u gjet një shofer me këtë emër."
                    : "Po presim që një shofer të ofrojë vend. Lista përditësohet vetë."}
              </p>
              {cars.slice(0, limit).map((car) => (
                <Profile
                  key={car.id}
                  p={car}
                  detail={
                    areas[car.area] +
                    " · " +
                    hhmm(scheduleFor(r.scope).departures[car.area]) +
                    " · " +
                    car.capacity +
                    " lirë · " +
                    car.group
                  }
                >
                  <button
                    className="rd-main"
                    onClick={() => send({ action: "request", target: car.id })}
                  >
                    Kërko
                  </button>
                </Profile>
              ))}
              {cars.length > limit && (
                <button onClick={() => more(limit + 10)}>Shfaq më shumë</button>
              )}
            </section>
          )}
          {!p.driver && !requests.length && !accepted.length && (
            <button
              onClick={() => {
                role(!!p.capacity);
                zone(p.area);
                edit(true);
              }}
            >
              Ndrysho rolin ose zonën
            </button>
          )}
        </>
      )}
    </div>
  );
}
function Entry({ send }: { send: Send }) {
  const [open, toggle] = useState(false);
  const [mail, emailMode] = useState(false);
  return (
    <>
      <h2>Hyr në RideShare</h2>
      <div className="rd-entry">
        <a href="/signin?callbackUrl=%2Frideshare">
          <i>GH</i>
          <span>
            Hyr me GitHub<small>Me llogarinë e lidhur në lëndë</small>
          </span>
          ↗
        </a>
        <button
          type="button"
          aria-expanded={mail}
          onClick={() => {
            toggle(false);
            emailMode(!mail);
          }}
        >
          <i>@</i>
          <span>
            Hyr me emailin e regjistruar
            <small>Edhe kur kodi i pranisë ka skaduar</small>
          </span>
          {mail ? "−" : "↓"}
        </button>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            emailMode(false);
            toggle(!open);
          }}
        >
          <i>+</i>
          <span>
            Hyr me një emër të ri<small>Vizitor · Vetëm për këtë simulim</small>
          </span>
          {open ? "−" : "↓"}
        </button>
      </div>
      {mail && (
        <form
          className="rd-visit"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            send({
              action: "email",
              registration: {
                email: String(f.get("email")),
                index: String(f.get("index")),
                code: String(f.get("code")),
              },
            });
          }}
        >
          <label>
            Emaili i regjistruar
            <input
              required
              type="email"
              autoComplete="email"
              name="email"
              maxLength={254}
            />
          </label>
          <label>
            Indeksi si në regjistër
            <input
              required
              name="index"
              maxLength={100}
              autoCapitalize="off"
              spellCheck={false}
            />
          </label>
          <label>
            Kodi RideShare nga projektori
            <input
              required
              name="code"
              pattern="[0-9]{8}"
              inputMode="numeric"
              maxLength={8}
              placeholder="8 shifra"
            />
          </label>
          <p>
            Vetëm për simulimin. Kodi i pranisë nuk kërkohet dhe prania nuk
            ndryshon.
          </p>
          <button className="rd-main">Hyr në udhëtim →</button>
        </form>
      )}
      {open && (
        <form
          className="rd-visit"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            send({
              action: "visit",
              guest: {
                name: String(form.get("name")).trim(),
                code: String(form.get("code")).trim(),
                group: form.get("group") === "G2" ? "G2" : "G1",
              },
            });
          }}
        >
          <label>
            Emri në projektor
            <input
              autoComplete="off"
              name="name"
              placeholder="P.sh. Arta"
              minLength={2}
              maxLength={26}
              required
            />
          </label>
          <label>
            Grupi
            <select name="group">
              <option>G1</option>
              <option>G2</option>
            </select>
          </label>
          <label>
            Kodi RideShare nga projektori
            <input
              name="code"
              required
              pattern="[0-9]{8}"
              maxLength={8}
              inputMode="numeric"
              placeholder="8 shifra"
            />
          </label>
          <p>
            Emri shfaqet me shenjën V. Kjo hyrje nuk regjistron prani ose pikë.
          </p>
          <button className="rd-main">Hyr si vizitor →</button>
        </form>
      )}
      <a className="rd-preview" href="/rideshare/demo">
        Shiko si funksionon · 60 sekonda ↗
      </a>
    </>
  );
}
function Welcome({
  view,
  send,
  teacher,
}: {
  view: View | null;
  send: Send;
  teacher: boolean;
}) {
  const [scope, pick] = useState<Scope>("both");
  const practice = usePathname() === "/staff/rideshare/test";
  return (
    <div className="rd-welcome">
      <section className="rd-hero">
        <Road />
        <div>
          <div className="rd-kicker">JAVA 15 · G1 + G2</div>
          <h1>Drejt AAB-së</h1>
          <p>Ofro vende si Dritoni ose udhëto si Arta.</p>
        </div>
      </section>
      <section className="rd-panel">
        {!view && !teacher ? (
          <Entry send={send} />
        ) : !view ? (
          <>
            <h2>Hyr te projektori</h2>
            <p>
              Hyr si profesor për të hapur një raund dhe për të ndjekur
              rezervimet.
            </p>
            <a
              className="rd-main"
              href="/signin?callbackUrl=%2Fstaff%2Frideshare"
            >
              Hyr me profilin e lëndës →
            </a>
          </>
        ) : view.staff && practice ? (
          <>
            <h2>Prova teknike e RideShare</h2>
            <p>Ky mjedis është i ndarë nga raundi i klasës.</p>{" "}
            <button onClick={() => send({ action: "rehearse", scope: "both" })}>
              Prova teknike · Vetëm vizitorë · 12 min
            </button>
            <a href="/staff/rideshare">Kthehu te klasa</a>
          </>
        ) : view.staff ? (
          <>
            <h2>Hap eksperimentin</h2>
            <p>
              <a href="/staff/rideshare/prova">
                Prova private · 40 emra nga regjistri →
              </a>
            </p>
            <a href="/rideshare/demo">
              Provo animacionin · 10 shoferë dhe 30 udhëtarë →
            </a>
            <p>
              Zgjidh grupin që do të marrë pjesë. Projekto këtë faqe në klasë.
              Studentët hapin Javën 15 dhe zgjedhin RideShare.
            </p>
            <GroupPick scope={scope} pick={pick} />
            <p>
              Një raund zgjat deri në 90 minuta. Kur e mbyll, lista e simulimit
              fshihet.
            </p>
            <button
              className="rd-main"
              onClick={() => send({ action: "start", scope })}
            >
              Fillo raundin →
            </button>
            <a href="/staff/rideshare/test">Provo ngarkesën veçmas →</a>
          </>
        ) : (
          <>
            <h2>
              {view.me?.name} · {view.me?.group}
            </h2>
            <p>
              Po presim që profesori të hapë raundin për grupin tënd. Mbaje
              faqen hapur.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
export default function Ride() {
  const [cinema, project] = useState("");

  const [view, set] = useState<View | null | undefined>(undefined),
    [busy, work] = useState(false),
    [error, warn] = useState(""),
    [lost, offline] = useState(false);
  const practice = usePathname() === "/staff/rideshare/test";
  const teacher = usePathname().startsWith("/staff/");
  const busyRef = useRef(false),
    seq = useRef(0);
  const load = useCallback(
    async (cmd?: Command) => {
      if (busyRef.current || (!cmd && document.hidden)) return;
      if (cmd) {
        busyRef.current = true;
        work(true);
        warn("");
      }
      const key = ++seq.current;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const started = performance.now();
        const response = await fetch(
          practice ? "/api/ride?practice=1" : "/api/ride",
          {
            cache: "no-store",
            signal: controller.signal,
            ...(cmd
              ? {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(cmd),
                }
              : {}),
          },
        );
        const data = await response.json();
        clearTimeout(timeout);
        if (key !== seq.current) return;
        offline(false);
        if (response.status === 401) {
          set(null);
          if (cmd) warn("Hyr përsëri në RideShare.");
          return;
        }
        if (!response.ok) {
          if (response.status === 403) set(null);
          if (response.status >= 500) offline(true);
          warn(data.error);
          return;
        }
        if (data.staff && data.round?.rehearsal && data.server) {
          const received = performance.now();
          data.round.sample = {
            received,
            rtt: received - started,
            server: data.server,
          };
        }
        set({ ...data, limited: response.headers.get("X-Ride-Only") === "1" });
        if (!cmd)
          warn((old) =>
            old.startsWith("Lidhja") || old.startsWith("Nuk u gjet një profil")
              ? ""
              : old,
          );
      } catch {
        if (key === seq.current) {
          offline(true);
          warn("Lidhja u ndërpre. Po provojmë përsëri…");
        }
      } finally {
        if (cmd) {
          busyRef.current = false;
          work(false);
        }
      }
    },
    [practice],
  );
  useEffect(() => {
    let done = false,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await load();
      if (!done)
        timer = setTimeout(poll, teacher ? 1050 : 2900 + Math.random() * 900);
    }
    void poll();
    const refresh = () => void load();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      done = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, teacher]);
  const deadline = view?.round?.until;
  useEffect(() => {
    if (!deadline) return;
    const timer = setTimeout(
      () =>
        set((prev) =>
          prev?.round?.until === deadline
            ? { ...prev, round: null, player: null }
            : prev,
        ),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline]);
  const send: Send = (cmd) => void load({ ...cmd, round: view?.round?.id });
  if (
    view?.staff &&
    view.round &&
    (view.round.rehearsal || cinema === view.round.id)
  )
    return (
      <Cinema
        live={view.round}
        lost={lost}
        close={() =>
          view.round?.rehearsal ? send({ action: "stop" }) : project("")
        }
      />
    );
  return (
    <main className="rd" id="permbajtja-kryesore">
      <header className="rd-nav">
        <a href={week} className="rd-logo">
          <span>↗</span>RideShare
        </a>
        <span className="rd-sub">AAB / Java 15</span>
        <b className={lost ? "rd-off" : ""}>
          {lost
            ? "Pa lidhje"
            : busy
              ? "Po ruhet…"
              : view?.round
                ? "● LIVE · " +
                  (view.round.scope === "both" ? "G1 + G2" : view.round.scope)
                : "SIMULIM"}
        </b>
        <a href={week}>← Java 15</a>
      </header>
      {!teacher && !view?.staff && (
        <aside className="rd-teacher">
          <b>AL</b>
          <div>
            <strong>Prof. Arben Lila</strong>
            <small>Programimi për Pajisje Mobile</small>
          </div>
          <em>
            AAB
            <br />
            2026/27
          </em>
        </aside>
      )}
      {!teacher &&
        view?.me &&
        !view.staff &&
        (view.limited ? (
          <div className="rd-score">
            <a href="/progress?view=piket">
              Pikët e mia · Hyr në kartën e studentit ↗
            </a>
          </div>
        ) : (
          <MyScore key={view.me.name + view.me.group} />
        ))}
      {error && (
        <p className="rd-error" role="alert">
          {error}{" "}
          <button
            onClick={() => {
              warn("");
              void load();
            }}
          >
            Rifresko
          </button>
        </p>
      )}
      <fieldset disabled={busy} className="rd-content">
        {view === undefined ? (
          <p role="status">Duke lidhur klasën…</p>
        ) : teacher && view && !view.staff ? (
          <div className="rd-welcome">
            <section className="rd-panel">
              <h2>Je në profilin e studentit</h2>
              <a className="rd-main" href="/rideshare">
                Vazhdo si student
              </a>
              <a href="/signin?callbackUrl=%2Fstaff%2Frideshare">
                Ndërro llogarinë për projektorin
              </a>
            </section>
          </div>
        ) : !view?.round ? (
          <Welcome view={view} send={send} teacher={teacher} />
        ) : view.staff ? (
          <Board
            round={view.round}
            send={send}
            showCinema={() => project(view.round!.id)}
          />
        ) : (
          <Student key={view.round.id} view={view} send={send} />
        )}
      </fieldset>
    </main>
  );
}
