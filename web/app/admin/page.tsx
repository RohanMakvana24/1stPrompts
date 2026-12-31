"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  CorbelDashboard,
  LiveTile,
} from "@/components/ui/corbel-sales-dashboard";
import {
  Users,
  UserCheck,
  ShieldCheck,
  KeyRound,
  History,
  ArrowUpRight,
  Download,
  ChartColumn,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
type Dashboard = {
  stats: Record<string, number>;
  registration_trend: {
    range: string;
    points: { label: string; count: number }[];
  } | null;
  recent_customers: { id: number; name: string; email: string }[];
  recent_activity: { id: number; description: string; created_at: string }[];
};
export default function Overview() {
  const [live, setLive] = useState(false);
  return (
    <>
      <div className="panel">
        <div className="heading">
          <h1>Dashboard</h1>
          <button className="badge" onClick={() => setLive(!live)}>
            <span className="w-2 h-2 rounded-full bg-current" />
            {live ? "Live data · Show demo" : "Demo · View live data"}
          </button>
        </div>
      </div>
      {live ? (
        <div className="panel">
          <LiveOverview />
        </div>
      ) : (
        <CorbelDashboard showLive={() => setLive(true)} />
      )}
    </>
  );
}
function LiveOverview() {
  const [range, set] = useState("30d"),
    [data, load] = useState<Dashboard>(),
    [error, fail] = useState("");
  const { account } = useApp();
  useEffect(() => {
    let live = true;
    api
      .get<{ data: Dashboard }>("admin/dashboard?range=" + range)
      .then((r) => {
        if (live) load(r.data);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [range]);
  if (error) return <p role="alert">{error}</p>;
  if (!data)
    return <article className="animate-pulse">Loading dashboard...</article>;
  const points = data.registration_trend?.points ?? [],
    max = Math.max(1, ...points.map((p) => p.count));
  const s = data.stats;
  const displayedRange = data.registration_trend?.range ?? range;
  const csv = [
    "Metric,Value",
    ...Object.entries(s).map(([key, value]) => key + "," + value),
    "",
    "Registration period,Count",
    ...points.map((p) => JSON.stringify(p.label) + "," + p.count),
  ].join("\n");
  return (
    <div className="overview">
      {Object.keys(s).length > 0 && (
        <>
          <div className="toolbar">
            {points.length > 0 && (
              <div
                className="tabs"
                role="group"
                aria-label="Registration period"
              >
                {["7d", "30d", "90d", "12m"].map((k) => (
                  <button
                    key={k}
                    aria-pressed={range === k}
                    onClick={() => set(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
            <a
              className="primary ml-auto"
              href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
              download={"overview-" + displayedRange + ".csv"}
            >
              <Download size={16} />
              Export CSV
            </a>
          </div>
          <section className="metrics">
            {s.total_customers != null && (
              <>
                <LiveTile
                  tone="sky"
                  label="Total customers"
                  value={s.total_customers}
                  detail={s.new_customers_this_month + " new this month"}
                  icon={Users}
                />
                <LiveTile
                  tone="mint"
                  label="Active customers"
                  value={s.active_customers}
                  detail={s.inactive_customers + " inactive"}
                  icon={UserCheck}
                />
              </>
            )}
            {s.total_administrators != null && (
              <LiveTile
                tone="lemon"
                label="Administrators"
                value={s.total_administrators}
                detail={s.active_administrators + " active"}
                icon={ShieldCheck}
              />
            )}
            {s.total_roles != null && (
              <LiveTile
                tone="coral"
                label="Roles"
                value={s.total_roles}
                detail="Access control"
                icon={KeyRound}
              />
            )}
          </section>
        </>
      )}
      <div className="reports">
        {points.length > 0 && (
          <article>
            <h2>
              <ChartColumn size={19} />
              Registrations
            </h2>
            <strong className="text-3xl">
              {points.reduce((sum, p) => sum + p.count, 0)}
            </strong>
            <small>New customers · {displayedRange}</small>
            <div className="plot">
              {points.map((p) => (
                <div
                  key={p.label}
                  title={p.label + ": " + p.count}
                  style={{ height: (p.count / max) * 100 + "%" }}
                />
              ))}
              {!points.some((p) => p.count) && (
                <span>No registrations in this period</span>
              )}
            </div>
            <div className="flex justify-between mt-2">
              <small>{points[0].label}</small>
              <small>{points.at(-1)?.label}</small>
            </div>
          </article>
        )}
        {s.total_customers != null && (
          <article className="ocean">
            <h2>Customer verification</h2>
            <div
              className="verification-ring"
              style={{
                background: `conic-gradient(var(--cb-mint) ${s.total_customers ? (s.verified_customers / s.total_customers) * 100 : 0}%, ${s.total_customers ? "var(--cb-lemon)" : "#ffffff30"} 0)`,
              }}
            >
              <strong>{s.total_customers}</strong>
            </div>
            <div className="row">
              <i className="cb-mint" />
              Verified <b>{s.verified_customers}</b>
            </div>
            <div className="row">
              <i className="cb-lemon" />
              Unverified<b>{s.unverified_customers}</b>
            </div>
          </article>
        )}
      </div>
      <div className="feeds">
        {account?.permissions.includes("users.view") && (
          <article>
            <h2>
              <Users size={18} />
              Recent customers
              <Link aria-label="All customers" href="/admin/users">
                <ArrowUpRight size={19} />
              </Link>
            </h2>
            <small>
              {s.new_customers_last_30_days} new in the last 30 days
            </small>
            {data.recent_customers.map((c) => (
              <div className="row" key={c.id}>
                <UserRound size={17} />
                <span>
                  {c.name}
                  <small>{c.email}</small>
                </span>
              </div>
            ))}
            {!data.recent_customers.length && (
              <p className="empty">No customers yet</p>
            )}
          </article>
        )}
        {account?.permissions.includes("activity-logs.view") && (
          <article>
            <h2>
              <History size={18} />
              Recent activity
              <Link href="/admin/activity-logs" aria-label="All activity">
                <ArrowUpRight size={19} />
              </Link>
            </h2>
            {data.recent_activity.map((a) => (
              <div key={a.id} className="row">
                <i className="cb-sky" />
                {a.description}
                <small className="ml-auto text-right">
                  {new Date(a.created_at).toLocaleString()}
                </small>
              </div>
            ))}
            {!data.recent_activity.length && "No activity yet."}
          </article>
        )}
      </div>
      {!Object.keys(s).length &&
        !account?.permissions.includes("activity-logs.view") && (
          <article>
            Welcome, {account?.name}.{" "}
            <Link href="/admin/profile">Manage your profile</Link>
          </article>
        )}
    </div>
  );
}
