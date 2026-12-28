const f = new Intl.NumberFormat("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cedis = (pesewas: number) => `GH₵ ${f.format(pesewas / 100)}`;
/** Turns "1,250.5" into pesewas without rounding, or null. */
export function pesewas(text: string): number | null {
  const m = text.replace(/,/g, "").trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
