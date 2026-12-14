import { redirect } from "next/navigation";
import Link from "next/link";
import { AccountDashboard } from "@/components/AccountDashboard";
import { readSession } from "@/lib/milogServer";

export default async function AccountPage() {
  if (!await readSession()) redirect("/login?next=/account");
  return <>
    {process.env.NODE_ENV === "development" ? <div className="mx-auto max-w-5xl px-4 pt-6 text-sm md:px-6"><Link href="/account/preview" className="underline">Preview subscription screens with sample data</Link></div> : null}
    <AccountDashboard />
  </>;
}
