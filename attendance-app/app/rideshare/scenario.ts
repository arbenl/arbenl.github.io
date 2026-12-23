import {
  play,
  type State,
  type Command,
  type Identity,
  type Round,
} from "@/lib/ride";
const names =
  "Dritoni Kodra|Era Blini|Lisi Mali|Hana Drita|Bledi Pema|Vesa Drini|Albi Hasa|Nora Dielli|Bardhi Bregu|Diona Guri|Arta Lisi|Erion Bardha|Elira Blini|Gent Pranvera|Lira Lumi|Ardi Shala|Tina Dushku|Roni Dema|Lea Kodra|Flori Artë|Sara Pema|Alma Bregu|Drin Drita|Mira Guri|Luan Lisi|Ana Lumi|Ilir Mali|Rina Vera|Dren Blini|Jona Fusha|Lind Agimi|Vala Drini|Aron Dielli|Nita Bleta|Genti Mali|Lola Hasa|Rinor Lisi|Dea Drita|Jon Kodra|Bora Guri".split(
    "|",
  );
export const stages = [
  [0, "Shoferët"],
  [5, "Udhëtarët"],
  [12, "Kërkesat"],
  [20, "Vendimet"],
  [32, "Riprovo"],
  [39, "Nisja"],
  [60, "Mbërritja"],
] as const;
function scenario() {
  const state: State = {
    id: "demo",
    until: 100000,
    version: 0,
    people: [],
    members: {},
    scope: "both",
    events: [],
  };
  const frames: { at: number; round: Round }[] = [];
  function act(at: number, id: number, cmd: Command) {
    const user: Identity = {
      name: names[id - 1],
      key: "demo" + id,
      group: id % 2 ? "G1" : "G2",
    };
    play(state, user, { ...cmd, round: state.id }, Math.round(at * 1000));
    frames.push({
      at,
      round: {
        ...state,
        people: state.people.map((p) => ({ ...p })),
        events: [...state.events],
      },
    });
  }
  for (let i = 0; i < 40; i++)
    act(i < 10 ? i * 0.45 : 5 + (i - 10) * 0.21, i + 1, {
      action: "join",
      capacity: i < 10 ? 3 : 0,
      area: [8, 6, 7, 0, 1, 2, 3, 4, 5, 0][i % 10],
    });
  const refused = [3, 5, 9];
  for (let i = 0; i < 30; i++)
    act(12 + i * 0.24, 11 + i, { action: "request", target: (i % 10) + 1 });
  for (let i = 0; i < 30; i++)
    act(20 + i * 0.38, (i % 10) + 1, {
      action: refused.includes(i) ? "reject" : "accept",
      target: 11 + i,
    });
  refused.forEach((i, j) =>
    act(32 + j, 11 + i, {
      action: "request",
      target: refused[(j + 1) % 3] + 1,
    }),
  );
  refused.forEach((i, j) =>
    act(35 + j, refused[(j + 1) % 3] + 1, { action: "accept", target: 11 + i }),
  );
  return frames.reverse();
}
const frames = scenario();
export function demoAt(second: number) {
  return frames.find((f) => f.at <= second)!.round;
}
