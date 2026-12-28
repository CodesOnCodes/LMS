"use client";
import { useEffect, useState, type ReactNode } from "react";
// Kept on the device, and shown by /offline.html when there is no internet. Only lesson text is ever kept.
const KEY = "nsaa-lessons";
type Lesson = { id: string; title: string; body: string; course: string };
type Kept = { owner: string; lessons: Lesson[] };
const read = (): Kept | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
export function SaveOffline({ owner, lesson }: { owner: string; lesson: Lesson }) {
  const [on, setOn] = useState<boolean | null>(null), [note, setNote] = useState("");
  useEffect(() => {
    const k = read(), had = !!k && k.owner === owner && k.lessons.some((l) => l.id === lesson.id);
    if (had) localStorage.setItem(KEY, JSON.stringify({ owner, lessons: k.lessons.map((l) => (l.id === lesson.id ? lesson : l)) })); // keep the newest wording
    setOn("serviceWorker" in navigator ? had : null);
  }, [owner, lesson.id, lesson.title, lesson.body, lesson.course]); // eslint-disable-line react-hooks/exhaustive-deps
  if (on === null) return null;
  return <div className="stack" style={{ gap: 8 }}><button type="button" className="b o" onClick={async () => {
    try {
      const k = read(), rest = k?.owner === owner ? k.lessons.filter((l) => l.id !== lesson.id) : [];
      if (!on) { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; }
      localStorage.setItem(KEY, JSON.stringify({ owner, lessons: on ? rest : [...rest, lesson] }));
      setOn(!on); setNote(on ? "Removed from this device." : "Saved. Open the app without internet to read it.");
    } catch { setNote("This device couldn't save it."); }
  }}>{on ? "Remove from this device" : "Save to read offline"}</button>{note && <p role="status" className="soft sm">{note}</p>}</div>;
}
/** Clears another person's lessons, so a shared device never shows them to the next one. */
export function OfflineGuard({ owner }: { owner: string }) {
  useEffect(() => { if (read() && read()!.owner !== owner) localStorage.removeItem(KEY); }, [owner]);
  return null;
}
export const SignOut = ({ action, children }: { action: () => Promise<void>; children: ReactNode }) => <form action={action} onSubmit={() => localStorage.removeItem(KEY)}><button>{children}</button></form>;
