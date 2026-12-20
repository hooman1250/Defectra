import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Archive,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react";
import { api, useData, type Page, qs } from "./api";
import {
  choices,
  projectStatuses,
  type Project,
  type Person,
  type Named,
  type Stats,
  type Issue,
} from "./domain";
import {
  Badge,
  Confirm,
  Empty,
  Field,
  Form,
  Heading,
  Modal,
  Pager,
  Panel,
  Result,
  Select,
  date,
  useSession,
} from "./ui";
import { IssueTable, Metrics } from "./Overview";

function ProjectForm({ item, close }: { item?: Project; close: () => void }) {
  const navigate = useNavigate();
  const { user } = useSession();
  const directory = useData<{ people: Person[] }>(
    "projects/directory/",
    user.rights.includes("projects.edit") || item?.owner === user.id,
  );
  async function save(d: FormData) {
    const body = {
      ...Object.fromEntries(d),
      start_date: d.get("start_date") || null,
      end_date: d.get("end_date") || null,
    };
    const res = await api<Project>(
      item ? "projects/" + item.id + "/" : "projects/",
      item ? "PATCH" : "POST",
      body,
    );
    if (!item) navigate("/projects/" + res.id, { replace: true });
  }
  return (
    <Modal title={item ? "Edit project" : "New project"} close={close}>
      <Form
        cancel={close}
        submit={save}
        after={item ? close : () => {}}
        button={item ? "Save changes" : "Create project"}
      >
        <Field title="Project name">
          <input
            required
            name="name"
            maxLength={140}
            defaultValue={item?.name}
          />
        </Field>
        <div className="fields">
          <Field title="Project key">
            <input
              required
              disabled={!!item}
              name="key"
              className="uppercase"
              pattern="[a-zA-Z][a-zA-Z0-9]{1,11}"
              placeholder="DEF"
              defaultValue={item?.key}
            />
          </Field>
          <Field title="Priority">
            <Select
              options={choices.priority}
              name="priority"
              defaultValue={item?.priority ?? "Medium"}
            />
          </Field>
          <Field title="Status">
            <Select
              options={projectStatuses}
              name="status"
              defaultValue={item?.status ?? "Active"}
            />
          </Field>
          {directory.data && (
            <Field title="Owner">
              <Select
                name="owner"
                defaultValue={item?.owner ?? user.id}
                options={directory.data.people}
              />
            </Field>
          )}
          <Field title="Start date">
            <input
              type="date"
              name="start_date"
              defaultValue={item?.start_date ?? ""}
            />
          </Field>
          <Field title="End date">
            <input
              type="date"
              name="end_date"
              defaultValue={item?.end_date ?? ""}
            />
          </Field>
        </div>
        <Field title="Description">
          <textarea name="description" defaultValue={item?.description} />
        </Field>
      </Form>
    </Modal>
  );
}
export function Projects() {
  const [params, changeParams] = useSearchParams();
  const [page, set] = useState(1),
    [search, find] = useState(""),
    [create, show] = useState(params.get("new") === "1");
  const projects = useData<Page<Project>>(
    "projects/?" + qs({ search, page, limit: 15 }),
  );
  const { user } = useSession();
  return (
    <>
      <Heading
        title="Projects"
        sub="Organize issues, ownership, and team access."
      >
        {user.rights.includes("projects.create") && (
          <button className="primary" onClick={() => show(true)}>
            <Plus />
            New project
          </button>
        )}
      </Heading>
      <input
        className="self-start"
        type="search"
        aria-label="Find projects"
        placeholder="Find projects…"
        value={search}
        onChange={(e) => {
          find(e.target.value);
          set(1);
        }}
      />
      <Result query={projects}>
        {(d) =>
          d.count ? (
            <>
              <div className="project-grid">
                {d.results.map((p) => (
                  <Link
                    className="panel project"
                    key={p.id}
                    to={"/projects/" + p.id}
                  >
                    <div className="flex items-center justify-between">
                      <span className="row key">
                        <FolderKanban />
                        {p.key}
                      </span>
                      <Badge value={p.status} />
                    </div>
                    <h2>{p.name}</h2>
                    <p className="line-clamp-2">
                      {p.description || "No description"}
                    </p>
                    <small>Owner · {p.owner_name}</small>
                  </Link>
                ))}
              </div>
              <Pager count={d.count} page={page} set={set} />
            </>
          ) : (
            <Empty>No projects found</Empty>
          )
        }
      </Result>
      {create && (
        <ProjectForm
          close={() => {
            show(false);
            if (params.has("new")) changeParams({}, { replace: true });
          }}
        />
      )}
    </>
  );
}
type Member = {
  id: string;
  user: number;
  name: string;
  role_name: string;
  role: string;
};
function Members({ project }: { project: Project }) {
  const path = "projects/" + project.id + "/members/";
  const members = useData<Member[]>(path);
  const directory = useData<{ people: Person[]; roles: Named[] }>(
    "projects/directory/",
  );
  const [edit, show] = useState<Partial<Member> | null>(null),
    [remove, drop] = useState<Member>();
  return (
    <Panel
      title="Team members"
      tools={
        <button onClick={() => show({})}>
          <UserPlus />
          Add member
        </button>
      }
    >
      <Result query={members}>
        {(rows) => (
          <div className="scroll">
            <table>
              <tbody>
                <tr>
                  <td>{project.owner_name}</td>
                  <td>Owner</td>
                  <td />
                </tr>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td>{m.role_name}</td>
                    <td>
                      <button
                        className="icon"
                        aria-label="Change role"
                        onClick={() => show(m)}
                      >
                        <Pencil />
                      </button>
                      <button
                        className="icon"
                        aria-label="Remove member"
                        onClick={() => drop(m)}
                      >
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Result>
      {edit && (
        <Modal title="Project membership" close={() => show(null)}>
          <Result query={directory}>
            {(d) => (
              <Form
                submit={(f) => api(path, "POST", Object.fromEntries(f))}
                cancel={() => show(null)}
              >
                <Field title="User">
                  <Select
                    required
                    name="user"
                    options={d.people.filter((p) => p.id !== project.owner)}
                    defaultValue={edit.user}
                    empty="Choose a member"
                  />
                </Field>
                <Field title="Project role">
                  <Select
                    name="role"
                    required
                    defaultValue={edit.role}
                    options={d.roles}
                    empty="Choose a role"
                  />
                </Field>
              </Form>
            )}
          </Result>
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Remove member"
          close={() => drop(undefined)}
          action={() => api(path + remove.id + "/", "DELETE")}
        >
          Remove {remove.name} from this project?
        </Confirm>
      )}
    </Panel>
  );
}
export function ProjectView() {
  const { id } = useParams(),
    navigate = useNavigate();
  const path = "projects/" + id + "/",
    project = useData<Project>(path);
  const can = (k: string) => project.data?.rights.includes(k) ?? false;
  const stats = useData<Stats>(
    path + "statistics/",
    can("analytics.view") && can("issues.view"),
  );
  const issues = useData<Page<Issue>>(
    "issues/?project=" + id + "&limit=8",
    can("issues.view"),
  );
  const [dialog, set] = useState("");
  const close = () => set("");
  return (
    <Result query={project}>
      {(p) => (
        <>
          <Heading title={p.name} sub={p.key + " · Owned by " + p.owner_name}>
            {can("projects.edit") && (
              <button onClick={() => set("edit")}>
                <Pencil />
                Edit
              </button>
            )}
            {p.status !== "Archived" && can("projects.edit") && (
              <button onClick={() => set("archive")}>
                <Archive />
                Archive
              </button>
            )}
            {p.status === "Archived" && can("projects.delete") && (
              <button onClick={() => set("delete")}>
                <Trash2 />
                Delete
              </button>
            )}
            {p.status !== "Archived" && can("issues.create") && (
              <Link className="btn primary" to={"/issues/new?project=" + id}>
                <Plus />
                Create issue
              </Link>
            )}
          </Heading>
          <Panel className="p-5">
            <div className="row">
              <Badge value={p.status} />
              <Badge value={p.priority} />
              {(p.start_date || p.end_date) && (
                <span>
                  {date(p.start_date)} – {date(p.end_date)}
                </span>
              )}
            </div>
            {p.description && (
              <p className="mt-3 whitespace-pre-wrap">{p.description}</p>
            )}
          </Panel>
          {can("analytics.view") && can("issues.view") && (
            <Result query={stats}>
              {(s) => (
                <Metrics
                  stats={s}
                  keys={[
                    "total",
                    "open",
                    "in_progress",
                    "resolved",
                    "closed",
                    "critical",
                    "high_priority",
                    "overdue",
                    "resolution_rate",
                  ]}
                />
              )}
            </Result>
          )}
          {can("issues.view") && (
            <Panel
              title="Issues"
              tools={
                <Link className="link" to={"/issues?project=" + id}>
                  View all issues
                </Link>
              }
            >
              <Result query={issues}>
                {(d) => <IssueTable items={d.results} />}
              </Result>
            </Panel>
          )}
          {can("members.manage") && <Members project={p} />}
          {dialog === "edit" && <ProjectForm item={p} close={close} />}
          {dialog === "archive" && (
            <Confirm
              title="Archive project"
              close={close}
              action={() => api(path, "PATCH", { status: "Archived" })}
            >
              Issues will become read-only until this project is restored.
            </Confirm>
          )}
          {dialog === "delete" && (
            <Modal title="Delete project" close={close}>
              <Form
                danger
                button="Delete project"
                cancel={close}
                submit={(f) =>
                  api(
                    path +
                      "?confirm=" +
                      encodeURIComponent(String(f.get("key"))),
                    "DELETE",
                  )
                }
                after={() => navigate("/projects")}
              >
                <Field
                  title={
                    "Type " +
                    p.key +
                    " to confirm removal of this project and all its issues."
                  }
                >
                  <input required name="key" pattern={p.key} />
                </Field>
              </Form>
            </Modal>
          )}
        </>
      )}
    </Result>
  );
}
