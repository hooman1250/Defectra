import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Pencil, Plus } from "lucide-react";
import { api, cache, qs, useAll, useData, type User, type Page } from "./api";
import {
  Avatar,
  Badge,
  Empty,
  Field,
  Form,
  Heading,
  Modal,
  Pager,
  Panel,
  Result,
  date,
  useSave,
  useSession,
} from "./ui";
import type { Named } from "./domain";
type Account = User & {
  roles: string[];
  teams: string[];
  groups: number[];
  is_active: boolean;
};
type Role = Named & { system: boolean; permissions: string[] };

function ProfileFields({ item }: { item?: User }) {
  return (
    <>
      <Field title="Full name">
        <input name="full_name" required defaultValue={item?.full_name} />
      </Field>
      <Field title="Email">
        <input name="email" required type="email" defaultValue={item?.email} />
      </Field>
      <Field title="Job title">
        <input name="job_title" defaultValue={item?.job_title} />
      </Field>
      <Field title="Department">
        <input name="department" defaultValue={item?.department} />
      </Field>
    </>
  );
}
function Checks({
  options,
  selected,
  name,
}: {
  options: Named[];
  selected?: string[];
  name: string;
}) {
  return (
    <div className="checks">
      {options.map((o) => (
        <label key={o.id}>
          <input
            type="checkbox"
            name={name}
            defaultChecked={selected?.includes(o.id)}
            value={o.id}
          />
          {o.name}
        </label>
      ))}
    </div>
  );
}
function UserForm({ item, close }: { item?: Account; close: () => void }) {
  const { user } = useSession();
  const can = user.rights.includes("roles.manage");
  const roles = useAll<Role>("roles/", can);
  const teams = useAll<Named>("teams/");
  const groups = useAll<{ id: number; name: string }>("groups/");
  async function save(d: FormData) {
    const data = Object.fromEntries(d);
    if (!data.password) delete data.password;
    await api(
      item ? "users/" + item.id + "/" : "users/",
      item ? "PATCH" : "POST",
      {
        ...data,
        ...(groups.data ? { groups: d.getAll("groups") } : {}),
        is_active: d.has("is_active"),
        ...(teams.data ? { teams: d.getAll("teams") } : {}),
        ...(roles.data ? { roles: d.getAll("roles") } : {}),
      },
    );
  }
  return (
    <Modal title={item ? "Edit user" : "New user"} large close={close}>
      <Form
        submit={save}
        cancel={close}
        button={item ? "Save changes" : "Create user"}
      >
        <div className="fields">
          <Field title="Username">
            <input
              name="username"
              required
              autoComplete="off"
              defaultValue={item?.username}
            />
          </Field>
          <Field title={item ? "New password (optional)" : "Password"}>
            <input
              name="password"
              autoComplete="new-password"
              type="password"
              required={!item}
              minLength={8}
            />
          </Field>
          <ProfileFields item={item} />
        </div>
        <label className="check">
          <input
            name="is_active"
            type="checkbox"
            defaultChecked={item?.is_active ?? true}
          />
          Active account
        </label>
        {can && (
          <>
            <h3>Global roles</h3>
            <p>
              These permissions apply across all projects. Assign access to a
              single project from its team section.
            </p>
            <Result query={roles}>
              {(rows) => (
                <Checks name="roles" options={rows} selected={item?.roles} />
              )}
            </Result>
          </>
        )}
        <h3>Groups</h3>
        <Result query={groups}>
          {(rows) =>
            rows.length ? (
              <Checks
                name="groups"
                options={rows.map((g) => ({ ...g, id: String(g.id) }))}
                selected={item?.groups.map(String)}
              />
            ) : (
              <p>No groups yet.</p>
            )
          }
        </Result>
        <h3>Teams</h3>
        <Result query={teams}>
          {(rows) =>
            rows.length ? (
              <Checks name="teams" options={rows} selected={item?.teams} />
            ) : (
              <p>No teams yet.</p>
            )
          }
        </Result>
      </Form>
    </Modal>
  );
}
export function UsersPage() {
  const { user } = useSession();
  const [page, set] = useState(1),
    [search, find] = useState("");
  const [dialog, open] = useState(""),
    [item, edit] = useState<Account>();
  const rows = useData<Page<Account>>(
    "users/?" + qs({ search, page, limit: 15 }),
  );
  const teams = useAll<Named>("teams/");
  const groups = useAll<{ id: number; name: string }>("groups/");
  const [team, pick] = useState<Named>();
  const close = () => open("");
  return (
    <>
      <Heading title="Users" sub="Manage accounts and workspace teams.">
        <button
          onClick={() => {
            pick(undefined);
            open("group");
          }}
        >
          New group
        </button>
        <button
          onClick={() => {
            pick(undefined);
            open("team");
          }}
        >
          New team
        </button>
        <button
          className="primary"
          onClick={() => {
            edit(undefined);
            open("user");
          }}
        >
          <Plus />
          New user
        </button>
      </Heading>
      <Panel
        title="Accounts"
        tools={
          <input
            aria-label="Search users"
            placeholder="Search users"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              set(1);
            }}
          />
        }
      >
        <Result query={rows}>
          {(r) => (
            <>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Name",
                        "Username",
                        "Email",
                        "Department",
                        "Status",
                        "Last login",
                        "",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.results.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <span className="row">
                            <Avatar name={a.full_name} />
                            {a.full_name}
                          </span>
                        </td>
                        <td>{a.username}</td>
                        <td>{a.email}</td>
                        <td>{a.department || "—"}</td>
                        <td>
                          <Badge value={a.is_active ? "Active" : "Inactive"} />
                        </td>
                        <td>{date(a.last_login)}</td>
                        <td>
                          {!a.is_superuser && a.id !== user.id && (
                            <button
                              aria-label={"Edit " + a.username}
                              className="icon"
                              onClick={() => {
                                edit(a);
                                open("user");
                              }}
                            >
                              <Pencil />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!r.count && <Empty>No matching users</Empty>}
              <Pager page={page} count={r.count} set={set} />
            </>
          )}
        </Result>
      </Panel>
      <Panel title="Teams">
        <div className="row px-5 pb-5">
          <Result query={teams}>
            {(r) =>
              r.length
                ? r.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        pick(t);
                        open("team");
                      }}
                    >
                      {t.name}
                      <Pencil />
                    </button>
                  ))
                : "No teams yet"
            }
          </Result>
        </div>
      </Panel>
      <Panel title="Groups">
        <div className="row px-5 pb-5">
          <Result query={groups}>
            {(r) =>
              r.length
                ? r.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        pick({ id: String(t.id), name: t.name });
                        open("group");
                      }}
                    >
                      {t.name}
                      <Pencil />
                    </button>
                  ))
                : "No groups yet"
            }
          </Result>
        </div>
      </Panel>
      {dialog === "group" && (
        <Modal title={team ? "Edit group" : "New group"} close={close}>
          <Form
            cancel={close}
            submit={(d) =>
              api(
                team ? "groups/" + team.id + "/" : "groups/",
                team ? "PATCH" : "POST",
                Object.fromEntries(d),
              )
            }
          >
            <Field title="Group name">
              <input name="name" required defaultValue={team?.name} />
            </Field>
          </Form>
        </Modal>
      )}
      {dialog === "user" && <UserForm item={item} close={close} />}
      {dialog === "team" && (
        <Modal title={team ? "Edit team" : "New team"} close={close}>
          <Form
            cancel={close}
            submit={(d) =>
              api(
                team ? "teams/" + team.id + "/" : "teams/",
                team ? "PATCH" : "POST",
                Object.fromEntries(d),
              )
            }
          >
            <Field title="Team name">
              <input name="name" required defaultValue={team?.name} />
            </Field>
          </Form>
        </Modal>
      )}
    </>
  );
}
export function Roles() {
  const roles = useAll<Role>("roles/"),
    catalog = useData<string[]>("roles/catalog/");
  const [item, show] = useState<Partial<Role> | null>(null);
  const close = () => show(null);
  return (
    <>
      <Heading
        title="Roles & permissions"
        sub="Define reusable global and project roles."
      >
        <button className="primary" onClick={() => show({})}>
          <Plus />
          New role
        </button>
      </Heading>
      <Result query={roles}>
        {(rows) => (
          <div className="project-grid">
            {rows.map((r) => (
              <Panel
                key={r.id}
                title={r.name}
                tools={
                  r.name !== "Super Admin" && (
                    <button
                      aria-label={"Edit " + r.name}
                      className="icon"
                      onClick={() => show(r)}
                    >
                      <Pencil />
                    </button>
                  )
                }
              >
                <p className="px-5 pb-5">
                  {r.system ? "Default" : "Custom"} · {r.permissions.length}{" "}
                  permissions
                </p>
              </Panel>
            ))}
          </div>
        )}
      </Result>
      {item && (
        <Modal title={item.id ? "Edit role" : "New role"} close={close} large>
          <Result query={catalog}>
            {(permissions) => (
              <Form
                cancel={close}
                submit={(d) =>
                  api(
                    item.id ? "roles/" + item.id + "/" : "roles/",
                    item.id ? "PATCH" : "POST",
                    {
                      name: d.get("name"),
                      permissions: d.getAll("permissions"),
                    },
                  )
                }
              >
                <Field title="Role name">
                  <input
                    name="name"
                    required
                    readOnly={item.system}
                    defaultValue={item.name}
                  />
                </Field>
                <Checks
                  name="permissions"
                  options={permissions.map((id) => ({
                    id,
                    name: id.replace(".", " · "),
                  }))}
                  selected={item.permissions}
                />
              </Form>
            )}
          </Result>
        </Modal>
      )}
    </>
  );
}
type Log = {
  id: string;
  action: string;
  actor: string;
  target: string;
  created_at: string;
  before: object;
  after: object;
};
export function Logs() {
  const [page, set] = useState(1),
    [search, find] = useState("");
  const rows = useData<Page<Log>>(
    "activity/?" + qs({ search, page, limit: 15 }),
  );
  return (
    <>
      <Heading
        title="Activity logs"
        sub="Review changes in your authorized workspace."
      >
        <input
          aria-label="Search activity"
          placeholder="Search activity…"
          value={search}
          onChange={(e) => {
            find(e.target.value);
            set(1);
          }}
        />
      </Heading>
      <Panel className="p-5">
        <Result query={rows}>
          {(r) => (
            <>
              {r.results.map((x) => (
                <details key={x.id} className="note">
                  <summary>
                    <b>{x.action}</b> · {x.target} · {x.actor} ·{" "}
                    {new Date(x.created_at).toLocaleString()}
                  </summary>
                  <pre>
                    {JSON.stringify(
                      { before: x.before, after: x.after },
                      null,
                      2,
                    )}
                  </pre>
                </details>
              ))}
              {!r.count && <Empty>No activity found</Empty>}
              <Pager page={page} count={r.count} set={set} />
            </>
          )}
        </Result>
      </Panel>
    </>
  );
}
export function SettingsPage() {
  const { user } = useSession();
  const [image, set] = useState("");
  useEffect(() => {
    if (!user.image) return;
    let url = "",
      mounted = true;
    api<Blob>("auth/avatar/", "GET", undefined, true, true)
      .then((file) => {
        if (mounted) {
          url = URL.createObjectURL(file);
          set(url);
        }
      })
      .catch(() => set(""));
    return () => {
      mounted = false;
      URL.revokeObjectURL(url);
    };
  }, [user.image]);
  return (
    <>
      <Heading title="Settings" sub="Your profile and account information." />
      <Panel title="Profile" className="max-w-3xl">
        <div className="px-6 pb-6">
          <Form
            submit={(d) => {
              if (!(d.get("image") as File).size) d.delete("image");
              return api("auth/me/", "PATCH", d);
            }}
          >
            <div className="row">
              {image ? (
                <img
                  className="size-16 rounded-full object-cover"
                  alt="Profile"
                  src={image}
                />
              ) : (
                <Avatar name={user.full_name} />
              )}
              <b>@{user.username}</b>
            </div>
            <Field title="Profile photo · PNG, JPEG or WebP under 2 MB">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                name="image"
              />
            </Field>
            <div className="fields">
              <ProfileFields item={user} />
            </div>
            <p>
              Joined {date(user.date_joined)} · Last login{" "}
              {date(user.last_login)}
            </p>
          </Form>
        </div>
      </Panel>
    </>
  );
}
type Notice = { id: string; key: string; message: string; read: boolean };
export function Inbox() {
  const q = useData<Page<Notice>>("notifications/?read=false");
  const [open, show] = useState(false);
  const { save, feedback } = useSave();
  return (
    <>
      <button
        className="icon relative"
        aria-label="Notifications"
        onClick={() => {
          show(true);
          void q.refetch();
        }}
      >
        <Bell />
        {!!q.data?.count && <i className="dot" />}
      </button>
      {open && (
        <Modal title="Notifications" close={() => show(false)}>
          <div className="stack">
            {feedback}
            <Result query={q}>
              {(r) =>
                r.count ? (
                  r.results.map((n) => (
                    <div className="stack" key={n.id}>
                      <Link to={"/issues/" + n.key} onClick={() => show(false)}>
                        {n.message}
                      </Link>
                      <button
                        onClick={() =>
                          save(async () => {
                            await api("notifications/" + n.id + "/", "PATCH", {
                              read: true,
                            });
                            await cache.invalidateQueries({
                              queryKey: ["notifications/?read=false"],
                            });
                          }, "Marked as read")
                        }
                      >
                        Mark read
                      </button>
                    </div>
                  ))
                ) : (
                  <Empty>You're all caught up</Empty>
                )
              }
            </Result>
          </div>
        </Modal>
      )}
    </>
  );
}
