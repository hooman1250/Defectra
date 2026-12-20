import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  GripVertical,
  LayoutDashboard,
  Pencil,
  Plus,
  Trash2,
  Copy,
  Settings2,
} from "lucide-react";
import Grid, { type Layout } from "react-grid-layout/legacy";
import { useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { api, useAll, useData, type Params } from "./api";
import type { Person } from "./domain";
import {
  Badge,
  Confirm,
  Empty,
  Field,
  Form,
  Heading,
  Modal,
  Panel,
  Result,
  Select,
  useSave,
  useSession,
} from "./ui";
import { Filters, Visual, WidgetForm, type Widget } from "./Widgets";

type Grant = { user: number; edit: boolean };
type Board = {
  id: string;
  owner: number;
  owner_name: string;
  name: string;
  description: string;
  visibility: string;
  version: number;
  can_edit: boolean;
  can_manage: boolean;
  can_delete: boolean;
  published: boolean;
  widgets: Widget[];
  grants?: Grant[];
};
function BoardForm({ item, close }: { item?: Board; close: () => void }) {
  const navigate = useNavigate();
  const [grants, set] = useState<Grant[]>(item?.grants ?? []);
  const path = "dashboards/" + item?.id + "/";
  const people = useData<Person[]>(path + "people/", !!item);
  const [visibility, change] = useState(item?.visibility ?? "Private");
  async function submit(d: FormData) {
    const saved = await api<Board>(
      item ? path : "dashboards/",
      item ? "PATCH" : "POST",
      {
        ...Object.fromEntries(d),
        visibility,
        version: item?.version,
        grants: visibility === "Private" ? [] : grants,
      },
    );
    if (!item) navigate("/dashboards/" + saved.id);
  }
  return (
    <Modal title={item ? "Dashboard settings" : "New dashboard"} close={close}>
      <Form
        submit={submit}
        cancel={close}
        button={item ? "Save changes" : "Create dashboard"}
      >
        <Field title="Name">
          <input
            required
            name="name"
            defaultValue={item?.name}
            maxLength={140}
          />
        </Field>
        <Field title="Description">
          <textarea name="description" defaultValue={item?.description} />
        </Field>
        {item && (
          <>
            <Field title="Visibility">
              <Select
                value={visibility}
                onChange={(e) => change(e.target.value)}
                options={["Private", "Shared", "Workspace"]}
              />
            </Field>
            <p>
              {visibility === "Private"
                ? "Only you and global administrators. Saving removes named grants."
                : visibility === "Shared"
                  ? "Publish for named viewers. Editors can also access drafts."
                  : "Publishing makes this visible to the entire workspace."}
            </p>
            {visibility !== "Private" && (
              <Result query={people}>
                {(rows) => (
                  <div className="stack">
                    {rows
                      .filter((p) => p.id !== item.owner)
                      .map((p) => (
                        <Field key={p.id} title={p.name}>
                          <Select
                            options={["Viewer", "Editor"]}
                            empty={
                              visibility === "Workspace"
                                ? "Workspace default"
                                : "No access"
                            }
                            value={
                              grants.some((g) => g.user === p.id)
                                ? grants.find((g) => g.user === p.id)?.edit
                                  ? "Editor"
                                  : "Viewer"
                                : ""
                            }
                            onChange={(e) =>
                              set([
                                ...grants.filter((g) => g.user !== p.id),
                                ...(e.target.value
                                  ? [
                                      {
                                        user: p.id,
                                        edit: e.target.value === "Editor",
                                      },
                                    ]
                                  : []),
                              ])
                            }
                          />
                        </Field>
                      ))}
                  </div>
                )}
              </Result>
            )}
          </>
        )}
      </Form>
    </Modal>
  );
}
export function Dashboards() {
  const boards = useAll<Board>("dashboards/");
  const { user } = useSession();
  const [create, show] = useState(false);
  return (
    <>
      <Heading
        title="Dashboards"
        sub="Build and share reports from live issue data."
      >
        {user.rights.includes("dashboards.create") && (
          <button className="primary" onClick={() => show(true)}>
            <Plus />
            New dashboard
          </button>
        )}
      </Heading>
      <Result query={boards}>
        {(items) =>
          items.length ? (
            <div className="project-grid">
              {items.map((d) => (
                <Link
                  className="panel project"
                  key={d.id}
                  to={"/dashboards/" + d.id}
                >
                  <div className="flex items-center justify-between">
                    <LayoutDashboard />
                    <Badge value={d.published ? "Published" : "Draft"} />
                  </div>
                  <h2>{d.name}</h2>
                  <p>{d.description}</p>
                  <small>
                    {d.owner_name} · {d.visibility} · {d.widgets.length} widgets
                  </small>
                </Link>
              ))}
            </div>
          ) : (
            <Empty>No dashboards available</Empty>
          )
        }
      </Result>
      {create && <BoardForm close={() => show(false)} />}
    </>
  );
}
export function Dashboard() {
  const { id } = useParams();
  const board = useData<Board>("dashboards/" + id + "/");
  return (
    <Result query={board}>{(d) => <Builder key={d.id} board={d} />}</Result>
  );
}
function Builder({ board: b }: { board: Board }) {
  const path = "dashboards/" + b.id + "/";
  const navigate = useNavigate(),
    { user } = useSession();
  const [scope, setScope] = useState<Params>({});
  const [dialog, open] = useState("");
  const [draft, setDraft] = useState<{ widgets: Widget[]; version: number }>();
  const widgets = draft?.widgets ?? b.widgets;
  const [item, select] = useState<Widget>();
  const { save, pending, feedback } = useSave();
  const { width, containerRef, mounted } = useContainerWidth();
  const narrow = width < 650;
  const close = () => open("");
  const change = (ws: Widget[]) =>
    setDraft({ widgets: ws, version: draft?.version ?? b.version });
  function arrange(layout: Layout) {
    change(
      widgets.map((w) => {
        const cell = layout.find((l) => l.i === w.id);
        return cell ? { ...w, x: cell.x, y: cell.y, w: cell.w, h: cell.h } : w;
      }),
    );
  }
  function add(w: Widget) {
    if (item) {
      change(widgets.map((t) => (t.id === w.id ? w : t)));
      return;
    }
    // Try the space beside existing widgets before extending the grid.
    const rows = Array.from(
      new Set([0, ...widgets.map((t) => t.y + t.h)]),
    ).sort((a, b) => a - b);
    for (const y of rows) {
      for (let x = 0; x <= 12 - w.w; x++) {
        const occupied = widgets.some(
          (t) =>
            t.x < x + w.w && x < t.x + t.w && t.y < y + w.h && y < t.y + t.h,
        );
        if (!occupied) {
          change([...widgets, { ...w, x, y }]);
          return;
        }
      }
    }
  }
  const create = () => {
    select(undefined);
    open("widget");
  };
  return (
    <>
      <Heading
        title={b.name}
        sub={[
          b.owner_name,
          b.visibility,
          b.published ? "Published" : "Draft",
        ].join(" · ")}
      >
        {draft ? (
          <>
            <button disabled={pending} onClick={() => setDraft(undefined)}>
              Discard
            </button>
            <button onClick={create}>
              <Plus />
              Add widget
            </button>
            <button
              className="primary"
              disabled={pending}
              onClick={() =>
                save(
                  () => api(path, "PATCH", draft),
                  "Layout saved",
                  () => setDraft(undefined),
                )
              }
            >
              Save layout
            </button>
          </>
        ) : (
          <>
            {b.can_manage && (
              <>
                <button
                  aria-label="Dashboard settings"
                  onClick={() => open("settings")}
                >
                  <Settings2 />
                </button>
                <button
                  disabled={pending}
                  onClick={() =>
                    save(() =>
                      api(path, "PATCH", {
                        version: b.version,
                        published: !b.published,
                      }),
                    )
                  }
                >
                  {b.published ? "Unpublish" : "Publish"}
                </button>
              </>
            )}
            {user.rights.includes("dashboards.create") && (
              <button
                aria-label="Duplicate dashboard"
                onClick={() =>
                  save(async () => {
                    const copy = await api<Board>(path + "duplicate/", "POST");
                    navigate("/dashboards/" + copy.id);
                  }, "Dashboard duplicated")
                }
              >
                <Copy />
              </button>
            )}
            {b.can_delete && (
              <button
                aria-label="Delete dashboard"
                onClick={() => open("delete")}
              >
                <Trash2 />
              </button>
            )}
            {b.can_edit && (
              <button className="primary" onClick={() => change(widgets)}>
                <Pencil />
                Edit layout
              </button>
            )}
          </>
        )}
      </Heading>
      {b.description && <p>{b.description}</p>}
      {feedback}
      <Panel className="p-4">
        <Filters value={scope} change={setScope} />
      </Panel>
      <div ref={containerRef}>
        {!widgets.length ? (
          <Empty>
            {b.can_edit ? (
              <button onClick={create}>
                <Plus />
                Add widget
              </button>
            ) : (
              "This dashboard has no widgets"
            )}
          </Empty>
        ) : (
          mounted && (
            <Grid
              width={width}
              cols={narrow ? 1 : 12}
              rowHeight={48}
              margin={[15, 15]}
              containerPadding={[0, 0]}
              isResizable={!!draft && !narrow}
              isDraggable={!!draft && !narrow}
              draggableHandle=".grip"
              layout={widgets.map((w, i) => ({
                i: w.id,
                x: narrow ? 0 : w.x,
                y: narrow ? i * 6 : w.y,
                w: narrow ? 1 : w.w,
                h: narrow ? Math.max(4, w.h) : w.h,
                minW: narrow ? 1 : 2,
                minH: 2,
                maxH: 30,
              }))}
              onDragStop={arrange}
              onResizeStop={arrange}
            >
              {widgets.map((w) => (
                <div key={w.id} className="panel widget">
                  <header>
                    {draft && !narrow && (
                      <GripVertical className="grip" size={18} />
                    )}
                    <h3>{w.title}</h3>
                    {draft && (
                      <>
                        <button
                          className="icon"
                          aria-label="Edit widget"
                          onClick={() => {
                            select(w);
                            open("widget");
                          }}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="icon"
                          aria-label="Remove widget"
                          onClick={() =>
                            change(widgets.filter((t) => t.id !== w.id))
                          }
                        >
                          <Trash2 />
                        </button>
                      </>
                    )}
                  </header>
                  {w.kind !== "Markdown" && w.description && (
                    <p>{w.description}</p>
                  )}
                  <div className="visual">
                    <Visual widget={w} scope={scope} />
                  </div>
                </div>
              ))}
            </Grid>
          )
        )}
      </div>
      {dialog === "widget" && (
        <WidgetForm item={item} close={close} add={add} />
      )}
      {dialog === "settings" && <BoardForm item={b} close={close} />}
      {dialog === "delete" && (
        <Confirm
          title="Delete dashboard"
          close={close}
          action={async () => {
            await api(path, "DELETE");
            navigate("/dashboards");
          }}
        >
          Remove {b.name} and its widgets?
        </Confirm>
      )}
    </>
  );
}
