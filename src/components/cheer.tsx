"use client";
import { useEffect, useState } from "react";
/** A woven ribbon that sweeps across the screen when someone finishes something. */
export function Cheer() {
  const [n, setN] = useState(0);
  useEffect(() => { const go = () => setN((x) => x + 1); addEventListener("cheer", go); return () => removeEventListener("cheer", go); }, []);
  return n ? <i key={n} className="cheer" aria-hidden="true" /> : null;
}
