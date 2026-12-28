"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { saveAnswers, submitQuiz } from "@/app/course-actions";
import type { Answers, Kind } from "@/lib/quiz";

type Q = { id: string; kind: Kind; prompt: string; options: string[]; points: number };
export function TakeQuiz({ attemptId, questions, saved, ends }: { attemptId: string; questions: Q[]; saved: Answers; ends: number | null }) {
  const [a, setA] = useState(saved), [left, setLeft] = useState<number | null>(null), [note, setNote] = useState(""), [sure, setSure] = useState(false), [busy, go] = useTransition();
  const latest = useRef(a), timer = useRef<ReturnType<typeof setTimeout>>(undefined), sent = useRef(false);
  const hand = useCallback(() => {
    if (sent.current) return;
    sent.current = true;
    clearTimeout(timer.current);
    go(async () => {
      try { const r = await submitQuiz(attemptId, latest.current); if (r.error) setNote(r.error); }
      catch { sent.current = false; setNote("We couldn't reach the school. Check your connection and hand in again."); }
    });
  }, [attemptId]);
  useEffect(() => {
    if (!ends) return;
    const t = () => { const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); setLeft(s); if (!s) hand(); };
    t(); const i = setInterval(t, 1000);
    return () => clearInterval(i);
  }, [ends, hand]);
  const put = (id: string, v: string[]) => {
    const next = { ...latest.current, [id]: v };
    latest.current = next; setA(next); setSure(false); setNote("Saving…");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveAnswers(attemptId, latest.current).then((r) => setNote(r.error ?? "Saved"), () => setNote("Not saved yet. Check your connection.")), 600);
  };
  const empty = questions.filter((q) => !a[q.id]?.some((x) => x.trim())).length;
  return <div className="col">{left !== null && <div className={`clock${left < 60 ? " low" : ""}`} role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left</div>}
    {questions.map((q, n) => { const mine = a[q.id] ?? []; return <fieldset className="p" key={q.id} disabled={busy}><legend style={{ float: "left" }}><span className="soft sm">Question {n + 1}, {q.points} {q.points > 1 ? "points" : "point"}</span><p className="ask pre">{q.prompt}</p></legend>
      {q.kind === "short" ? <input aria-label="Your answer" value={mine[0] ?? ""} maxLength={500} onChange={(e) => put(q.id, [e.target.value])} /> : q.kind === "written" ? <textarea aria-label="Your answer" value={mine[0] ?? ""} maxLength={10000} onChange={(e) => put(q.id, [e.target.value])} />
      : <div className="stack">{q.kind === "multi" && <p className="soft">Choose every right answer.</p>}{q.options.map((o, i) => { const v = String(i); return <label className="choice" key={i}><input type={q.kind === "multi" ? "checkbox" : "radio"} name={q.id} checked={mine.includes(v)} onChange={(e) => put(q.id, q.kind === "multi" ? (e.target.checked ? [...mine, v] : mine.filter((x) => x !== v)) : [v])} />{o}</label>; })}</div>}</fieldset>; })}
    <div className="p"><div className="row between"><span className="soft" role="status">{note || `${questions.length - empty} of ${questions.length} answered`}</span><button className="b" disabled={busy} onClick={() => (empty && !sure ? setSure(true) : hand())}>{busy ? "Handing in…" : sure && empty ? "Hand in anyway" : "Hand in"}</button></div>{sure && empty > 0 && <p className="bad" role="alert">{empty} {empty > 1 ? "questions have" : "question has"} no answer yet.</p>}</div></div>;
}
