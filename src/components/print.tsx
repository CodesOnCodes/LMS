"use client";
import { writeCsv } from "@/lib/csv";
export const PrintButton = ({ children }: { children: string }) => <button type="button" className="b noprint" onClick={() => window.print()}>{children}</button>;
export function Download({ rows, name }: { rows: string[][]; name: string }) {
  return <button type="button" className="b" onClick={() => {
    const url = URL.createObjectURL(new Blob([writeCsv(rows)], { type: "text/csv" })), a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }}>Download the list</button>;
}
