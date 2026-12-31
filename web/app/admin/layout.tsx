"use client";
import { Urbanist } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Users,
  ShieldCheck,
  LayoutDashboard,
  KeyRound,
  History,
  UserRound,
  ArrowLeft,
  ChevronDown,
  FolderTree,
  Files,
  Moon,
  Sun,
  LogOut,
  Tags,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import SessionLoader from "@/components/SessionLoader";
import "./panel.css";
const urbanist = Urbanist({ subsets: ["latin"], variable: "--admin-font" });
const items = [
  ["", "Dashboard", "dashboard.view", LayoutDashboard],
  ["users", "Customers", "users.view", Users],
  ["administrators", "Administrators", "admins.view", ShieldCheck],
  ["roles", "Roles & permissions", "roles.view", KeyRound],
  ["prompts", "Prompts", "prompts.view", Files],
  ["categories", "Categories", "categories.view", FolderTree],
  ["tags", "Tags", "tags.view", Tags],
  ["activity-logs", "Activity logs", "activity-logs.view", History],
  ["profile", "My profile", "", UserRound],
] as const;
export default function Panel({ children }: { children: React.ReactNode }) {
  const { account, authLoading, signOut } = useApp(),
    path = usePathname(),
    router = useRouter();
  const [dark, theme] = useState(false);
  useEffect(() => {
    queueMicrotask(() => theme(localStorage.panelTheme === "dark"));
  }, []);
  useEffect(() => {
    if (!authLoading && !account) router.replace("/login");
  }, [account, authLoading, router]);
  if (authLoading || !account)
    return <SessionLoader label="Verifying session" dark={dark} />;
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
    <div
      className={`admin-shell cb ${urbanist.variable}`}
      data-palette="mono"
      data-theme={dark ? "dark" : "light"}
    >
      <div
        className="cb-mesh fixed inset-0 -z-10 overflow-hidden pointer-events-none"
        aria-hidden
      >
        <i />
        <i />
        <i />
      </div>
      <div className="workspace">
        <div className="panel">
          <header>
            <Link href="/" className="flex items-center gap-2">
              <span className="brand">
                <Image
                  src="/assets/aistudio/image_7c905294.png"
                  alt=""
                  width={40}
                  height={40}
                  className="brightness-0"
                />
              </span>
              <span className="leading-tight">
                <b className="text-lg">1stPrompts</b>
                <small>Admin workspace</small>
              </span>
            </Link>
            <nav className="tabs" aria-label="Admin pages">
              {links
                .filter(([k]) => k !== "profile")
                .map(([k, title]) => (
                  <Link
                    key={k}
                    aria-current={current?.[0] === k ? "page" : undefined}
                    href={k ? "/admin/" + k : "/admin"}
                  >
                    {title}
                  </Link>
                ))}
            </nav>
            <div className="flex gap-3 items-center ml-auto">
              <button
                className="theme"
                aria-label="Switch theme"
                onClick={() => {
                  localStorage.panelTheme = dark ? "light" : "dark";
                  theme(!dark);
                }}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
              <details
                key={path}
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    e.currentTarget.open = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") e.currentTarget.open = false;
                }}
              >
                <summary
                  aria-label={account.name + " account menu"}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <span className="avatar">
                    {account.name
                      .split(" ")
                      .slice(0, 2)
                      .map((s) => s[0])
                      .join("")}
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <article className="account">
                  <strong>{account.name}</strong>
                  <small>{account.role}</small>
                  <Link href="/admin/profile">
                    <UserRound size={16} />
                    My profile
                  </Link>
                  <Link href="/">
                    <ArrowLeft size={16} />
                    Back to website
                  </Link>
                  <button onClick={() => void signOut()}>
                    <LogOut size={16} />
                    Log out
                  </button>
                </article>
              </details>
            </div>
          </header>
          <nav className="dock" aria-label="Admin shortcuts">
            {links.map(([k, title, , Icon]) => (
              <Link
                key={k}
                href={k ? "/admin/" + k : "/admin"}
                className="cb-dock-btn"
                aria-label={title}
                aria-current={current?.[0] === k ? "page" : undefined}
              >
                <Icon size={20} />
                <span className="cb-tipr">{title}</span>
              </Link>
            ))}
          </nav>
        </div>
        <main className={path === "/admin" ? "" : "panel"}>
          {path !== "/admin" && (
            <div className="heading">
              <h1>{current?.[1] ?? "Access denied"}</h1>
              <span className="badge">
                <ShieldCheck size={16} />
                {account.role}
              </span>
            </div>
          )}
          {current && children}
        </main>
      </div>
    </div>
  );
}
