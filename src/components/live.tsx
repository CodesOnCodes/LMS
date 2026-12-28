"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { endLive, joinLive, stepLive, tapLive } from "@/app/live-actions";
import type { View } from "@/lib/live";
const LOST = "Reconnecting. Check your internet.", many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
/** Follows a live game by asking the school every second or so, which works on slow phones and patchy internet. */
export function LiveGame({ id, staff, first, back }: { id: string; staff: boolean; first: View; back: string }) {
  const [v, setV] = useState(first), [left, setLeft] = useState(first.left), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [picked, setPicked] = useState<{ place: number; choice: number } | null>(null);
  const turn = useRef(0), ends = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const r = await fetch(`/live/${id}/state`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error();
      const x = (await r.json()) as View;
      if (mine !== turn.current) return; // a newer answer is on its way
      ends.current = Date.now() + x.left; setLeft(x.left); setV(x); setNote((n) => (n === LOST ? "" : n));
    } catch { if (mine === turn.current) setNote(LOST); }
  }, [id]);
  useEffect(() => {
    ends.current = Date.now() + first.left;
    let stop = false, wait: ReturnType<typeof setTimeout>;
    const go = async () => { await load(); if (!stop) wait = setTimeout(go, 1300); };
    if (staff) void go(); else void joinLive(id).catch(() => {}).then(() => { if (!stop) void go(); });
    const tick = setInterval(() => setLeft(Math.max(0, ends.current - Date.now())), 200);
    return () => { stop = true; clearTimeout(wait); clearInterval(tick); };
  }, [id, staff, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (f: () => Promise<{ error?: string }>) => {
    setBusy(true); setNote("");
    const r = await f().catch(() => ({ error: "That didn't go through. Try again." }));
    if (r.error) { setNote(r.error); setPicked(null); }
    await load(); setBusy(false);
  };
  const step = () => act(() => stepLive(id, v.place, v.phase)), mine = picked?.place === v.place ? picked.choice : v.mine, last = v.place + 1 >= v.total, right = v.right !== undefined && mine === v.right;
  const top = <header className="row between"><span>{v.title}</span>{v.phase !== "lobby" && v.phase !== "over" && <span>Question {v.place + 1} of {v.total}</span>}{staff && v.phase !== "over" ? <button className="link" disabled={busy} onClick={() => act(() => endLive(id))}>End the game</button> : <Link href={back}>Leave</Link>}</header>;
  return <div className="w">{top}
    {v.phase === "lobby" && <section key="lobby" className="scene"><h1>{staff ? "Ready to play?" : "You're in"}</h1><p>{staff ? "Ask everyone to open Home on their phone and tap Join." : "Look up. Your teacher will start soon."}</p>
      {staff && <><ul className="names" aria-label="Players">{v.names?.map((n) => <li key={n}>{n}</li>)}</ul><div className="row"><button className="b" disabled={busy || !v.players} onClick={step}>Start</button><span role="status">{v.players ? many(v.players, "player", "players") : "Waiting for players"}</span></div></>}</section>}
    {v.ask && <section key={v.place} className="scene">
      {v.phase === "ask" ? <div className="time" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}><i style={{ width: `${(100 * left) / (v.seconds * 1000)}%` }} /></div> : <div className="time" />}
      <h1 className="pre">{v.ask.prompt}</h1>
      <ol className="taps">{v.ask.options.map((o, i) => { const on = mine === i, good = v.right === i, shown = v.right !== undefined, n = v.counts?.[i]; return <li key={i}><button type="button" className={`${on ? "on" : ""}${shown ? (good ? " good" : " dim") : ""}`} disabled={staff || shown || mine !== undefined || busy} aria-pressed={staff ? undefined : on} onClick={() => { setPicked({ place: v.place, choice: i }); void act(() => tapLive(id, v.place, i)); }} style={{ "--n": n === undefined || !v.answered ? 0 : n / v.answered } as CSSProperties}><b>{String.fromCharCode(65 + i)}</b><span>{o}</span>{good && <em>Right answer</em>}{n !== undefined && <strong>{n}</strong>}</button></li>; })}</ol>
      {staff ? <div className="row between"><span role="status">{v.answered} of {many(v.players, "player", "players")} answered</span><button className="b" disabled={busy} onClick={step}>{v.phase === "ask" ? "Show the answer" : last ? "See how we did" : "Next question"}</button></div>
        : <p role="status" className="say">{v.phase === "ask" ? (mine === undefined ? "Tap your answer." : "Got it. Waiting for the others.") : mine === undefined ? "No answer this time. The next one is yours." : right ? "Right! Well done." : "Not this time. Look at the right answer above."}</p>}</section>}
    {v.phase === "over" && <section key="over" className="scene">{staff ? <><h1>{v.share === null || v.share === undefined ? "Game over" : `Together, ${Math.round(v.share)}% right`}</h1>
        {!!v.podium?.length && <ol className="podium">{v.podium.map((p) => <li key={p.rank} style={{ "--r": p.rank } as CSSProperties}><b>{p.rank}</b><span>{p.names.join(", ")}</span><small>{p.score} right</small></li>)}</ol>}
        {!!v.again?.length && <div className="stack"><h2>Worth another look</h2><ul>{v.again.map((q, i) => <li key={i}>{q}</li>)}</ul></div>}</>
      : <><h1>{v.place < 0 ? "Game over" : `You got ${v.score} of ${v.place + 1}`}</h1><p>{v.score ? "Lovely work. This was for practice, so it doesn't change your grade." : "This was for practice, so it doesn't change your grade."}</p></>}<Link className="b" href={back}>Back to the course</Link></section>}
    {note && <p role="alert" className="lost">{note}</p>}</div>;
}
