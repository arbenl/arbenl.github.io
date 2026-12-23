export const areas = [
  "Dardani",
  "Ulpianë",
  "Bregu i Diellit",
  "Mati 1",
  "Arbëri",
  "Qendër",
  "Gjilan",
  "Ferizaj",
  "Istog",
] as const;
export type Group = "G1" | "G2";
export type Scope = Group | "both";
export type Person = {
  id: number;
  name: string;
  group: Group;
  capacity: number;
  area: number;
  driver?: number;
  status?: "waiting" | "accepted";
  notice?: string;
};
export type EventRow = {
  time: number;
  actor: number;
  action: string;
  other?: number;
};
export type Round = {
  id: string;
  scope: Scope;
  invite?: string;
  sample?: { received: number; server: number; rtt: number };
  rehearsal?: boolean;
  until: number;
  people: Person[];
  events: EventRow[];
  version: number;
};
export type View = {
  staff: boolean;
  limited?: boolean;
  me: { name: string; group: Group } | null;
  player: number | null;
  round: Round | null;
};
export type State = Round & { members: Record<string, number> };
export type Identity = { key: string; name: string; group: Group };
export type Command = {
  action: string;
  registration?: { email: string; index: string; code: string };
  guest?: { name: string; code: string; group: Group };
  round?: string;
  scope?: Scope;
  capacity?: number;
  area?: number;
  target?: number;
};
export class Rule extends Error {}
export const seats = (people: Person[], id: number) =>
  people.filter((p) => p.driver === id && p.status === "accepted").length;
export function play(state: State, user: Identity, cmd: Command, now: number) {
  if (state.until <= now || state.id !== cmd.round)
    throw new Rule("Raundi ka përfunduar. Rifresko faqen.");
  if (state.scope !== "both" && state.scope !== user.group)
    throw new Rule("Ky raund është për grupin tjetër.");
  if (state.rehearsal && !user.key.startsWith("guest:"))
    throw new Rule("Prova sintetike është e mbyllur për regjistrin.");
  const people = state.people;
  let me = people.find((p) => p.id === state.members[user.key]);
  const target = people.find((p) => p.id === cmd.target);
  function event(actor: number, action: string, other?: number) {
    state.events.unshift({ time: now, actor, action, other });
    state.events.length = Math.min(state.events.length, 100);
  }
  if (cmd.action === "join" || cmd.action === "switch") {
    if (me && cmd.action === "join") return;
    if (
      cmd.action === "switch" &&
      (!me || me.driver || people.some((p) => p.driver === me?.id))
    )
      throw new Rule("Mbyll kërkesat dhe rezervimet para ndryshimit të rolit.");
    if (
      !Number.isInteger(cmd.area) ||
      !areas[cmd.area!] ||
      !Number.isInteger(cmd.capacity) ||
      cmd.capacity! < 0 ||
      cmd.capacity! > 4
    )
      throw new Rule("Zgjidh zonën dhe numrin e vendeve.");
    if (!me) {
      if (
        user.key.startsWith("guest:") &&
        (people.length >= 180 ||
          people.some((p) => p.name.toLowerCase() === user.name.toLowerCase()))
      )
        throw new Rule(
          "Emri është në përdorim ose raundi është plot. Zgjidh një emër tjetër.",
        );
      me = {
        id: people.length + 1,
        name: user.name,
        group: user.group,
        capacity: 0,
        area: 0,
      };
      people.push(me);
      state.members[user.key] = me.id;
    }
    me.capacity = cmd.capacity!;
    me.area = cmd.area!;
    delete me.notice;
    event(
      me.id,
      me.capacity ? "ofroi " + me.capacity + " vende" : "po kërkon vend",
    );
  } else {
    if (!me || !target || target.id === me.id)
      throw new Rule("Zgjidh një pjesëmarrës aktiv.");
    if (cmd.action === "request") {
      if (me.capacity || !target.capacity || me.driver)
        throw new Rule("Lejohet vetëm një kërkesë aktive.");
      if (seats(people, target.id) >= target.capacity)
        throw new Rule("Vendet u mbushën. Zgjidh një shofer tjetër.");
      me.driver = target.id;
      me.status = "waiting";
      delete me.notice;
      event(me.id, "kërkoi vend te", target.id);
    } else if (
      cmd.action === "cancel" &&
      !me.capacity &&
      me.driver === target.id
    ) {
      event(me.id, "anuloi udhëtimin me", target.id);
      delete me.driver;
      delete me.status;
    } else if (
      me.capacity &&
      target.driver === me.id &&
      target.status === "waiting"
    ) {
      if (cmd.action === "accept") {
        if (seats(people, me.id) >= me.capacity)
          throw new Rule("Të gjitha vendet janë rezervuar.");
        target.status = "accepted";
        event(me.id, "konfirmoi", target.id);
        if (seats(people, me.id) === me.capacity) {
          for (const p of people)
            if (p.driver === me.id && p.status === "waiting") {
              delete p.driver;
              delete p.status;
              p.notice = "Vendet u mbushën. Zgjidh një shofer tjetër.";
              event(p.id, "po kërkon sërish vend");
            }
        }
      } else if (cmd.action === "reject") {
        delete target.driver;
        delete target.status;
        target.notice = "Kërkesa nuk u pranua. Provo një shofer tjetër.";
        event(me.id, "refuzoi kërkesën e", target.id);
      } else throw new Rule("Veprim i panjohur.");
    } else throw new Rule("Kërkesa ka ndryshuar. Kontrollo gjendjen e fundit.");
  }
  state.version++;
}
export function project(
  state: State | null,
  identity: Identity | null,
  staff: boolean,
  now: number,
): View {
  const me = identity ? { name: identity.name, group: identity.group } : null;
  const empty = { staff, me, player: null, round: null };
  if (!state || state.until <= now) return empty;
  const { members, people, events, invite, ...meta } = state;
  if (staff) return { ...empty, round: { ...meta, invite, people, events } };
  if (state.rehearsal && !identity?.key.startsWith("guest:")) return empty;
  if (!identity || (state.scope !== "both" && state.scope !== identity.group))
    return empty;
  const player = members[identity.key] ?? null;
  if (!player) return { ...empty, round: { ...meta, people: [], events: [] } };
  const visible = people
    .filter((p) => p.id === player || p.capacity || p.driver === player)
    .map((p) =>
      p.capacity
        ? {
            ...p,
            capacity:
              p.id === player ? p.capacity : p.capacity - seats(people, p.id),
          }
        : p,
    );
  // Preserve the role of fully booked drivers without disclosing the passenger list.
  return {
    ...empty,
    player,
    round: {
      ...meta,
      people: visible.filter(
        (p) =>
          p.capacity ||
          p.id === player ||
          p.driver === player ||
          p.id === people[player - 1]?.driver,
      ),
      events: [],
    },
  };
}
