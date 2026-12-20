import { it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Auth } from "./Auth";
it("requires credentials and reports rejected logins", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({ errors: { detail: "Invalid credentials" } }),
        { status: 401 },
      ),
    );
  vi.stubGlobal("fetch", fetch);
  const ready = vi.fn();
  render(<Auth ready={ready} />);
  const user = userEvent.setup();
  await user.click(screen.getByText("Sign in"));
  expect(fetch).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Username"), "maria");
  await user.type(screen.getByLabelText("Password"), "invalid");
  await user.click(screen.getByText("Sign in"));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Invalid credentials",
  );
  expect(ready).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
