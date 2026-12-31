"use client";
import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { api, type Account } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import UserAvatar from "@/components/UserAvatar";
type Row = Account & {
  is_active: boolean;
  created_at: string;
  last_login_at: string;
  users_count: number;
  is_editable: boolean;
  is_deletable: boolean;
  event: string;
  description: string;
  causer?: { name: string };
  subject_label: string;
  ip_address: string;
};
type Group = { name: string; permissions: { name: string; label: string }[] };
const date = (v?: string | null) => (v ? new Date(v).toLocaleString() : "-");
export default function Directory() {
  const key = usePathname().split("/")[2],
    admins = key === "administrators",
    logs = key === "activity-logs",
    roles = key === "roles",
    people = !logs && !roles,
    path = "admin/" + key;
  const { account } = useApp();
  const can = (action: string) =>
    account?.permissions.includes((admins ? "admins" : key) + "." + action);
  const [filter, set] = useState<Record<string, string>>({}),
    [page, go] = useState(1),
    [pages, total] = useState(1),
    [rows, load] = useState<Row[]>([]),
    [choices, options] = useState<Row[]>([]),
    [groups, group] = useState<Group[]>([]),
    [row, edit] = useState<Row>(),
    [perms, check] = useState<string[]>([]),
    [notice, msg] = useState(""),
    [error, fail] = useState(""),
    [version, refresh] = useState(0),
    [busy, wait] = useState(false),
    [loading, pending] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (admins)
      api
        .get<{ data: Row[] }>("admin/roles")
        .then((r) =>
          options(r.data.filter((x) => x.permissions.includes("admin.access"))),
        )
        .catch((e) => fail(e.message));
    if (roles)
      api
        .get<{ data: { groups: Group[] } }>("admin/permissions")
        .then((r) => group(r.data.groups))
        .catch((e) => fail(e.message));
  }, [admins, roles]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) pending(true);
    });
    const id = setTimeout(
      () =>
        api
          .get<{ data: Row[]; meta?: { last_page: number } }>(
            path + "?" + new URLSearchParams({ ...filter, page: String(page) }),
          )
          .then((r) => {
            if (active) {
              load(r.data);
              total(r.meta?.last_page ?? 1);
            }
          })
          .catch((e) => {
            if (active) {
              load([]);
              fail(e.message);
            }
          })
          .finally(() => {
            if (active) pending(false);
          }),
      240,
    );
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [filter, page, path, version]);
  function change(k: string, v: string) {
    set({ ...filter, [k]: v });
    go(1);
  }
  function open(item?: Row) {
    edit(item);
    check(item?.permissions ?? []);
    fail("");
    dialog.current?.showModal();
  }
  async function run(task: () => Promise<unknown>, message = "Changes saved") {
    if (busy) return;
    wait(true);
    fail("");
    msg("");
    try {
      await task();
      dialog.current?.close();
      refresh((n) => n + 1);
      msg(message);
      setTimeout(() => msg(""), 3500);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const body = roles ? { ...values, permissions: perms } : values;
    void run(() =>
      row ? api.put(path + "/" + row.id, body) : api.post(path, body),
    );
  }
  const writable = row
    ? can("update") && (!roles || row.is_editable)
    : can("create");
  return (
    <article>
      {notice && (
        <p role="status" className="text-emerald-600">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-500">
          {error}
        </p>
      )}
      <div className="bar">
        {!roles && (
          <>
            <input
              type="search"
              placeholder="Search"
              onChange={(e) => change("search", e.target.value)}
            />
            {people && (
              <>
                <select
                  aria-label="Status"
                  onChange={(e) => change("status", e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                {!admins && (
                  <select
                    aria-label="Authentication provider"
                    onChange={(e) => change("provider", e.target.value)}
                  >
                    <option value="">All providers</option>
                    <option value="email">Email</option>
                    <option value="google">Google</option>
                    <option value="email_google">Email + Google</option>
                  </select>
                )}
                <select
                  aria-label="Sort"
                  onChange={(e) => change("sort", e.target.value)}
                >
                  {["created_at", "name", "email", "last_login_at"].map((k) => (
                    <option key={k} value={k}>
                      {k.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </>
            )}
            {admins && (
              <select
                aria-label="Role"
                onChange={(e) => change("role", e.target.value)}
              >
                <option value="">All roles</option>
                {choices.map((r) => (
                  <option key={r.id}>{r.name}</option>
                ))}
              </select>
            )}
            {logs && (
              <input
                placeholder="Event"
                onChange={(e) => change("event", e.target.value)}
              />
            )}
            <button
              onClick={() =>
                change("direction", filter.direction === "asc" ? "desc" : "asc")
              }
            >
              {filter.direction === "asc" ? "Ascending" : "Descending"}
            </button>
            {["from", "to"].map((k) => (
              <label key={k}>
                {k}{" "}
                <input
                  type="date"
                  onChange={(e) => change(k, e.target.value)}
                />
              </label>
            ))}
          </>
        )}
        {can("create") && (
          <button className="primary ml-auto" onClick={() => open()}>
            + Add {roles ? "role" : admins ? "administrator" : "customer"}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        {loading ? (
          <p className="animate-pulse p-6">Loading records...</p>
        ) : !rows.length ? (
          <p className="py-8">No records found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                {(logs
                  ? ["Performed by", "Action", "Record", "IP address", "Date"]
                  : roles
                    ? ["Role", "Users", "Permissions", "Actions"]
                    : [
                        "Account",
                        "Provider",
                        "Role",
                        "Status",
                        "Joined",
                        "Last login",
                        "Actions",
                      ]
                ).map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {logs ? (
                    <>
                      <td>{r.causer?.name ?? "System"}</td>
                      <td>
                        {r.event}
                        <small>{r.description}</small>
                      </td>
                      <td>{r.subject_label || "-"}</td>
                      <td>{r.ip_address}</td>
                      <td>{date(r.created_at)}</td>
                    </>
                  ) : (
                    <>
                      <td>
                        <span className="inline-flex items-center gap-2">
                          <UserAvatar
                            name={r.name}
                            src={r.avatar_url}
                            size={30}
                          />
                          <span>
                            {r.name}
                            <small>{r.email}</small>
                          </span>
                        </span>
                      </td>
                      {roles ? (
                        <>
                          <td>{r.users_count}</td>
                          <td>{r.permissions.length}</td>
                        </>
                      ) : (
                        <>
                          <td>
                            <span className="inline-flex items-center rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold">
                              {r.auth_provider_label ?? "Email"}
                            </span>
                            <small>
                              {r.google_linked
                                ? "Google connected"
                                : "Google not connected"}
                            </small>
                          </td>
                          <td>{r.role}</td>
                          <td>
                            {r.is_active ? "Active" : "Inactive"}
                            <small>
                              {r.email_verified
                                ? `Verified · ${date(r.email_verified_at)}`
                                : "Unverified"}
                            </small>
                          </td>
                          <td>{date(r.created_at)}</td>
                          <td>{date(r.last_login_at)}</td>
                        </>
                      )}
                      <td>
                        <div className="bar">
                          <button onClick={() => open(r)}>Details</button>
                          {people && can("update") && r.id !== account?.id && (
                            <>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  confirm(
                                    "Change status for " + r.name + "?",
                                  ) &&
                                  void run(() =>
                                    api.patch(path + "/" + r.id + "/status", {
                                      is_active: !r.is_active,
                                    }),
                                  )
                                }
                              >
                                {r.is_active ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      api.post(
                                        path +
                                          "/" +
                                          r.id +
                                          "/send-password-reset",
                                      ),
                                    "Reset email requested",
                                  )
                                }
                              >
                                Send reset
                              </button>
                            </>
                          )}
                          {can("delete") &&
                            (roles ? r.is_deletable : r.id !== account?.id) && (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  confirm("Delete " + r.name + "?") &&
                                  void run(
                                    () => api.delete(path + "/" + r.id),
                                    "Record removed",
                                  )
                                }
                              >
                                Delete
                              </button>
                            )}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="bar">
          <button disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          {page} / {pages}
          <button disabled={page >= pages} onClick={() => go(page + 1)}>
            Next
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        onClose={() => {
          edit(undefined);
          fail("");
        }}
      >
        <form key={row?.id ?? "new"} onSubmit={save}>
          <h2>{row?.name ?? "New record"}</h2>
          {people && row && (
            <div className="mb-4 grid gap-1 text-[13px]">
              <div className="mb-2 flex items-center gap-2">
                <UserAvatar name={row.name} src={row.avatar_url} size={44} />
                <span>
                  <strong>{row.name}</strong>
                  <small className="block">{row.email}</small>
                </span>
              </div>
              <p>
                <strong>Authentication provider:</strong>{" "}
                {row.auth_provider_label ?? "Email"}
              </p>
              <p>
                <strong>Google connected:</strong>{" "}
                {row.google_linked ? "Yes" : "No"}
              </p>
              <p>
                <strong>Email verification:</strong>{" "}
                {row.email_verified
                  ? `Verified · ${date(row.email_verified_at)}`
                  : "Unverified"}
              </p>
              <p>
                <strong>Account status:</strong>{" "}
                {row.is_active ? "Active" : "Inactive"}
              </p>
              <p>
                <strong>Registered:</strong> {date(row.created_at)}
              </p>
              <p>
                <strong>Last login:</strong> {date(row.last_login_at)}
              </p>
            </div>
          )}
          <label>
            Name
            <input
              name="name"
              required
              readOnly={!writable}
              defaultValue={row?.name}
            />
          </label>
          {people && (
            <>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  required
                  readOnly={!writable}
                  defaultValue={row?.email}
                />
              </label>
              {admins && (
                <label>
                  Role
                  <select
                    name="role"
                    required
                    defaultValue={row?.role}
                    disabled={!writable}
                  >
                    {choices.map((r) => (
                      <option key={r.id}>{r.name}</option>
                    ))}
                  </select>
                </label>
              )}
              {!row && (
                <>
                  <label>
                    Password
                    <input
                      type="password"
                      required
                      name="password"
                      autoComplete="new-password"
                    />
                  </label>
                  <label>
                    Confirm password
                    <input
                      type="password"
                      required
                      name="password_confirmation"
                      autoComplete="new-password"
                    />
                  </label>
                </>
              )}
            </>
          )}
          {roles && (
            <fieldset disabled={!writable}>
              <button
                type="button"
                onClick={() =>
                  check(groups.flatMap((g) => g.permissions.map((p) => p.name)))
                }
              >
                Select all
              </button>
              {groups.map((g) => {
                const keys = g.permissions.map((p) => p.name);
                return (
                  <div key={g.name} className="my-4">
                    <label className="font-bold">
                      <input
                        type="checkbox"
                        checked={keys.every((k) => perms.includes(k))}
                        onChange={(e) =>
                          check(
                            e.target.checked
                              ? [...new Set([...perms, ...keys])]
                              : perms.filter((k) => !keys.includes(k)),
                          )
                        }
                      />{" "}
                      {g.name}
                    </label>
                    {g.permissions.map((p) => (
                      <label className="block ml-4" key={p.name}>
                        <input
                          type="checkbox"
                          checked={perms.includes(p.name)}
                          onChange={(e) =>
                            check(
                              e.target.checked
                                ? [...perms, p.name]
                                : perms.filter((k) => k !== p.name),
                            )
                          }
                        />{" "}
                        {p.label}
                      </label>
                    ))}
                  </div>
                );
              })}
            </fieldset>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="bar">
            <button type="button" onClick={() => dialog.current?.close()}>
              Close
            </button>
            {writable && (
              <button disabled={busy} className="primary">
                Save
              </button>
            )}
          </div>
        </form>
      </dialog>
    </article>
  );
}
