"use client";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { Download } from "./print";

type Props = { action: (s: FormState, fd: FormData) => Promise<FormState>; hidden?: Record<string, string | number>; children: ReactNode; clear?: boolean; className?: string };
/** A form that shows the action's answer and keeps what was typed if something is wrong. */
export function Form({ action, hidden = {}, children, clear, className = "stack" }: Props) {
  const [state, send, busy] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (clear && state.ok) ref.current?.reset(); if (state.cheer) dispatchEvent(new Event("cheer")); }, [state, clear]);
  return (
    <form ref={ref} action={send} className={className} aria-busy={busy} onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => send(fd));
    }}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {state.error && <p role="alert" className="bad">{state.error}</p>}
      {state.ok && <p role="status" className="good">{state.ok}</p>}
      {state.rows && <><Download rows={state.rows} name="new-accounts.csv" /><div className="scroll"><table><thead><tr>{state.rows[0]!.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{state.rows.slice(1).map((r) => <tr key={r[1]}>{r.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody></table></div></>}
    </form>
  );
}
