"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
type Dashboard = {
  stats: Record<string, number>;
  registration_trend: { points: { label: string; count: number }[] } | null;
  recent_customers: { id: number; name: string; email: string }[];
  recent_activity: { id: number; description: string; created_at: string }[];
};
export default function Overview() {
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
  return (
    <>
      <p className="mb-6">
        Welcome, {account?.name} / {account?.role}
      </p>
      <div className="grid grid-cols-2 gap-x-4 lg:grid-cols-4">
        {Object.entries(data.stats).map(([key, value]) => (
          <article key={key}>
            <small className="capitalize">{key.replaceAll("_", " ")}</small>
            <b className="text-3xl">{value}</b>
          </article>
        ))}
      </div>
      {points.length > 0 && (
        <article>
          <div className="bar justify-between">
            <h2>Registrations</h2>
            <select
              aria-label="Period"
              value={range}
              onChange={(e) => set(e.target.value)}
            >
              {["7d", "30d", "90d", "12m"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div className="flex h-40 items-end gap-1">
            {points.map((p) => (
              <div
                key={p.label}
                title={p.label + " / " + p.count}
                className="flex-1 rounded-t bg-indigo-500"
                style={{ height: Math.max(1, (p.count / max) * 100) + "%" }}
              />
            ))}
          </div>
          <div className="flex justify-between">
            <small>{points[0].label}</small>
            <small>{points.at(-1)?.label}</small>
          </div>
        </article>
      )}
      {account?.permissions.includes("users.view") && (
        <article>
          <h2>Recent customers</h2>
          {data.recent_customers.map((c) => (
            <p key={c.id}>
              {c.name} / {c.email}
            </p>
          ))}
          {!data.recent_customers.length && "No registrations yet."}
        </article>
      )}
      {account?.permissions.includes("activity-logs.view") && (
        <article>
          <h2>Recent activity</h2>
          {data.recent_activity.map((a) => (
            <p key={a.id} className="py-2">
              {a.description}
              <small>{new Date(a.created_at).toLocaleString()}</small>
            </p>
          ))}
          {!data.recent_activity.length && "No activity yet."}
        </article>
      )}
    </>
  );
}
