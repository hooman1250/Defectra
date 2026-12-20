import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
  type SelectHTMLAttributes,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  X,
} from "lucide-react";
import { cache, type User } from "./api";
export const Session = createContext<{
  user: User;
  toast: (msg: string) => void;
}>({ user: {} as User, toast: () => {} });
export const useSession = () => useContext(Session);
export const label = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (t) => t.toUpperCase());
export function Brand() {
  return (
    <div className="brand">
      <img width="34" height="34" src="/mark.svg" alt="" />
      Defectra
    </div>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
export function Panel({
  title,
  children,
  tools,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  tools?: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {title && (
        <div className="panel-title">
          <h2>{title}</h2>
          {tools}
        </div>
      )}
      {children}
    </section>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={29} />
      {children}
    </div>
  );
}
export function Wait() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="animate-spin" />
      Loading…
    </div>
  );
}
export function ErrorBox({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="error" role="alert">
      <AlertCircle size={16} />
      <span>{error instanceof Error ? error.message : String(error)}</span>
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  );
}
export function Result<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: Error | null; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  return query.error ? (
    <ErrorBox error={query.error} retry={() => query.refetch()} />
  ) : query.data === undefined ? (
    <Wait />
  ) : (
    children(query.data)
  );
}
export function Toast({ text }: { text: string }) {
  return text ? (
    <div className="toast" role="status">
      <CheckCircle2 size={18} />
      {text}
    </div>
  ) : null;
}
export function Field({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "wide" : ""}>
      {title}
      {children}
    </label>
  );
}
type Opt = string | { id: string | number; name: string };
export function Select({
  options,
  empty,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  options: Opt[];
  empty?: string;
}) {
  return (
    <select {...props}>
      {empty && <option value="">{empty}</option>}
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o}>{o}</option>
        ) : (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ),
      )}
    </select>
  );
}
export function Modal({
  title,
  close,
  children,
  large = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={large ? "large" : ""}
      aria-label={title}
      onCancel={close}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function useSave(invalidate = true) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const { toast } = useSession();
  const save = async (
    fn: () => Promise<unknown>,
    msg = "Changes saved",
    after?: () => void,
  ) => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await fn();
      if (invalidate) void cache.invalidateQueries();
      toast(msg);
      after?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  return { pending, save, feedback: error ? <ErrorBox error={error} /> : null };
}
export function Form({
  children,
  submit,
  cancel,
  button = "Save changes",
  message,
  after,
  danger = false,
  invalidate = true,
}: {
  children?: ReactNode;
  submit: (data: FormData) => Promise<unknown>;
  cancel?: () => void;
  button?: string;
  message?: string;
  after?: () => void;
  danger?: boolean;
  invalidate?: boolean;
}) {
  const { save, pending, feedback } = useSave(invalidate);
  const run = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void save(() => submit(d), message, after ?? cancel);
  };
  return (
    <form onSubmit={run}>
      {children}
      {feedback}
      <footer>
        {cancel && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
        <button disabled={pending} className={danger ? "danger" : "primary"}>
          {pending ? "Saving…" : button}
        </button>
      </footer>
    </form>
  );
}
export function Confirm({
  title,
  close,
  action,
  children,
}: {
  title: string;
  close: () => void;
  action: () => Promise<unknown>;
  children: ReactNode;
}) {
  return (
    <Modal title={title} close={close}>
      <Form button={title} cancel={close} submit={action} danger>
        <p>{children}</p>
      </Form>
    </Modal>
  );
}
export function Pager({
  page,
  count,
  set,
  limit = 15,
}: {
  page: number;
  count: number;
  set: (n: number) => void;
  limit?: number;
}) {
  return count > limit ? (
    <div className="pager">
      {(page - 1) * limit + 1}–{Math.min(page * limit, count)} of {count}
      <button
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => set(page - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        aria-label="Next page"
        disabled={page * limit >= count}
        onClick={() => set(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null;
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.toLowerCase().replaceAll(" ", "-")}>
      <i />
      {value}
    </span>
  );
}
export const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
