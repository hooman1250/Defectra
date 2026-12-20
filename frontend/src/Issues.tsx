import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Download, Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { api, download, qs, useAll, useData, type Page } from "./api";
import {
  choices,
  type Project,
  type Person,
  type Issue,
  type Detail,
} from "./domain";
import {
  Avatar,
  Badge,
  Confirm,
  Empty,
  Field,
  Form,
  Heading,
  label,
  Pager,
  Panel,
  Result,
  Select,
  date,
  useSave,
  useSession,
} from "./ui";
import { IssueTable } from "./Overview";

export function Issues() {
  const [params, set] = useSearchParams(),
    page = Number(params.get("page") || 1);
  const projects = useAll<Project>("projects/");
  const q = useData<Page<Issue>>(
    "issues/?" + qs({ ...Object.fromEntries(params), limit: 15, page }),
  );
  const change = (k: string, v: string) => {
    v ? params.set(k, v) : params.delete(k);
    if (k !== "page") params.delete("page");
    set(params, { replace: true });
  };
  const filter = (name: string) => ({
    value: params.get(name) ?? "",
    onChange: (e: { target: { value: string } }) =>
      change(name, e.target.value),
    "aria-label": label(name),
  });
  const { user } = useSession();
  return (
    <>
      <Heading
        title="Issues"
        sub={
          q.data
            ? q.data.count + " matching issues"
            : "Search and filter your backlog."
        }
      >
        <button onClick={() => change("assignee", String(user.id))}>
          Assigned to me
        </button>
        {projects.data?.some((p) => p.rights.includes("issues.create")) && (
          <Link
            className="btn primary"
            to={"/issues/new?" + qs({ project: params.get("project") })}
          >
            <Plus />
            Create issue
          </Link>
        )}
      </Heading>
      <Panel>
        <div className="row p-4">
          <input
            placeholder="Search issues…"
            type="search"
            {...filter("search")}
          />
          <Select
            options={projects.data ?? []}
            empty="All projects"
            {...filter("project")}
          />
          {Object.entries(choices).map(([k, opts]) => (
            <Select key={k} options={opts} empty={label(k)} {...filter(k)} />
          ))}
          <Select
            {...filter("ordering")}
            empty="Newest first"
            options={[
              "created_at",
              "-updated_at",
              "title",
              "priority",
              "severity",
              "status",
              "due_date",
            ].map((id, i) => ({
              id,
              name: [
                "Oldest first",
                "Last updated",
                "Title",
                "Priority",
                "Severity",
                "Status",
                "Due date",
              ][i],
            }))}
          />
          <button className="link" onClick={() => set({})}>
            Reset
          </button>
        </div>
        <Result query={q}>
          {(d) => (
            <>
              <IssueTable items={d.results} />
              <Pager
                page={page}
                count={d.count}
                set={(n) => change("page", String(n))}
              />
            </>
          )}
        </Result>
      </Panel>
    </>
  );
}
const details = [
  "description",
  "steps",
  "expected_result",
  "actual_result",
] as const;
const meta = ["environment", "affected_version", "fixed_version"] as const;
function Editor({ projects, item }: { projects: Project[]; item?: Detail }) {
  const [params] = useSearchParams(),
    navigate = useNavigate();
  const available = projects.filter(
    (p) =>
      p.status !== "Archived" &&
      (item ? p.id === item.project : p.rights.includes("issues.create")),
  );
  const [project, set] = useState(
    item?.project ??
      available.find((p) => p.id === params.get("project"))?.id ??
      available[0]?.id,
  );
  const people = useData<Person[]>(
    "projects/" + project + "/people/",
    !!project,
  );
  const assign = available
    .find((p) => p.id === project)
    ?.rights.includes("issues.assign");
  const close = () => navigate(item ? "/issues/" + item.key : "/issues");
  async function save(d: FormData) {
    const body = {
      ...Object.fromEntries(d),
      due_date: d.get("due_date") || null,
      labels: String(d.get("labels"))
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      ...(d.has("assignee") ? { assignee: d.get("assignee") || null } : {}),
    };
    const res = await api<Issue>(
      item ? "issues/" + item.key + "/" : "issues/",
      item ? "PATCH" : "POST",
      body,
    );
    navigate("/issues/" + res.key, { replace: true });
  }
  if (!available.length)
    return (
      <Empty>
        No writable projects available.
        <Link className="link" to="/projects">
          Go to projects
        </Link>
      </Empty>
    );
  return (
    <>
      <Heading title={item ? "Edit " + item.key : "Create issue"} />
      <Panel className="p-6">
        <Form
          submit={save}
          after={() => {}}
          cancel={close}
          button={item ? "Save changes" : "Create issue"}
        >
          <div className="fields">
            <Field title="Project">
              <Select
                required
                disabled={!!item}
                name="project"
                options={available}
                value={project}
                onChange={(e) => set(e.target.value)}
              />
            </Field>
            <Field title="Title">
              <input
                autoFocus
                required
                maxLength={240}
                name="title"
                defaultValue={item?.title}
                placeholder="Summarize the issue"
              />
            </Field>
            {(Object.keys(choices) as (keyof typeof choices)[]).map((k) => (
              <Field title={label(k)} key={k}>
                <Select
                  name={k}
                  options={choices[k]}
                  defaultValue={
                    item?.[k] ??
                    {
                      type: "Bug",
                      priority: "Medium",
                      severity: "Moderate",
                      status: "Open",
                    }[k]
                  }
                />
              </Field>
            ))}
            {assign && (
              <Field title="Assignee">
                <Select
                  key={project + String(!!people.data)}
                  disabled={!people.data}
                  options={people.data ?? []}
                  name="assignee"
                  empty="Unassigned"
                  defaultValue={item?.assignee ?? ""}
                />
              </Field>
            )}
            <Field title="Due date">
              <input
                name="due_date"
                type="date"
                defaultValue={item?.due_date ?? ""}
              />
            </Field>
            {details.map((k) => (
              <Field
                wide={k === "description"}
                key={k}
                title={k === "steps" ? "Steps to reproduce" : label(k)}
              >
                <textarea name={k} defaultValue={item?.[k]} />
              </Field>
            ))}
            {meta.map((k) => (
              <Field key={k} title={label(k)}>
                <input name={k} defaultValue={item?.[k]} />
              </Field>
            ))}
            <Field title="Labels">
              <input
                name="labels"
                placeholder="Separate with commas"
                defaultValue={item?.labels.join(", ")}
              />
            </Field>
          </div>
        </Form>
      </Panel>
    </>
  );
}
export function IssueEditor() {
  const { key } = useParams();
  const item = useData<Detail>("issues/" + key + "/", !!key);
  const projects = useAll<Project>("projects/");
  return (
    <Result query={projects}>
      {(p) =>
        key ? (
          <Result query={item}>
            {(d) => <Editor projects={p} item={d} />}
          </Result>
        ) : (
          <Editor projects={p} />
        )
      }
    </Result>
  );
}
export function IssueView() {
  const { key } = useParams(),
    path = "issues/" + key + "/";
  const issue = useData<Detail>(path);
  const navigate = useNavigate();
  const [remove, set] = useState(false);
  const { save, pending, feedback } = useSave();
  const [comment, write] = useState("");
  const people = useData<Person[]>(
    "projects/" + issue.data?.project + "/people/",
    !!issue.data?.rights.includes("issues.assign"),
  );
  return (
    <Result query={issue}>
      {(i) => {
        const can = (p: string) => i.rights.includes("issues." + p);
        return (
          <>
            <div className="row">
              <Link className="link" to={"/projects/" + i.project}>
                {i.project_name}
              </Link>{" "}
              / {i.key}
            </div>
            <Heading title={i.title}>
              {can("edit") && (
                <Link className="btn" to="edit">
                  <Pencil />
                  Edit
                </Link>
              )}
              {can("delete") && (
                <button onClick={() => set(true)}>
                  <Trash2 />
                  Delete
                </button>
              )}
            </Heading>
            {feedback}
            <div className="issue-grid">
              <div className="stack min-w-0">
                <Panel className="p-6 stack">
                  {details.map(
                    (k) =>
                      (i[k] || k === "description") && (
                        <div key={k}>
                          <h3>
                            {k === "steps" ? "Steps to reproduce" : label(k)}
                          </h3>
                          <p className="whitespace-pre-wrap mt-2">
                            {i[k] || "No description provided."}
                          </p>
                        </div>
                      ),
                  )}
                  <div className="row">
                    {i.labels.map((l) => (
                      <span className="badge" key={l}>
                        {l}
                      </span>
                    ))}
                  </div>
                </Panel>
                <Panel title="Comments">
                  <div className="stack px-5 pb-5">
                    {can("comment") && (
                      <Form
                        button="Add comment"
                        submit={() =>
                          api(path + "comments/", "POST", { body: comment })
                        }
                        after={() => write("")}
                      >
                        <textarea
                          required
                          aria-label="Comment"
                          value={comment}
                          onChange={(e) => write(e.target.value)}
                          placeholder="Write a comment…"
                        />
                      </Form>
                    )}
                    {i.comments.map((c) => (
                      <div className="note" key={c.id}>
                        <span className="row">
                          <Avatar name={c.author} />
                          <b>{c.author}</b>
                          {date(c.created_at)}
                        </span>
                        <p className="whitespace-pre-wrap mt-2">{c.body}</p>
                      </div>
                    ))}
                    {!i.comments.length && <p>No comments yet.</p>}
                  </div>
                </Panel>
                <Panel title="Activity timeline">
                  <div className="px-5 pb-4">
                    {i.history.map((h) => (
                      <div className="note" key={h.id}>
                        <b>{h.author}</b> · {h.action}
                        <p>{new Date(h.created_at).toLocaleString()}</p>
                        {Object.entries(h.after)
                          .filter(
                            ([k]) =>
                              !k.endsWith("_id") &&
                              k !== "comment" &&
                              k !== "resolved_at" &&
                              h.action !== "Issue created",
                          )
                          .map(([k, v]) => (
                            <div key={k}>
                              {label(k)} ·{" "}
                              {k in h.before && (
                                <>{String(h.before[k] ?? "—")} → </>
                              )}
                              {String(v ?? "—")}
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
              <div className="stack min-w-0">
                <Panel className="stack p-5">
                  <h2>Details</h2>
                  {can("edit") ? (
                    <Field title="Status">
                      <Select
                        value={i.status}
                        disabled={pending}
                        options={choices.status}
                        onChange={(e) =>
                          save(
                            () =>
                              api(path, "PATCH", { status: e.target.value }),
                            "Status updated",
                          )
                        }
                      />
                    </Field>
                  ) : (
                    <Badge value={i.status} />
                  )}
                  {can("assign") && people.data ? (
                    <Field title="Assignee">
                      <Select
                        empty="Unassigned"
                        disabled={pending}
                        options={people.data}
                        value={i.assignee ?? ""}
                        onChange={(e) =>
                          save(() =>
                            api(path, "PATCH", {
                              assignee: e.target.value || null,
                            }),
                          )
                        }
                      />
                    </Field>
                  ) : (
                    <span>Assignee · {i.assignee_name ?? "Unassigned"}</span>
                  )}
                  <dl>
                    {Object.entries({
                      type: i.type,
                      priority: i.priority,
                      severity: i.severity,
                      reporter: i.reporter_name,
                      ...Object.fromEntries(meta.map((k) => [k, i[k]])),
                      due: date(i.due_date),
                      created: date(i.created_at),
                      updated: date(i.updated_at),
                      resolved: date(i.resolved_at),
                    }).map(([k, v]) => (
                      <div key={k}>
                        <dt>{label(k)}</dt>
                        <dd>{v || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </Panel>
                <Panel className="stack p-5">
                  <h2>Attachments</h2>
                  {i.attachments.map((f) => (
                    <button
                      className="link"
                      key={f.id}
                      onClick={() =>
                        save(
                          () => download(path + "files/" + f.id + "/", f.name),
                          "Download started",
                        )
                      }
                    >
                      <Download />
                      {f.name}
                    </button>
                  ))}
                  {can("attach") && (
                    <Field title="Upload file (up to 10 MB)">
                      <span className="row">
                        <Paperclip size={16} />
                        <input
                          type="file"
                          disabled={pending}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const d = new FormData();
                            d.set("file", f);
                            void save(
                              () => api(path + "attachments/", "POST", d),
                              "File uploaded",
                            );
                            e.target.value = "";
                          }}
                        />
                      </span>
                    </Field>
                  )}
                </Panel>
                <Panel className="stack p-5">
                  <h2>Linked issues</h2>
                  {i.links.map((l) => (
                    <div key={l.id}>
                      {l.kind}{" "}
                      <Link className="link" to={"/issues/" + l.key}>
                        {l.key}
                      </Link>
                    </div>
                  ))}
                  {can("link") && (
                    <Form
                      button="Link issue"
                      submit={(f) =>
                        api(path + "links/", "POST", Object.fromEntries(f))
                      }
                    >
                      <Select
                        aria-label="Relationship"
                        name="kind"
                        options={[
                          "Relates to",
                          "Blocks",
                          "Is blocked by",
                          "Duplicates",
                          "Is duplicated by",
                        ]}
                      />
                      <input
                        name="key"
                        aria-label="Issue key"
                        placeholder="Issue key"
                        required
                      />
                    </Form>
                  )}
                </Panel>
              </div>
            </div>
            {remove && (
              <Confirm
                title="Delete issue"
                action={async () => {
                  await api(path, "DELETE");
                  navigate("/issues");
                }}
                close={() => set(false)}
              >
                Remove {i.key} from the project and reports?
              </Confirm>
            )}
          </>
        );
      }}
    </Result>
  );
}
