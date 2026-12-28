"use client";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/form";

type Props = { action: (s: FormState, fd: FormData) => Promise<FormState>; hidden?: Record<string, string | number>; children: ReactNode; clear?: boolean; className?: string };
/** A form that shows the action's answer and keeps what was typed if something is wrong. */
export function Form({ action, hidden = {}, children, clear, className = "stack" }: Props) {
  const [state, send, busy] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (clear && state.ok) ref.current?.reset(); }, [state, clear]);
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
    </form>
  );
}
