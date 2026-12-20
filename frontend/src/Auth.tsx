import { useState } from "react";
import { Eye, EyeOff, ShieldCheck, ArrowRight } from "lucide-react";
import { api, login } from "./api";
import { Brand, Field, Form } from "./ui";

export function Auth({ ready }: { ready: () => void }) {
  const match = location.pathname.match(/^\/reset\/(\d+)\/([^/]+)$/);
  const [mode, set] = useState(match ? "confirm" : "login"),
    [shown, show] = useState(false);
  const signIn = mode === "login",
    reset = mode === "reset";
  async function submit(d: FormData) {
    const data = Object.fromEntries(d);
    if (signIn) {
      await login(data);
      ready();
    } else if (reset) {
      await api("auth/reset/", "POST", data);
      set("sent");
    } else {
      await api("auth/confirm/", "POST", {
        ...data,
        uid: match?.[1],
        token: match?.[2],
      });
      history.replaceState(null, "", "/");
      set("changed");
    }
  }
  return (
    <div className="auth">
      <section>
        <Brand />
        <div className="auth-form">
          <h1>
            {signIn
              ? "Welcome back"
              : reset
                ? "Reset your password"
                : mode === "sent"
                  ? "Check your inbox"
                  : mode === "changed"
                    ? "Password updated"
                    : "Choose a password"}
          </h1>
          <p>
            {signIn
              ? "Sign in to your Defectra workspace."
              : reset
                ? "Enter your work email to receive a reset link."
                : mode === "sent"
                  ? "If the account exists, a reset link is on its way."
                  : mode === "changed"
                    ? "You can now sign in with your new password."
                    : "Use at least eight characters."}
          </p>
          {mode !== "sent" && mode !== "changed" && (
            <Form
              submit={submit}
              button={
                signIn
                  ? "Sign in"
                  : reset
                    ? "Send reset link"
                    : "Update password"
              }
            >
              {signIn && (
                <Field title="Username">
                  <input
                    name="username"
                    autoComplete="username"
                    required
                    placeholder="Enter your username"
                  />
                </Field>
              )}
              {reset ? (
                <Field title="Work email">
                  <input required type="email" name="email" />
                </Field>
              ) : (
                <div className="relative">
                  <Field title={signIn ? "Password" : "New password"}>
                    <input
                      name="password"
                      autoComplete={
                        signIn ? "current-password" : "new-password"
                      }
                      type={shown ? "text" : "password"}
                      required
                      minLength={signIn ? 1 : 8}
                      placeholder="Enter your password"
                    />
                  </Field>
                  <button
                    className="icon eye"
                    aria-label={shown ? "Hide password" : "Show password"}
                    type="button"
                    onClick={() => show(!shown)}
                  >
                    {shown ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              )}
              {signIn && (
                <button
                  type="button"
                  className="link self-end"
                  onClick={() => set("reset")}
                >
                  Forgot password?
                </button>
              )}
            </Form>
          )}
          {!signIn && (
            <button
              className="link mt-5"
              onClick={() => {
                history.replaceState(null, "", "/");
                set("login");
              }}
            >
              Back to sign in <ArrowRight />
            </button>
          )}
        </div>
        <span className="auth-foot">
          <ShieldCheck size={17} /> Access is managed by your administrator
        </span>
      </section>
      <aside>
        <img src="/layers.svg" alt="" />
        <div>
          <h2>Every issue in focus.</h2>
          <p>
            Track bugs, prioritize fixes, and measure progress
            <br /> across your projects.
          </p>
        </div>
      </aside>
    </div>
  );
}
