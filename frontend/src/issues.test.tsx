import { it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { cache } from "./api";
import { IssueEditor } from "./Issues";

it("validates title, submits issue fields and follows its key", async () => {
  const fetch = vi.fn(
    async (path: string) =>
      new Response(
        JSON.stringify(
          path.includes("people/")
            ? []
            : path.includes("projects/")
              ? {
                  results: [
                    { name: "Payments", id: "a", rights: ["issues.create"] },
                  ],
                }
              : { key: "PAY-1" },
        ),
      ),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={["/issues/new"]}>
        <Routes>
          <Route path="/issues/new" element={<IssueEditor />} />
          <Route path="/issues/PAY-1" element={<div>Issue saved</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  const button = await screen.findByRole("button", { name: "Create issue" });
  await user.click(button);
  expect(fetch.mock.calls.some((c) => c[0] === "/api/issues/")).toBe(false);
  await user.type(screen.getByLabelText("Title"), "Billing address lost");
  await user.type(screen.getByLabelText("Labels"), "web, cart");
  await user.click(button);
  await screen.findByText("Issue saved");
  expect(fetch).toHaveBeenCalledWith(
    "/api/issues/",
    expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"labels":["web","cart"]'),
    }),
  );
  cache.clear();
  vi.unstubAllGlobals();
});
