"use client";
import { useState } from "react";
import { rateCard } from "@/app/life-actions";
type Card = { id: string; front: string; back: string };
/** Works through the cards that are due. Cards not known yet go to the back of the pile. */
export function Flash({ cards }: { cards: Card[] }) {
  const [pile, setPile] = useState(cards), [flipped, setFlipped] = useState(false), [turn, setTurn] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const c = pile[0];
  if (!c) return <div className="stack" role="status"><p className="ask">All done for today.</p><p className="soft">The cards you found hard come back tomorrow. The ones you know well wait longer.</p></div>;
  const rate = async (knew: boolean) => {
    setBusy(true); setError("");
    const r = await rateCard(c.id, knew).catch(() => ({ error: "That didn't save. Check your internet and try again." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setFlipped(false); setTurn(turn + 1); setPile(knew ? pile.slice(1) : [...pile.slice(1), c]);
  };
  return <div className="stack"><p className="soft">{pile.length} {pile.length === 1 ? "card" : "cards"} to go</p>
    <button key={turn} type="button" className={`flash${flipped ? " over" : ""}`} onClick={() => setFlipped(!flipped)} aria-live="polite" aria-label={flipped ? `Answer: ${c.back}. Tap to see the question.` : `Question: ${c.front}. Tap to see the answer.`}><span className="front" aria-hidden="true">{c.front}<small>Tap to turn over</small></span><span className="back" aria-hidden="true">{flipped && c.back}</span></button>
    {flipped ? <div className="row"><button type="button" className="b" disabled={busy} onClick={() => rate(true)}>I knew it</button><button type="button" className="b o" disabled={busy} onClick={() => rate(false)}>Not yet</button></div> : <p className="soft sm">Say the answer first, then turn the card.</p>}
    {error && <p role="alert" className="bad">{error}</p>}</div>;
}
