import { readFileSync } from "node:fs";

import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("next-auth/react", () => ({ signIn: auth.signIn }));

import { CheckInResult } from "../../components/check-in-result";

const TOKEN = "a".repeat(64);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function checkInError(code: string, message: string, status: number): Response {
  return jsonResponse({ error: { code, message } }, status);
}

beforeEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  auth.signIn.mockReset();
  window.history.replaceState({}, "", "/check-in");
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.cookie = "attendance-test=; Max-Age=0; Path=/";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("student check-in", () => {
  it("registers without GitHub and retries check-in with the original held QR", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    let checks = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input) === "/api/classroom/status") return jsonResponse({ enabled: true });
      checks += 1;
      return checks === 1 ? checkInError("authentication_required", "Sign in", 401) : jsonResponse({ sessionTitle: "Ligjërata QR", duplicate: false });
    });
    auth.signIn.mockResolvedValue({ ok: true, error: null });
    const view = render(<CheckInResult />);
    const form = await view.findByRole("form", { name: "Regjistrohu me QR" });
    fireEvent.change(view.getByLabelText(/^emri$/i), { target: { value: "Arta" } });
    fireEvent.change(view.getByLabelText("Mbiemri"), { target: { value: "Kola" } });
    fireEvent.change(view.getByLabelText("Student ID"), { target: { value: "A-100" } });
    fireEvent.change(view.getByLabelText("Grupi i ushtrimeve"), { target: { value: "G1" } });
    fireEvent.change(view.getByLabelText("Emaili i fakultetit ose emaili privat"), { target: { value: "arta@gmail.com" } });
    fireEvent.submit(form);
    await view.findByRole("heading", { name: "Vijueshmëria u konfirmua" });
    expect(checks).toBe(2);
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/check-in").map(([, init]) => init?.body)).toEqual([JSON.stringify({ token: TOKEN }), JSON.stringify({ token: TOKEN })]);
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    expect(window.location.hash).toBe("");
  });

  it("captures a fragment token, removes it from browser history, and sends one POST", async () => {
    window.sessionStorage.setItem(
      "attendance-check-in",
      JSON.stringify({ token: "b".repeat(64), capturedAt: 0 }),
    );
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => {
        expect(window.sessionStorage.getItem("attendance-check-in")).toBeNull();
        return jsonResponse({
          sessionTitle: "Ligjërata 1",
          status: "present",
          recordedAt: "2026-09-17T10:00:00.000Z",
          duplicate: false,
        });
      });

    const view = render(<CheckInResult />);

    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/check-in", expect.objectContaining({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: TOKEN }),
    }));
    await waitFor(() =>
      expect(view.getByRole("status").textContent).toContain("Ligjërata 1"),
    );
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.getItem("attendance-check-in")).toBeNull();
    expect(document.cookie).not.toContain(TOKEN);
    expect(window.location.href).not.toContain(TOKEN);
  });

  it("lets a student retry a transient busy response with the same scanned code", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(checkInError("server_busy", "Service unavailable", 503))
      .mockResolvedValueOnce(jsonResponse({
        sessionTitle: "Ushtrimet 2 · G2",
        status: "present",
        recordedAt: "2026-09-24T16:45:00.000Z",
        duplicate: false,
      }));
    const view = render(<CheckInResult />);
    const retry = await view.findByRole("button", { name: "Provo sërish" });
    fireEvent.click(retry);
    await waitFor(() => expect(view.getByRole("heading", { name: "Vijueshmëria u konfirmua" })).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, request] of fetchMock.mock.calls) {
      expect(request).toMatchObject({ body: JSON.stringify({ token: TOKEN }) });
    }
  });

  it("captures and submits exactly once under React Strict Mode", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        sessionTitle: "Ligjërata Strict",
        status: "present",
        recordedAt: "2026-09-17T10:00:00.000Z",
        duplicate: false,
      }),
    );

    const view = render(
      <StrictMode>
        <CheckInResult />
      </StrictMode>,
    );

    await waitFor(() =>
      expect(view.getByRole("status").textContent).toContain("Ligjërata Strict"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe("");
  });

  it("keeps a login token in same-tab storage for at most five minutes and deletes it before callback POST", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-17T10:00:00.000Z"));
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        checkInError("authentication_required", "Authentication required", 401),
      );

    const first = render(<CheckInResult />);
    await act(async () => Promise.resolve());
    await act(async () => Promise.resolve());
    fireEvent.click(first.getByRole("button", { name: /github/i }));

    expect(JSON.parse(window.sessionStorage.getItem("attendance-check-in") ?? "{}"))
      .toEqual({ token: TOKEN, capturedAt: Date.now() });
    expect(auth.signIn).toHaveBeenCalledWith("github", { callbackUrl: "/check-in" });
    expect(window.localStorage.length).toBe(0);
    first.unmount();

    fetchMock.mockImplementation(async () => {
      expect(window.sessionStorage.getItem("attendance-check-in")).toBeNull();
      return jsonResponse({
        sessionTitle: "Ushtrimet 1",
        status: "present",
        recordedAt: "2026-09-17T10:00:01.000Z",
        duplicate: false,
      });
    });
    window.history.replaceState({}, "", "/check-in?token=must-not-be-used");
    render(<CheckInResult />);
    await act(async () => Promise.resolve());
    await act(async () => Promise.resolve());

    expect(window.sessionStorage.getItem("attendance-check-in")).toBeNull();
    expect(window.location.search).toBe("");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/check-in",
      expect.objectContaining({ body: JSON.stringify({ token: TOKEN }) }),
    );
  });

  it("deletes an OAuth handoff older than five minutes without sending another POST", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-17T10:00:00.000Z"));
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      checkInError("authentication_required", "Authentication required", 401),
    );

    const first = render(<CheckInResult />);
    await act(async () => Promise.resolve());
    await act(async () => Promise.resolve());
    fireEvent.click(first.getByRole("button", { name: /github/i }));
    expect(window.sessionStorage.getItem("attendance-check-in")).not.toBeNull();
    first.unmount();

    vi.setSystemTime(new Date("2026-09-17T10:05:00.001Z"));
    window.history.replaceState({}, "", "/check-in");
    const callback = render(<CheckInResult />);
    await act(async () => Promise.resolve());

    expect(window.sessionStorage.getItem("attendance-check-in")).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/check-in")).toHaveLength(1);
    expect(callback.getByRole("alert").textContent).toMatch(/skano qr-në/i);
  });

  it("preserves the token when the inline semester load requires re-authentication and resumes after callback", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    let checkIns = 0;
    let semesterLoads = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/check-in") {
        checkIns += 1;
        return checkInError(
          "roster_not_activated",
          "Activate your roster profile before checking in",
          409,
        );
      }
      semesterLoads += 1;
      if (semesterLoads === 1) {
        return checkInError("authentication_required", "Authentication required", 401);
      }
      return jsonResponse([
        { id: "3bcd1f08-29ee-4bf8-bb93-7c9094311bf3", title: "Vjeshtë 2026" },
      ]);
    });

    const first = render(<CheckInResult />);
    await waitFor(() => first.getByRole("button", { name: /github/i }));
    fireEvent.click(first.getByRole("button", { name: /github/i }));

    expect(JSON.parse(window.sessionStorage.getItem("attendance-check-in") ?? "{}"))
      .toMatchObject({ token: TOKEN });
    expect(auth.signIn).toHaveBeenCalledWith("github", { callbackUrl: "/check-in" });
    first.unmount();

    window.history.replaceState({}, "", "/check-in");
    const callback = render(<CheckInResult />);
    await waitFor(() => callback.getByRole("form", { name: /aktivizo profilin/i }));
    expect(JSON.parse(window.sessionStorage.getItem("attendance-check-in") ?? "{}")).toMatchObject({token:TOKEN});
    expect(checkIns).toBe(2);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("preserves the token when inline activation submit requires re-authentication and resumes after callback", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    let checkIns = 0;
    let activationAttempts = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/check-in") {
        checkIns += 1;
        return checkInError(
          "roster_not_activated",
          "Activate your roster profile before checking in",
          409,
        );
      }
      if (url === "/api/semesters") {
        return jsonResponse([
          { id: "3bcd1f08-29ee-4bf8-bb93-7c9094311bf3", title: "Vjeshtë 2026" },
        ]);
      }
      activationAttempts += 1;
      return checkInError("authentication_required", "Authentication required", 401);
    });

    const first = render(<CheckInResult />);
    await waitFor(() => first.getByRole("form", { name: /aktivizo profilin/i }));
    await waitFor(() => expect(first.queryByLabelText(/semestri/i)).toBeNull());
    fireEvent.change(first.getByLabelText(/emaili i fakultetit/i), { target: { value: "arta@example.com" } });
    fireEvent.change(first.getByLabelText(/grupi i ushtrimeve/i), { target: { value: "G1" } });
    fireEvent.change(first.getByLabelText(/^emri$/i), { target: { value: "Arta" } });
    fireEvent.change(first.getByLabelText(/mbiemri/i), { target: { value: "Kola" } });
    fireEvent.change(first.getByLabelText(/student id/i), { target: { value: "A-100" } });
    fireEvent.submit(first.getByRole("form", { name: /aktivizo profilin/i }));
    await waitFor(() => first.getByRole("button", { name: /github/i }));
    fireEvent.click(first.getByRole("button", { name: /github/i }));

    expect(activationAttempts).toBe(1);
    expect(JSON.parse(window.sessionStorage.getItem("attendance-check-in") ?? "{}"))
      .toMatchObject({ token: TOKEN });
    first.unmount();

    window.history.replaceState({}, "", "/check-in");
    const callback = render(<CheckInResult />);
    await waitFor(() => callback.getByRole("form", { name: /aktivizo profilin/i }));
    expect(JSON.parse(window.sessionStorage.getItem("attendance-check-in") ?? "{}")).toMatchObject({token:TOKEN});
    expect(checkIns).toBe(2);
  });

  it("renders activation inline and resumes the scan after a successful match", async () => {
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push(url);
      if (url === "/api/semesters") {
        return jsonResponse([
          { id: "3bcd1f08-29ee-4bf8-bb93-7c9094311bf3", title: "Vjeshtë 2026" },
        ]);
      }
      if (url === "/api/roster/activate") {
        expect(init?.body).toContain("A-100");
        return jsonResponse({ id: "roster-a" });
      }
      if (calls.filter((candidate) => candidate === "/api/check-in").length === 1) {
        return checkInError(
          "roster_not_activated",
          "Activate your roster profile before checking in",
          409,
        );
      }
      return jsonResponse({
        sessionTitle: "Ligjërata 2",
        status: "present",
        recordedAt: "2026-09-17T10:00:00.000Z",
        duplicate: false,
      });
    });

    const view = render(<CheckInResult />);
    await waitFor(() => view.getByRole("form", { name: /aktivizo profilin/i }));
    await waitFor(() => expect(view.queryByLabelText(/semestri/i)).toBeNull());
    fireEvent.change(view.getByLabelText(/emaili i fakultetit/i), { target: { value: "arta@example.com" } });
    fireEvent.change(view.getByLabelText(/grupi i ushtrimeve/i), { target: { value: "G1" } });
    fireEvent.change(view.getByLabelText(/^emri$/i), { target: { value: "Arta" } });
    fireEvent.change(view.getByLabelText(/mbiemri/i), { target: { value: "Kola" } });
    fireEvent.change(view.getByLabelText(/student id/i), { target: { value: "A-100" } });
    fireEvent.submit(view.getByRole("form", { name: /aktivizo profilin/i }));

    await waitFor(() => expect(view.getByRole("status").textContent).toContain("Ligjërata 2"));
    expect(calls.filter((candidate) => candidate === "/api/check-in")).toHaveLength(2);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("requires a fresh scan when activation finishes after the two-minute local lifetime", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-17T10:00:00.000Z"));
    window.history.replaceState({}, "", `/check-in#token=${TOKEN}`);
    let checkIns = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url === "/api/check-in") {
        checkIns += 1;
        return checkInError(
          "roster_not_activated",
          "Activate your roster profile before checking in",
          409,
        );
      }
      if (url === "/api/semesters") {
        return jsonResponse([
          { id: "3bcd1f08-29ee-4bf8-bb93-7c9094311bf3", title: "Vjeshtë 2026" },
        ]);
      }
      return jsonResponse({ id: "roster-a" });
    });

    const view = render(<CheckInResult />);
    await act(async () => Promise.resolve());
    await act(async () => Promise.resolve());
    vi.setSystemTime(new Date("2026-09-17T10:05:00.001Z"));
    expect(view.queryByLabelText(/semestri/i)).toBeNull();
    fireEvent.change(view.getByLabelText(/emaili i fakultetit/i), { target: { value: "arta@example.com" } });
    fireEvent.change(view.getByLabelText(/grupi i ushtrimeve/i), { target: { value: "G1" } });
    fireEvent.change(view.getByLabelText(/^emri$/i), { target: { value: "Arta" } });
    fireEvent.change(view.getByLabelText(/mbiemri/i), { target: { value: "Kola" } });
    fireEvent.change(view.getByLabelText(/student id/i), { target: { value: "A-100" } });
    fireEvent.submit(view.getByRole("form", { name: /aktivizo profilin/i }));
    await act(async () => Promise.resolve());
    await act(async () => Promise.resolve());

    expect(checkIns).toBe(1);
    expect(view.getByRole("alert").textContent).toMatch(/skano përsëri/i);
  });

  it("defines touch controls with a minimum height of 44 CSS pixels", () => {
    const css = readFileSync(`${process.cwd()}/app/globals.css`, "utf8");
    expect(css).toMatch(/\.student-control[^}]*min-height:\s*44px/u);
  });
});

it('still completes check-in when private browsing denies session storage',async()=>{
 window.history.replaceState({},'',`/check-in#token=${TOKEN}`);
 vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new DOMException('Blocked','SecurityError');});
 vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw new DOMException('Blocked','SecurityError');});
 vi.spyOn(globalThis,'fetch').mockResolvedValue(jsonResponse({sessionTitle:'Ora provë',status:'present',duplicate:false}));
 const view=render(<CheckInResult/>);
 await view.findByRole('heading',{name:'Vijueshmëria u konfirmua'});
 expect(window.location.hash).toBe('');
});

it('retains an unresolved QR across refresh while waiting for email registration',async()=>{
 window.history.replaceState({},'',`/check-in#token=${TOKEN}`);
 vi.spyOn(globalThis,'fetch').mockImplementation(async input=>String(input)==='/api/classroom/status'?jsonResponse({enabled:true}):checkInError('authentication_required','Sign in',401));
 const first=render(<CheckInResult/>);
 await first.findByRole('form',{name:'Regjistrohu me QR'});first.unmount();
 expect(window.location.hash).toBe('');
 const second=render(<CheckInResult/>);
 await second.findByRole('form',{name:'Regjistrohu me QR'});
 expect(second.queryByText(/Nuk ka token/)).toBeNull();
});
for(const [code,message,expected] of [['invalid_challenge','This QR code is no longer valid',/QR-ja ka skaduar/],['checkin_closed','Check-in is closed',/Regjistrimi për këtë orë është mbyllur/]] as const)it(`gives actionable Albanian recovery for ${code}`,async()=>{
 window.history.replaceState({},'',`/check-in#token=${TOKEN}`);
 vi.spyOn(globalThis,'fetch').mockResolvedValue(checkInError(code,message,409));
 const view=render(<CheckInResult/>);
 expect((await view.findByRole('alert')).textContent).toMatch(expected);
 expect(window.sessionStorage.getItem('attendance-check-in')).toBeNull();
 expect(view.getByRole('link',{name:'Hap vijueshmërinë time'}).getAttribute('href')).toBe('/student');
});
it('accepts a QR scanned into an already open check-in tab',async()=>{
 vi.spyOn(globalThis,'fetch').mockResolvedValue(jsonResponse({sessionTitle:'Ora e re',status:'present',duplicate:false}));
 const view=render(<CheckInResult/>);
 expect(view.getByRole('alert').textContent).toMatch(/Skano QR-në aktive/);
 act(()=>{window.location.hash=`token=${TOKEN}`;window.dispatchEvent(new HashChangeEvent('hashchange'));});
 await view.findByRole('heading',{name:'Vijueshmëria u konfirmua'});
 expect(window.location.hash).toBe('');
});
it('ignores a late response from an earlier QR after a new scan',async()=>{
 let finishFirst!:(r:Response)=>void;
 const firstReply=new Promise<Response>(resolve=>{finishFirst=resolve;});
 window.history.replaceState({},'',`/check-in#token=${TOKEN}`);
 const fetcher=vi.spyOn(globalThis,'fetch').mockReturnValueOnce(firstReply).mockResolvedValueOnce(jsonResponse({sessionTitle:'Ora e dytë',status:'present',duplicate:false}));
 const view=render(<CheckInResult/>);await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(1));
 act(()=>{window.location.hash=`token=${'b'.repeat(64)}`;window.dispatchEvent(new HashChangeEvent('hashchange'));});
 await view.findByText('Ora e dytë');
 await act(async()=>{finishFirst(jsonResponse({sessionTitle:'Ora e parë',status:'present',duplicate:false}));});
 expect(view.queryByText('Ora e parë')).toBeNull();
 expect(view.getByText('Ora e dytë')).toBeTruthy();
});
for(const [status,label] of [['rejected','E refuzuar'],['excused','E arsyetuar']] as const)it(`shows the recorded ${status} status instead of a false present confirmation`,async()=>{
 window.history.replaceState({},'',`/check-in#token=${TOKEN}`);
 vi.spyOn(globalThis,'fetch').mockResolvedValue(jsonResponse({sessionTitle:'Ora provë',status,duplicate:true}));
 const view=render(<CheckInResult/>);
 await view.findByText(label);
 expect(view.queryByRole('heading',{name:'Vijueshmëria u konfirmua'})).toBeNull();
 expect(view.getByRole('link',{name:'Hap vijueshmërinë time'}).getAttribute('href')).toBe('/student');
});

it("recovers an unlinked GitHub session via the existing QR session without activating another profile", async () => {
  window.history.replaceState({}, "", "/check-in#token="+TOKEN);
  let attempts = 0;
  const requests = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (url === "/api/semesters") return jsonResponse([{id:"test",title:"Test"}]);
    if (url === "/api/classroom/status") return jsonResponse({enabled:true});
    if (url !== "/api/check-in") throw new Error("Unexpected request");
    return ++attempts === 1 ? checkInError("roster_not_activated", "Activate", 409) :
      jsonResponse({sessionTitle:"QR", duplicate:false});
  });
  auth.signIn.mockResolvedValue({ok:true,error:null});
  const view = render(<CheckInResult />);
  fireEvent.click(await view.findByRole("button",{name:/Hyr me QR dhe emailin/}));
  const form=await view.findByRole("form",{name:"Regjistrohu me QR"});
  for(const [label,value] of [["Emri","Arta"],["Mbiemri","Test"],["Student ID","T01"],["Grupi i ushtrimeve","G1"],["Emaili i fakultetit ose emaili privat","test@example.org"]]){
    fireEvent.change(view.getByLabelText(label),{target:{value}});
  }
  fireEvent.submit(form);
  await view.findByRole("heading",{name:"Vijueshmëria u konfirmua"});
  expect(auth.signIn).toHaveBeenCalledWith("classroom",expect.objectContaining({token:TOKEN}));
  expect(attempts).toBe(2);
  expect(requests.mock.calls.some(([url])=>url==="/api/roster/activate")).toBe(false);
});
