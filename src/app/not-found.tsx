import Link from "next/link";
import { Page, Panel } from "@/components/ui";
export default function NotFound() {
  return <Page title="We can't find that page"><Panel><p>It may have moved, or your account may not have access to it.</p><Link className="b" href="/home">Go to home</Link></Panel></Page>;
}
