import "@fontsource-variable/figtree";
import "@fontsource-variable/bodoni-moda";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
export const metadata: Metadata = { title: "Nsaa", description: "See every child's learning gaps and close them early.", robots: { index: false } };
export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
