"use client";
import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { colloquiumLink, colloquiumTitle } from '../../lib/colloquium/assessment';
import type { ColloquiumGroup, ColloquiumResult, ColloquiumStaffState, ColloquiumWeek } from '../../lib/colloquium/types';
import { quizApi, quizMessage, Results, Timer } from './shared';
function RoomLink({ roomId, token, week }: { roomId: string; token: string; week: ColloquiumWeek }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [link] = useState(() => `${typeof location === 'undefined' ? '' : location.origin}${colloquiumLink('/colloquium', week)}#${new URLSearchParams({ room: roomId, token })}`);
  useEffect(() => {
    if (canvas.current) void QRCode.toCanvas(canvas.current, link, { width: 240, margin: 2, errorCorrectionLevel: 'M' }).catch(() => {});
  }, [link]);
  return <div className="cq-share"><canvas ref={canvas} role="img" aria-label="QR-ja e grupit për kolokviumin" /><label>Lidhja për studentët<input readOnly value={link} onFocus={event => event.currentTarget.select()} /></label><button onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{copied ? 'Lidhja u kopjua' : 'Kopjo lidhjen'}</button><a href={link} target="_blank" rel="noreferrer">Hap lidhjen e grupit ↗</a></div>;
}
export function ColloquiumStaff({ week = 7 }: { week?: ColloquiumWeek }) {
  const [state, setState] = useState<ColloquiumStaffState | null>(null);
  const [results, setResults] = useState<ColloquiumResult[]>([]);
  const [resultsLoading, setResultsLoading] = useState(true);
  const [resultsMessage, setResultsMessage] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const locked = useRef(false);
  const apply = useCallback((next: ColloquiumStaffState) => { setState(next); setOffset(Date.parse(next.serverTime) - Date.now()); }, []);
  useEffect(() => {
    let active = true; let fetching = false; let fetchingResults = false;
    const poll = async () => {
      if (fetching || locked.current) return;
      fetching = true;
      try {
        const next = await quizApi<ColloquiumStaffState>(colloquiumLink('/api/staff/colloquium', week));
        if (active) { apply(next); setMessage(null); }
      } catch (error) { if (active) setMessage(quizMessage(error)); }
      finally { fetching = false; }
    };
    // Published scores must not wait behind the group/participant request.
    const pollResults = async () => {
      if (fetchingResults) return;
      fetchingResults = true;
      try {
        const scores = await quizApi<ColloquiumResult[]>(colloquiumLink('/api/colloquium/results', week));
        if (active) { setResults(scores); setResultsMessage(null); }
      } catch (error) { if (active) setResultsMessage(quizMessage(error)); }
      finally { fetchingResults = false; if (active) setResultsLoading(false); }
    };
    void poll(); void pollResults();
    const timer = setInterval(() => { void poll(); }, 2500);
    const resultsTimer = setInterval(() => { void pollResults(); }, 10000);
    return () => { active = false; clearInterval(timer); clearInterval(resultsTimer); };
  }, [apply, retryVersion, week]);
  function retry() { setResultsLoading(true); setRetryVersion(value => value + 1); }
  async function action(groupName: ColloquiumGroup, roomId?: string) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage(null);
    try { apply(await quizApi<ColloquiumStaffState>(roomId ? `/api/staff/colloquium/${roomId}/start` : '/api/staff/colloquium', roomId ? {} : week === 12 ? { groupName, weekNumber: week } : { groupName })); }
    catch (error) { setMessage(quizMessage(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  return <main className="cq-shell cq-staff" id="permbajtja-kryesore"><header className="cq-header"><a href="/staff">← Paneli i profesorit</a><p className="eyebrow">Programimi për Pajisje Mobile · Java {week}</p><h1>{colloquiumTitle(week)}</h1><p>Hapni pritjen për grupin, ndani lidhjen dhe filloni kur studentët të jenë gati.</p><p><a href="#cq-results">Shiko rezultatet</a> · <button type="button" disabled={resultsLoading} onClick={retry}>Rifresko rezultatet</button></p><p><a href={colloquiumLink("/staff/colloquium/preview", week)}>Hap provën private · pa ndikim në G1/G2</a> · <a href={colloquiumLink("/staff/colloquium", week === 7 ? 12 : 7)}>{week === 7 ? "Kolokviumi II" : "Kolokviumi I"}</a></p></header>{message && <p className="cq-notice" role="alert">{message} <button type="button" onClick={retry}>Provo përsëri</button></p>}{!state && !message && <p role="status">Duke ngarkuar grupet…</p>}
    {state && <div className="cq-groups">{(['G1', 'G2'] as const).map(groupName => {
      const room = state.rooms.find(item => item.groupName === groupName);
      return <section className="cq-panel" key={groupName} aria-labelledby={`cq-${groupName}`}><p className="eyebrow">Java {week} · 10 pikë</p><h2 id={`cq-${groupName}`}>Grupi {groupName}</h2>{!room ? <><p>Hapja e pritjes lejon hyrjen e studentëve. Koha fillon vetëm me butonin Fillo.</p><button className="cq-primary" disabled={busy} onClick={() => { void action(groupName); }}>Hap pritjen për {groupName}</button></> : <><p className="cq-badge">{room.state === 'lobby' ? 'Pritja është e hapur' : room.state === 'live' ? 'Kolokviumi në zhvillim' : 'Koha përfundoi'}</p>{room.state !== 'finished' && <RoomLink roomId={room.id} token={room.token} week={week} />}<h3>{room.joinedCount} studentë të regjistruar</h3>{room.participants.length ? <ul className="cq-participants">{room.participants.map((student, index) => <li key={index}>{student.fullName}{student.submitted ? <span>U dorëzua</span> : null}</li>)}</ul> : <p>Studentët shfaqen këtu pasi hyjnë në grup.</p>}{room.state === 'lobby' && <><p>Të gjithë marrin të njëjtën kohë: 600 sekonda. Fillimi nuk mund të kthehet prapa.</p><button className="cq-primary" disabled={busy} onClick={() => { void action(groupName, room.id); }}>Fillo {groupName} · 10 minuta</button></>}{room.state === 'live' && room.deadline && <Timer deadline={room.deadline} offset={offset} />}</>}</section>;
    })}</div>}<Results results={results} week={week} loading={resultsLoading} error={resultsMessage} onRetry={retry} /></main>;
}
