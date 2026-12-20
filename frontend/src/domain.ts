import type { Params } from "./api";
export type Person = { id: number; name: string; username: string };
export type Named = { id: string; name: string };
export type Project = Named & {
  key: string;
  description: string;
  owner: number;
  owner_name: string;
  status: string;
  priority: string;
  start_date: string | null;
  end_date: string | null;
  rights: string[];
};
export type Issue = {
  id: string;
  key: string;
  title: string;
  project: string;
  project_name: string;
  type: string;
  description: string;
  status: string;
  priority: string;
  severity: string;
  reporter: number;
  reporter_name: string;
  assignee: number | null;
  assignee_name: string | null;
  labels: string[];
  environment: string;
  steps: string;
  expected_result: string;
  actual_result: string;
  affected_version: string;
  fixed_version: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
};
export type Detail = Issue & {
  rights: string[];
  comments: { id: string; author: string; body: string; created_at: string }[];
  history: {
    id: string;
    author: string;
    action: string;
    before: Params;
    after: Params;
    created_at: string;
  }[];
  attachments: { id: string; name: string; size: number }[];
  links: { id: string; key: string; kind: string }[];
};
export const choices = {
  type: ["Bug", "Task", "Improvement", "Feature Request"],
  status: [
    "Open",
    "In Progress",
    "In Review",
    "Resolved",
    "Closed",
    "Reopened",
    "Rejected",
  ],
  priority: ["Lowest", "Low", "Medium", "High", "Highest"],
  severity: ["Critical", "Major", "Moderate", "Minor", "Trivial"],
};
export const projectStatuses = [
  "Planned",
  "Active",
  "On hold",
  "Completed",
  "Archived",
];
export type Stats = Record<string, number | null>;
export type Point = { name: string; value: number };
export type Report = { stats: Stats } & Record<
  | "status"
  | "severity"
  | "priority"
  | "project"
  | "assignee"
  | "created_day"
  | "resolved_day",
  Point[]
>;
export const palette = [
  "#465ff6",
  "#21b89a",
  "#ffae46",
  "#9265eb",
  "#f05b78",
  "#51b1ef",
  "#8596b2",
];
export const statusColors: Record<string, string> = {
  Open: "#5366f7",
  "In Progress": "#f8aa36",
  "In Review": "#9069ef",
  Closed: "#8195af",
  Resolved: "#19b490",
  Reopened: "#ef5a72",
  Rejected: "#b3c0d0",
};
