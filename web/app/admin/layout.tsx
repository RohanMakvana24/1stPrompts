"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Menu,
  Users,
  ShieldCheck,
  LayoutDashboard,
  KeyRound,
  History,
  UserRound,
  ArrowLeft,
  Moon,
  Sun,
  LogOut,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import "./panel.css";
const items = [
  ["", "Overview", "dashboard.view", LayoutDashboard],
  ["users", "Customers", "users.view", Users],
  ["administrators", "Administrators", "admins.view", ShieldCheck],
  ["roles", "Roles & permissions", "roles.view", KeyRound],
  ["activity-logs", "Activity logs", "activity-logs.view", History],
  ["profile", "My profile", "", UserRound],
] as const;
export default function Panel({ children }: { children: React.ReactNode }) {
  const { account, authLoading, signOut } = useApp(),
    path = usePathname(),
    router = useRouter();
  const [open, toggle] = useState(false),
    [dark, theme] = useState(false);
  useEffect(() => {
    queueMicrotask(() => theme(localStorage.panelTheme === "dark"));
  }, []);
  useEffect(() => {
    if (!authLoading && !account) router.replace("/login");
  }, [account, authLoading, router]);
  if (authLoading || !account)
    return <p className="p-10">Checking session...</p>;
  if (!account.is_admin)
    return (
      <main className="p-10">
        Access denied. <Link href="/">Back to Website</Link>
      </main>
    );
  const links = items.filter(
    ([k, , p]) =>
      (!p || account.permissions.includes(p)) &&
      (k !== "administrators" || account.role === "Super Admin"),
  );
  const current = links.find(([k]) => k === (path.split("/")[2] || ""));
  return (
    <div className={"panel " + (dark ? "night " : "") + (open ? "shift" : "")}>
      <aside>
        <strong className="text-xl">1stPrompts</strong>
        <small>WORKSPACE</small>
        {links.map(([k, title, , Icon]) => (
          <Link
            key={k}
            href={k ? "/admin/" + k : "/admin"}
            onClick={() => toggle(false)}
            className={current?.[0] === k ? "selected" : ""}
          >
            <Icon size={18} />
            {title}
          </Link>
        ))}
        <div className="mt-auto">
          <Link href="/">
            <ArrowLeft size={18} />
            Back to Website
          </Link>
        </div>
      </aside>
      <section className="min-w-0 flex-1">
        <header>
          <button aria-label="Toggle navigation" onClick={() => toggle(!open)}>
            <Menu size={19} />
          </button>
          <span className="mr-auto hidden sm:block">
            Admin / {current?.[1]}
          </span>
          <button
            aria-label="Switch theme"
            onClick={() => {
              localStorage.panelTheme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <details className="relative">
            <summary className="cursor-pointer">{account.name}</summary>
            <article className="absolute right-0 z-10 w-52">
              <Link href="/admin/profile">My profile</Link>
              <button onClick={() => void signOut()}>
                <LogOut size={15} />
                Log out
              </button>
            </article>
          </details>
        </header>
        <main className="mx-auto max-w-7xl p-4 md:p-9">
          <h1>{current?.[1] ?? "Access denied"}</h1>
          {current && children}
        </main>
      </section>
    </div>
  );
}
