import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Markdown from "react-markdown";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, useAll, useData, type Params } from "./api";
import {
  choices,
  palette,
  type Project,
  type Person,
  type Point,
} from "./domain";
import { Empty, Field, Form, Modal, Result, Select, label } from "./ui";
import { tooltip } from "./Overview";

export type Widget = {
  id: string;
  title: string;
  description: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  config: {
    source: string;
    metric: string;
    aggregation: string;
    group: string;
    sort: string;
    filters?: Params;
  };
};
const kinds = [
  "KPI",
  "Bar",
  "Horizontal bar",
  "Line",
  "Area",
  "Pie",
  "Donut",
  "Table",
  "Number",
  "Markdown",
  "Progress",
];
const metrics = [
  "issues",
  "assignee",
  "reporter",
  "project",
  "resolution_hours",
  "response_hours",
  "resolved_percent",
];
const dimensions = [
  "status",
  "severity",
  "priority",
  "type",
  "assignee",
  "project",
  "reporter",
  "created_day",
  "resolved_day",
];
const options = (a: string[]) => a.map((id) => ({ id, name: label(id) }));
export function Filters({
  value,
  change,
}: {
  value: Params;
  change: (f: Params) => void;
}) {
  const projects = useAll<Project>("projects/"),
    people = useData<Person[]>("participants/");
  const bind = (k: string) => ({
    "aria-label": label(k),
    value: value[k] ?? "",
    onChange: (e: { target: { value: string } }) => {
      const copy = { ...value };
      if (e.target.value) copy[k] = e.target.value;
      else delete copy[k];
      change(copy);
    },
  });
  return (
    <div className="filters">
      <Select
        options={projects.data ?? []}
        empty="All projects"
        {...bind("project")}
      />
      {["start", "end"].map((k) => (
        <Field key={k} title={k === "start" ? "From" : "To"}>
          <input type="date" {...bind(k)} />
        </Field>
      ))}
      {(["status", "severity", "priority", "type"] as const).map((k) => (
        <Select key={k} options={choices[k]} empty={label(k)} {...bind(k)} />
      ))}
      {["assignee", "reporter"].map((k) => (
        <Select
          key={k}
          options={people.data ?? []}
          empty={label(k)}
          {...bind(k)}
        />
      ))}
      <button type="button" className="link" onClick={() => change({})}>
        Reset
      </button>
    </div>
  );
}
export function WidgetForm({
  item,
  close,
  add,
}: {
  item?: Widget;
  close: () => void;
  add: (w: Widget) => void;
}) {
  const [kind, pick] = useState(item?.kind ?? "Bar");
  const [metric, measure] = useState(item?.config.metric ?? "issues");
  const [filters, set] = useState<Params>(item?.config.filters ?? {});
  const single = ["KPI", "Number", "Progress"].includes(kind);
  const text = kind === "Markdown";
  const numeric = metric.endsWith("_hours");
  async function save(d: FormData) {
    const value = (k: string, fallback = "") => String(d.get(k) || fallback);
    add({
      id: item?.id ?? crypto.randomUUID(),
      title: value("title"),
      description: value("description"),
      kind,
      x: item?.x ?? 0,
      y: item?.y ?? 0,
      w: item?.w ?? (single ? 4 : 6),
      h: item?.h ?? (single ? 3 : 5),
      config: {
        metric: kind === "Progress" ? "resolved_percent" : metric,
        aggregation: value("aggregation", "count"),
        source: value("source", "issues"),
        group: value("group"),
        sort: value("sort", "name"),
        filters,
      },
    });
  }
  return (
    <Modal title={item ? "Edit widget" : "Add widget"} close={close} large>
      <Form
        submit={save}
        cancel={close}
        button={item ? "Update widget" : "Add widget"}
        invalidate={false}
        message="Widget ready · Save the layout to keep changes"
      >
        <div className="fields">
          <Field title="Widget title">
            <input
              name="title"
              required
              maxLength={130}
              defaultValue={item?.title}
            />
          </Field>
          <Field title="Visualization">
            <Select
              value={kind}
              onChange={(e) => pick(e.target.value)}
              options={kinds}
            />
          </Field>
          <Field wide title={text ? "Markdown content" : "Description"}>
            <textarea name="description" defaultValue={item?.description} />
          </Field>
          {!text && (
            <>
              <Field title="Data source">
                <Select
                  name="source"
                  options={options(["issues", "bugs"])}
                  defaultValue={item?.config.source}
                />
              </Field>
              {kind === "Progress" ? (
                <p>
                  Progress tracks the percentage of resolved or closed issues.
                </p>
              ) : (
                <>
                  <Field title="Metric">
                    <Select
                      value={metric}
                      onChange={(e) => measure(e.target.value)}
                      options={options(metrics)}
                    />
                  </Field>
                  <Field title="Aggregation">
                    <Select
                      name="aggregation"
                      key={metric}
                      options={options(
                        metric === "resolved_percent"
                          ? ["count"]
                          : numeric
                            ? [
                                "average",
                                "sum",
                                "minimum",
                                "maximum",
                                "count",
                                "distinct",
                              ]
                            : ["count", "distinct"],
                      )}
                      defaultValue={
                        item?.config.metric === metric
                          ? item?.config.aggregation
                          : numeric
                            ? "average"
                            : "count"
                      }
                    />
                  </Field>
                </>
              )}
              {!single && (
                <>
                  <Field title="Group by">
                    <Select
                      options={options(dimensions)}
                      name="group"
                      defaultValue={item?.config.group || "severity"}
                    />
                  </Field>
                  <Field title="Sort by">
                    <Select
                      name="sort"
                      options={options(["name", "ascending", "descending"])}
                      defaultValue={item?.config.sort}
                    />
                  </Field>
                </>
              )}
            </>
          )}
        </div>
        {!text && (
          <>
            <h3>Widget filters</h3>
            <Filters value={filters} change={set} />
          </>
        )}
      </Form>
    </Modal>
  );
}
export function Visual({
  widget: w,
  scope,
}: {
  widget: Widget;
  scope: Params;
}) {
  const query = useQuery({
    queryKey: ["widget", w.config, scope],
    queryFn: () => api<Point[]>("query/", "POST", { ...w.config, scope }),
    enabled: w.kind !== "Markdown",
  });
  if (w.kind === "Markdown")
    return (
      <div className="markdown">
        <Markdown skipHtml disallowedElements={["img"]}>
          {w.description}
        </Markdown>
      </div>
    );
  return (
    <Result query={query}>
      {(data) => {
        const kind = w.kind,
          number = data[0]?.value ?? 0,
          horizontal = kind === "Horizontal bar";
        if (!data.length) return <Empty>No matching data</Empty>;
        if (kind === "Table")
          return (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{label(w.config.group)}</th>
                    <th>{label(w.config.metric)}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((d) => (
                    <tr key={d.name}>
                      <td>{d.name}</td>
                      <td>{d.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        if (["Number", "KPI", "Progress"].includes(kind))
          return (
            <div className="big-number">
              <strong>
                {number.toLocaleString()}
                {w.config.metric === "resolved_percent" ? "%" : ""}
              </strong>
              {kind === "KPI" && (
                <p>
                  {label(w.config.aggregation)} · {label(w.config.metric)}
                </p>
              )}
              {kind === "Progress" && <progress value={number} max={100} />}
            </div>
          );
        if (["Pie", "Donut"].includes(kind))
          return (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  dataKey="value"
                  data={data}
                  innerRadius={kind === "Pie" ? 0 : "55%"}
                  outerRadius="75%"
                  label={({ name }) => name}
                >
                  {data.map((r, i) => (
                    <Cell fill={palette[i % 7]} key={r.name} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltip} />
              </PieChart>
            </ResponsiveContainer>
          );
        return (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={data}
              layout={horizontal ? "vertical" : "horizontal"}
              margin={{ left: 0, right: 16, top: 15, bottom: 0 }}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" />
              <XAxis
                tick={{ fill: "var(--muted)" }}
                type={horizontal ? "number" : "category"}
                dataKey={horizontal ? "value" : "name"}
              />
              <YAxis
                tick={{ fill: "var(--muted)" }}
                allowDecimals={w.config.metric.endsWith("hours")}
                width={horizontal ? 94 : 40}
                type={horizontal ? "category" : "number"}
                dataKey={horizontal ? "name" : "value"}
              />
              <Tooltip contentStyle={tooltip} />
              {kind === "Area" ? (
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="value"
                  stroke={palette[0]}
                  fill={palette[0]}
                  fillOpacity={0.15}
                />
              ) : kind === "Line" ? (
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  strokeWidth={2}
                  dataKey="value"
                  stroke={palette[0]}
                />
              ) : (
                <Bar
                  isAnimationActive={false}
                  dataKey="value"
                  fill={palette[0]}
                  radius={4}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        );
      }}
    </Result>
  );
}
