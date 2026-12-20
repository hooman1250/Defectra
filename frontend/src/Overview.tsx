import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bug,
  CalendarDays,
  ChartNoAxesCombined,
  CircleAlert,
  CircleCheck,
  FolderKanban,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { qs, useAll, useData, type Page, type Params } from "./api";
import {
  palette,
  statusColors,
  type Issue,
  type Point,
  type Project,
  type Report,
  type Stats,
} from "./domain";
import {
  Avatar,
  Badge,
  Empty,
  Heading,
  label,
  Panel,
  Result,
  Select,
  date,
  useSession,
} from "./ui";

export function IssueTable({ items }: { items: Issue[] }) {
  if (!items.length) return <Empty>No matching issues</Empty>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {["Key", "Issue", "Status", "Priority", "Assignee", "Updated"].map(
              (h) => (
                <th key={h}>{h}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>
                <Link to={"/issues/" + i.key} className="key">
                  <Bug size={15} />
                  {i.key}
                </Link>
              </td>
              <td>
                <Link className="title-link" to={"/issues/" + i.key}>
                  {i.title}
                </Link>
              </td>
              <td>
                <Badge value={i.status} />
              </td>
              <td>
                <Badge value={i.priority} />
              </td>
              <td>
                {i.assignee_name ? (
                  <span className="row">
                    <Avatar name={i.assignee_name} />
                    {i.assignee_name}
                  </span>
                ) : (
                  "Unassigned"
                )}
              </td>
              <td>{date(i.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Metrics({
  stats,
  keys,
  bugs = false,
}: {
  stats: Stats;
  keys: string[];
  bugs?: boolean;
}) {
  return (
    <div className={"metrics " + (keys.length === 9 ? "project-metrics" : "")}>
      {keys.map((k) => {
        const index =
          (
            {
              total: 0,
              critical: 2,
              overdue: 2,
              high_priority: 2,
              in_progress: 1,
              open: 1,
              closed: 3,
              resolved: 3,
              resolution_rate: 3,
            } as Record<string, number>
          )[k] ?? 4;
        const Icon = [
          Bug,
          Activity,
          CircleAlert,
          CircleCheck,
          ChartNoAxesCombined,
        ][index];
        const title =
          (
            {
              total: bugs ? "Total bugs" : "Total issues",
              open: "Open",
              critical: "Critical",
              response_time_hours: "Avg. first response",
              resolution_time_hours: "Avg. resolution",
            } as Record<string, string>
          )[k] ?? label(k);
        return (
          <div className="metric panel" key={k}>
            <div className="row">
              <span className={"metric-icon shade" + (index % 4)}>
                <Icon />
              </span>
              {title}
            </div>
            <strong>
              {stats[k] ?? "—"}
              {stats[k] != null &&
                (k === "resolution_rate"
                  ? "%"
                  : k.endsWith("hours")
                    ? " h"
                    : "")}
            </strong>
          </div>
        );
      })}
    </div>
  );
}
export const tooltip = {
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};
export function Distribution({ data }: { data: Point[] }) {
  const total = data.reduce((n, r) => n + r.value, 0);
  if (!total) return <Empty>No issues in this range</Empty>;
  return (
    <div className="distribution">
      <div className="donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              isAnimationActive={false}
              data={data}
              dataKey="value"
              innerRadius="76%"
              outerRadius="96%"
              paddingAngle={2}
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {data.map((d, i) => (
                <Cell
                  fill={statusColors[d.name] ?? palette[i % 7]}
                  key={d.name}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div>
          <strong>{total}</strong>Total
        </div>
      </div>
      <div className="legend">
        {data.map((p, i) => (
          <span key={p.name}>
            <i style={{ background: statusColors[p.name] ?? palette[i % 7] }} />
            {p.name}
            <b>{p.value}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
function Trend({ r }: { r: Report }) {
  const days = new Map<
    string,
    { date: string; Created: number; Resolved: number }
  >();
  for (const key of ["created_day", "resolved_day"] as const)
    for (const p of r[key]) {
      const row = days.get(p.name) ?? { date: p.name, Created: 0, Resolved: 0 };
      row[key === "created_day" ? "Created" : "Resolved"] = p.value;
      days.set(p.name, row);
    }
  if (!days.size) return <Empty>No activity in this range</Empty>;
  // Make missing UTC days explicit so the timeline uses evenly spaced intervals.
  const sorted = Array.from(days.keys()).sort();
  const first = Date.parse(sorted[0]);
  const last = Date.parse(sorted[sorted.length - 1]);
  const points = [];
  for (let ms = first; ms <= last; ms += 86400000) {
    const date = new Date(ms).toISOString().slice(0, 10);
    points.push(days.get(date) ?? { date, Created: 0, Resolved: 0 });
  }
  return (
    <div className="plot">
      <ResponsiveContainer>
        <AreaChart
          data={points}
          margin={{ top: 10, left: -20, right: 20, bottom: 0 }}
        >
          <defs>
            <linearGradient id="fillTrend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette[0]} stopOpacity={0.2} />
              <stop offset="100%" stopColor={palette[0]} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="4 4"
          />
          <XAxis
            tick={{ fill: "var(--muted)" }}
            dataKey="date"
            tickFormatter={(v) => date(v).split(",")[0]}
            axisLine={false}
            tickLine={false}
            minTickGap={27}
            dy={8}
          />
          <YAxis
            tick={{ fill: "var(--muted)" }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip contentStyle={tooltip} />
          {["Created", "Resolved"].map((k, i) => (
            <Area
              isAnimationActive={false}
              key={k}
              type="monotone"
              dataKey={k}
              stroke={palette[i]}
              fill={i ? "transparent" : "url(#fillTrend)"}
              strokeWidth={2.5}
              dot={days.size < 8}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Overview({ analytics = false }: { analytics?: boolean }) {
  const [project, set] = useState(""),
    [period, range] = useState("");
  const { user } = useSession();
  const projects = useAll<Project>("projects/");
  const params: Params = {
    project,
    type: analytics ? "Bug" : "",
    start: period
      ? new Date(Date.now() - (+period - 1) * 86400000)
          .toISOString()
          .slice(0, 10)
      : "",
  };
  const report = useData<Report>(
    "reports/?" + qs({ ...params, overview: analytics ? "" : "true" }),
  );
  const recent = useData<Page<Issue>>(
    "issues/?" + qs({ project, limit: 6, ordering: "-updated_at" }),
    !analytics,
  );
  return (
    <>
      <Heading
        title={analytics ? "Analytics" : "Overview"}
        sub={
          analytics
            ? "Bug volume, ownership, and resolution performance."
            : "Monitor issue activity and project health."
        }
      >
        <div className="select-icon">
          <FolderKanban />
          <Select
            aria-label="Project"
            empty="All projects"
            options={projects.data ?? []}
            value={project}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <div className="select-icon">
          <CalendarDays />
          <Select
            aria-label="Date range"
            empty="All time"
            options={[7, 30, 90].map((id) => ({
              id,
              name: "Last " + id + " days",
            }))}
            value={period}
            onChange={(e) => range(e.target.value)}
          />
        </div>
      </Heading>
      {!analytics && projects.data?.length === 0 && (
        <Panel className="welcome">
          <span className="metric-icon">
            <FolderKanban />
          </span>
          <div>
            <h2>
              {user.rights.includes("projects.create")
                ? "Create your first project"
                : "No project access yet"}
            </h2>
            <p>
              {user.rights.includes("projects.create")
                ? "Choose a project key, add your team, and start tracking issues."
                : "Ask a project owner to add you to their team."}
            </p>
          </div>
          {user.rights.includes("projects.create") && (
            <Link className="btn primary" to="/projects?new=1">
              New project
            </Link>
          )}
        </Panel>
      )}
      <Result query={report}>
        {(r) => (
          <>
            <Metrics
              stats={r.stats}
              bugs={analytics}
              keys={[
                "total",
                "open",
                "critical",
                "resolution_rate",
                ...(analytics
                  ? [
                      "reopened",
                      "overdue",
                      "response_time_hours",
                      "resolution_time_hours",
                    ]
                  : []),
              ]}
            />
            <div className="charts">
              <Panel
                title={analytics ? "Bug activity" : "Issue activity"}
                tools={
                  <div className="row legend">
                    <span>
                      <i />
                      Created
                    </span>
                    <span>
                      <i style={{ background: palette[1] }} />
                      Resolved
                    </span>
                  </div>
                }
              >
                <Trend r={r} />
              </Panel>
              <Panel title="Status breakdown">
                <Distribution data={r.status} />
              </Panel>
            </div>
            {analytics && (
              <div className="grid gap-5 lg:grid-cols-2">
                {(["severity", "priority", "project", "assignee"] as const).map(
                  (g) => (
                    <Panel key={g} title={"Bugs by " + g}>
                      {r[g].length ? (
                        <div className="plot">
                          <ResponsiveContainer>
                            <BarChart data={r[g]}>
                              <XAxis
                                tick={{ fill: "var(--muted)" }}
                                dataKey="name"
                              />
                              <YAxis
                                tick={{ fill: "var(--muted)" }}
                                allowDecimals={false}
                              />
                              <Tooltip contentStyle={tooltip} />
                              <Bar
                                isAnimationActive={false}
                                dataKey="value"
                                fill={palette[0]}
                                radius={[5, 5, 0, 0]}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <Empty>No bugs in this range</Empty>
                      )}
                    </Panel>
                  ),
                )}
              </div>
            )}
          </>
        )}
      </Result>
      {!analytics && (
        <Panel
          title="Recently updated issues"
          tools={
            <Link className="link" to={"/issues?" + qs({ project })}>
              View all <ArrowRight />
            </Link>
          }
        >
          <Result query={recent}>
            {(d) => <IssueTable items={d.results} />}
          </Result>
        </Panel>
      )}
    </>
  );
}
