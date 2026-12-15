import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Gradebook from "../../app/staff/piket/gradebook";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});
it("reloads saved grades across tabs and filters out blank presentations but retains zero", async () => {
  const profile = {
    group: "G1",
    index: "TEST", login: null,
    accounts: [],
    tests: [null, null],
    version: 0,
    manual: [null, null, null, null],
  };
  let value: number | null = null;
  const get = vi.fn(async (url: string) =>
    Response.json(
      url.includes("?source=github")
        ? []
        : [
            {
              ...profile,
              id: "1",
              name: "Test One",
              manual: [null, null, null, value],
            },
            {
              ...profile,
              id: "2",
              name: "Test Two",
              manual: [null, null, null, 0],
            },
            { ...profile, id: "3", name: "Test Three" },
          ],
    ),
  );
  vi.stubGlobal("fetch", get);
  window.history.replaceState({}, "", "/staff/piket?prezantimet=1");
  render(<Gradebook />);
  await screen.findByText(/Prezantime të vlerësuara · 1\/3/);
  expect(screen.queryByText("Test One")).toBeNull();
  expect(screen.getByText("Test Two")).toBeTruthy();
  value = 40;
  fireEvent(
    window,
    new StorageEvent("storage", { key: "mobile-2026:gradebook-updated" }),
  );
  await screen.findByText(/Prezantime të vlerësuara · 2\/3/);
  expect(screen.getByText("Test One")).toBeTruthy();
  expect(screen.queryByText("Test Three")).toBeNull();
  value = 35;
  fireEvent.focus(window);
  await waitFor(() =>
    expect(screen.getAllByText("35").length).toBeGreaterThan(0),
  );
  expect(get.mock.calls.filter(([url]) => url.includes("github"))).toHaveLength(
    1,
  );
});

it("normalizes Albanian names and makes the CSV scope explicit", async () => {
  const rows = ["Ëma Çela", "Ema Cela", "Test Three"].map((name,i)=>({
    id:String(i+1), name, group:"G1", index:"TEST"+i, login:null,
    accounts:[], tests:[null,null], version:0, manual:[null,null,null,null],
  }));
  vi.stubGlobal("fetch",async(url:string)=>Response.json(url.includes("?source=github") ? [] : rows));
  render(<Gradebook />);
  await screen.findByText("Ëma Çela");
  fireEvent.change(screen.getByLabelText("Kërko studentin"),{target:{value:"ema cela"}});
  expect(screen.getByText("Ëma Çela")).toBeTruthy();
  expect(screen.getByText("Ema Cela")).toBeTruthy();
  expect(screen.queryByText("Test Three")).toBeNull();
  expect(screen.getByRole("button",{name:/Eksporto CSV · 2 nga 3 .*kërkim aktiv/})).toBeTruthy();
  const option=screen.getByRole("option",{name:/Emra të përsëritur/}) as HTMLOptionElement;
  fireEvent.change(screen.getByLabelText("Filtro regjistrin"),{target:{value:option.value}});
  expect(screen.getByText("Ëma Çela")).toBeTruthy();
  expect(screen.getByText("Ema Cela")).toBeTruthy();
});
