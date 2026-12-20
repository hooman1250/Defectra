import { QueryClient, useQuery } from "@tanstack/react-query";
export type Page<T> = {
  results: T[];
  count: number;
  next: string | null;
  previous: string | null;
};
export type User = {
  id: number;
  username: string;
  full_name: string;
  email: string;
  image: string | null;
  job_title: string;
  department: string;
  rights: string[];
  is_superuser: boolean;
  date_joined: string;
  last_login: string | null;
};
export type Params = Record<string, string | number | undefined | null>;
export const qs = (data: Params) =>
  new URLSearchParams(
    Object.entries(data)
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString();
export const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 20000, refetchOnWindowFocus: false },
  },
});
let token = "";
let refreshing: Promise<boolean> | undefined;
function describe(value: unknown): string {
  if (Array.isArray(value)) return value.map(describe).join(" ");
  if (value && typeof value === "object")
    return Object.entries(value)
      .map(([k, v]) =>
        ["errors", "detail", "non_field_errors"].includes(k)
          ? describe(v)
          : k.replaceAll("_", " ") + " · " + describe(v),
      )
      .join(" ");
  return String(value);
}
export async function api<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
  blob = false,
): Promise<T> {
  const headers = new Headers({ "X-Defectra": "web" });
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body && !(body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const res = await fetch("/api/" + path, {
    method,
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (
    res.status === 401 &&
    retry &&
    !["auth/login/", "auth/refresh/", "auth/logout/"].includes(path)
  ) {
    if (await refresh()) return api(path, method, body, false, blob);
    window.dispatchEvent(new Event("signedout"));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(
      data
        ? describe(data)
        : "Request failed (" + res.status + "). Please try again.",
    );
  }
  if (blob) return (await res.blob()) as T;
  return res.status === 204 ? (undefined as T) : res.json();
}
export function refresh() {
  if (!refreshing)
    refreshing = api<{ access: string }>(
      "auth/refresh/",
      "POST",
      undefined,
      false,
    )
      .then((r) => {
        token = r.access;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = undefined;
      });
  return refreshing;
}
export async function login(data: unknown) {
  token = (await api<{ access: string }>("auth/login/", "POST", data)).access;
}
export async function logout() {
  await api("auth/logout/", "POST");
  clearAuth();
}
export function clearAuth() {
  token = "";
  cache.clear();
}
export function useData<T>(path: string, enabled = true) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path), enabled });
}
export function useAll<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ["all", path],
    enabled,
    queryFn: async () => {
      const items: T[] = [];
      for (let page = 1; ; page++) {
        const r = await api<Page<T>>(
          path + (path.includes("?") ? "&" : "?") + "limit=100&page=" + page,
        );
        items.push(...r.results);
        if (!r.next) return items;
      }
    },
  });
}
export async function download(path: string, name: string) {
  const url = URL.createObjectURL(
    await api<Blob>(path, "GET", undefined, true, true),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
