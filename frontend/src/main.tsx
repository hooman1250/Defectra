import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Activity,
  AreaChart,
  Bug,
  ChevronRight,
  FolderKanban,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  cache,
  clearAuth,
  logout,
  refresh,
  useAll,
  useData,
  type User,
} from "./api";
import { Avatar, Brand, ErrorBox, Result, Session, Toast, Wait } from "./ui";
import { Auth } from "./Auth";

import { UsersPage, Roles, Logs, SettingsPage, Inbox } from "./Admin";

import type { Project } from "./domain";

const Overview = lazy(() =>
  import("./Overview").then((m) => ({ default: m.Overview })),
);
const Projects = lazy(() =>
  import("./Projects").then((m) => ({ default: m.Projects })),
);
const ProjectView = lazy(() =>
  import("./Projects").then((m) => ({ default: m.ProjectView })),
);
const IssueEditor = lazy(() =>
  import("./Issues").then((m) => ({ default: m.IssueEditor })),
);
const IssueView = lazy(() =>
  import("./Issues").then((m) => ({ default: m.IssueView })),
);
const Issues = lazy(() =>
  import("./Issues").then((m) => ({ default: m.Issues })),
);
const Dashboard = lazy(() =>
  import("./Dashboards").then((m) => ({ default: m.Dashboard })),
);
const Dashboards = lazy(() =>
  import("./Dashboards").then((m) => ({ default: m.Dashboards })),
);
const nav = [
  ["", "Overview", LayoutGrid],
  ["projects", "Projects", FolderKanban],
  ["issues", "Issues", Bug],
  ["dashboards", "Dashboards", LayoutDashboard],
  ["analytics", "Analytics", AreaChart],
  ["users", "Users", Users],
  ["roles", "Roles & permissions", ShieldCheck],
  ["activity", "Activity logs", Activity],
  ["settings", "Settings", Settings],
] as const;
function Workspace({ user }: { user: User }) {
  const { pathname } = useLocation(),
    navigate = useNavigate();
  const [drawer, toggle] = useState(false),
    [compact, collapse] = useState(false);
  const [dark, theme] = useState(localStorage.getItem("theme") === "dark");
  const [message, setMessage] = useState(""),
    [error, fail] = useState("");
  const timer = useRef<number>(0);
  const search = useRef<HTMLInputElement>(null);
  const projects = useAll<Project>("projects/");
  const can = (p: string) =>
    user.rights.includes(p) ||
    !!projects.data?.some((item) => item.rights.includes(p));
  const visible = nav.filter(
    ([path]) =>
      (
        ({
          users: can("users.manage"),
          roles: can("roles.manage"),
          activity: can("activity.view"),
          analytics: can("analytics.view"),
          issues: can("issues.view"),
        }) as Record<string, boolean>
      )[path] ?? true,
  );
  const title = nav.find(([p]) => p === pathname.split("/")[1])?.[1];
  useEffect(() => {
    toggle(false);
    document.title = (title || "Workspace") + " · Defectra";
    window.scrollTo(0, 0);
  }, [pathname, title]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") toggle(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function toast(msg: string) {
    setMessage(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(""), 3300);
  }
  return (
    <Session.Provider value={{ user, toast }}>
      <div
        className={
          "shell " + (compact ? "compact " : "") + (drawer ? "drawer" : "")
        }
      >
        {drawer && (
          <button
            className="scrim"
            aria-label="Close navigation"
            onClick={() => toggle(false)}
          />
        )}
        <aside className="sidebar">
          <Brand />
          <nav>
            {visible.map(([path, name, Icon]) => (
              <div key={path}>
                {(path === "" ||
                  path ===
                    visible.find(([p]) =>
                      ["users", "roles", "activity", "settings"].includes(p),
                    )?.[0]) && (
                  <small>{path ? "Administration" : "Workspace"}</small>
                )}
                <NavLink
                  to={"/" + path}
                  end={!path}
                  onClick={() => toggle(false)}
                >
                  <Icon />
                  {name}
                </NavLink>
              </div>
            ))}
          </nav>
          <div className="account">
            <Link to="/settings">
              <Avatar name={user.full_name || user.username} />
              <div>
                <b>{user.full_name || user.username}</b>
                <span>{user.job_title || "@" + user.username}</span>
              </div>
            </Link>
            <button
              aria-label="Sign out"
              className="icon"
              onClick={() =>
                logout()
                  .then(() => {
                    location.assign("/");
                  })
                  .catch((e) => fail(e.message))
              }
            >
              <LogOut />
            </button>
          </div>
        </aside>
        <div className="workspace">
          <header className="top">
            <div className="row">
              <button
                className="icon desktop"
                onClick={() => collapse(!compact)}
                aria-label="Toggle sidebar"
              >
                <PanelLeft />
              </button>
              <button
                className="icon mobile"
                aria-label="Open navigation"
                onClick={() => toggle(true)}
              >
                <Menu />
              </button>
              <span className="crumb">
                Workspace <ChevronRight size={14} />
              </span>
              <b>{title}</b>
            </div>
            <div className="row">
              {can("issues.view") && (
                <form
                  className="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    navigate(
                      "/issues?search=" +
                        encodeURIComponent(search.current!.value),
                    );
                    search.current!.value = "";
                  }}
                >
                  <Search />
                  <input
                    aria-label="Search issues"
                    placeholder="Search issues…"
                    ref={search}
                  />
                  <kbd>⌘ K</kbd>
                </form>
              )}
              <button
                className="icon"
                aria-label="Switch theme"
                onClick={() => theme(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <Inbox />
              {can("issues.create") &&
                !pathname.startsWith("/issues") &&
                !pathname.startsWith("/projects/") && (
                  <Link className="btn primary" to="/issues/new">
                    <Plus />
                    Create issue
                  </Link>
                )}
            </div>
          </header>
          <main>
            {error && <ErrorBox error={error} />}
            <Suspense fallback={<Wait />}>
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/analytics" element={<Overview analytics />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/projects/:id" element={<ProjectView />} />
                <Route path="/issues" element={<Issues />} />
                <Route path="/issues/new" element={<IssueEditor />} />
                <Route path="/issues/:key" element={<IssueView />} />
                <Route path="/issues/:key/edit" element={<IssueEditor />} />
                <Route path="/dashboards" element={<Dashboards />} />
                <Route path="/dashboards/:id" element={<Dashboard />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/roles" element={<Roles />} />
                <Route path="/activity" element={<Logs />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route
                  path="*"
                  element={<Link to="/">Return to overview</Link>}
                />
              </Routes>
            </Suspense>
          </main>
        </div>
        <Toast text={message} />
      </div>
    </Session.Provider>
  );
}
function App() {
  const [active, set] = useState<boolean | null>(null),
    [online, connect] = useState(navigator.onLine);
  const me = useData<User>("auth/me/", !!active);
  useEffect(() => {
    const out = () => {
        clearAuth();
        set(false);
      },
      status = () => connect(navigator.onLine);
    window.addEventListener("signedout", out);
    window.addEventListener("offline", status);
    window.addEventListener("online", status);
    if (location.pathname.startsWith("/reset/")) set(false);
    else void refresh().then(set);
    return () => {
      window.removeEventListener("signedout", out);
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
    };
  }, []);
  return (
    <>
      {!online && (
        <div className="offline">Offline · Reconnect to save changes</div>
      )}
      {active === null ? (
        <Wait />
      ) : active ? (
        <Result query={me}>{(user) => <Workspace user={user} />}</Result>
      ) : (
        <Auth ready={() => set(true)} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);
