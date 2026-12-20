import { test, expect } from "@playwright/test";
test("admin signs in, completes issue and dashboard workflows across reloads", async ({
  page,
}) => {
  const password = process.env.E2E_PASSWORD;
  if (!password) throw Error("Set E2E_PASSWORD for the isolated test database");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("auth/refresh"))
      console.log(r.status(), r.url());
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "../.local/" + name + ".png",
      animations: "disabled",
    });
  };
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  const title = (name: string) =>
    page.getByRole("heading", { name, exact: true }).first();
  const stamp = Date.now().toString().slice(-7);
  const project = "Pipeline " + stamp,
    key = "QA" + stamp;
  await page.goto("/");
  await expect(button("Sign in")).toBeVisible();
  await shot("login");
  await field("Username").fill("browserqa");
  await field("Password").fill(password);
  await button("Sign in").click();
  await expect(title("Overview")).toBeVisible();
  await expect(page.getByText("Status breakdown")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await page.waitForTimeout(1100);
  await shot("overview");
  await link("Projects").click();
  await button("New project").click();
  await field("Project name").fill(project);
  await field("Project key").fill(key);
  await button("Create project").click();
  await expect(title(project)).toBeVisible();
  await shot("empty");
  await page
    .locator("main")
    .getByRole("link", { name: "Create issue", exact: true })
    .click();
  await field("Title").fill("Login returns to the wrong project");
  await page
    .getByRole("combobox", { name: "Severity", exact: true })
    .selectOption("Critical");
  await field("Labels").fill("session, navigation");
  await button("Create issue").click();
  await expect(title("Login returns to the wrong project")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Resolved");
  await expect(
    page.getByText("Open → Resolved", { exact: false }),
  ).toBeVisible();
  await field("Comment").fill("Verified after clearing cache.");
  await button("Add comment").click();
  await expect(
    page.getByText("Verified after clearing cache.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toHaveValue("Resolved");
  await shot("issue");
  await link("Dashboards").click();
  await button("New dashboard").click();
  await field("Name").fill("Quality " + stamp);
  await button("Create dashboard").click();
  await button("Add widget").click();
  await field("Widget title").fill("Issues by severity");
  await page
    .getByRole("combobox", { name: "Visualization", exact: true })
    .selectOption("Bar");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add widget" })
    .click();
  await button("Save layout").click();
  await expect(button("Edit layout")).toBeVisible();
  await page.reload();
  await expect(title("Issues by severity")).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await button("Edit layout").click();
  const resize = page.locator(".react-resizable-handle").first();
  const point = (await resize.boundingBox())!;
  const width = (await page.locator(".widget").first().boundingBox())!.width;
  await page.mouse.move(point.x + 6, point.y + 6);
  await page.mouse.down();
  await page.mouse.move(point.x + 143, point.y + 68, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await button("Save layout").click();
  await expect(button("Edit layout")).toBeVisible();
  await page.reload();
  await expect(title("Issues by severity")).toBeVisible();
  expect(
    (await page.locator(".widget").first().boundingBox())!.width,
  ).toBeGreaterThan(width + 30);
  await page
    .getByRole("combobox", { name: "Project", exact: true })
    .selectOption({ label: project });
  await expect(page.locator(".recharts-bar-rectangle")).toHaveCount(1);
  await shot("dashboard");
  await link("Users").click();
  await expect(title("Accounts")).toBeVisible();
  await button("New team").click();
  await field("Team name").fill("Delivery " + stamp);
  await button("Save changes").click();
  await expect(page.getByText("Delivery " + stamp)).toBeVisible();
  await link("Roles & permissions").click();
  await expect(title("QA Engineer")).toBeVisible();
  await link("Activity logs").click();
  await expect(page.locator("summary").first()).toBeVisible();
  await link("Overview").click();
  await expect(title("Status breakdown")).toBeVisible();
  await button("Switch theme").click();
  await page.waitForTimeout(800);
  await shot("dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await shot("mobile");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await button("Open navigation").click();
  await button("Sign out").click();
  await expect(button("Sign in")).toBeVisible();
  expect(errors).toEqual([]);
});
test("all visualization types, drag, account and offline feedback", async ({
  page,
  context,
}) => {
  const password = process.env.E2E_PASSWORD!;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  await page.goto("/");
  await field("Username").fill("browserqa");
  await field("Password").fill(password);
  await button("Sign in").click();
  await link("Settings").click();
  await field("Department").fill("Product engineering");
  await button("Save changes").click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await page.reload();
  await expect(field("Department")).toHaveValue("Product engineering");
  await link("Dashboards").click();
  await button("New dashboard").click();
  await field("Name").fill("Visualization review " + Date.now());
  await button("Create dashboard").click();
  const kinds = [
    "Bar",
    "Horizontal bar",
    "KPI",
    "Area",
    "Line",
    "Pie",
    "Donut",
    "Progress",
    "Table",
    "Number",
    "Markdown",
  ];
  for (const kind of kinds) {
    await button("Add widget").click();
    const modal = page.getByRole("dialog");
    await field("Widget title").fill(kind + " widget");
    await modal
      .getByRole("combobox", { name: "Visualization", exact: true })
      .selectOption(kind);
    if (kind === "Markdown")
      await field("Markdown content").fill("**Release notes**");
    if (kind === "Line")
      await modal
        .getByRole("combobox", { name: "Group by", exact: true })
        .selectOption("created_day");
    await modal.getByRole("button", { name: "Add widget" }).click();
    await expect(modal).not.toBeVisible();
  }
  await button("Save layout").click();
  await expect(button("Edit layout")).toBeVisible();
  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(kinds.length);
  await expect(page.locator(".widget .recharts-wrapper")).toHaveCount(6);
  await expect(page.getByText("Release notes")).toBeVisible();
  await expect(page.locator(".widget progress")).toHaveCount(1);
  await expect(page.locator(".widget table")).toHaveCount(1);
  await expect(page.locator(".widget [role=alert]")).toHaveCount(0);
  await button("Edit layout").click();
  const widget = page
    .locator(".widget")
    .filter({
      has: page.getByRole("heading", { name: "Bar widget", exact: true }),
    })
    .first();
  const grip = widget.locator(".grip");
  await grip.scrollIntoViewIfNeeded();
  const start = (await grip.boundingBox())!;
  const from = (await widget.boundingBox())!;
  await page.mouse.move(start.x + 8, start.y + 8);
  await page.mouse.down();
  await page.mouse.move(start.x + from.width + 28, start.y + 16, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await button("Save layout").click();
  await expect(button("Edit layout")).toBeVisible();
  await page.reload();
  await expect(widget).toBeVisible();
  expect((await widget.boundingBox())!.x).toBeGreaterThan(from.x + 50);
  await context.setOffline(true);
  await expect(page.getByText(/Offline/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Offline/)).not.toBeVisible();
  expect(errors).toEqual([]);
});
test("administrator creates a restricted user and membership", async ({
  page,
}) => {
  const password = process.env.E2E_PASSWORD!;
  const name = "viewer" + Date.now();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  const signIn = async (username: string) => {
    await field("Username").fill(username);
    await field("Password").fill(password);
    await button("Sign in").click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  };
  await page.goto("/");
  await signIn("browserqa");
  await link("Users").click();
  await button("New user").click();
  await field("Username").fill(name);
  await field("Password").fill(password);
  await field("Email").fill(name + "@example.org");
  await field("Full name").fill(name);
  await button("Create user").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await link("Projects").click();
  await page.getByText("Mobile app", { exact: true }).click();
  await button("Add member").click();
  await page
    .getByRole("combobox", { name: "User", exact: true })
    .selectOption({ label: name });
  await page
    .getByRole("combobox", { name: "Project role", exact: true })
    .selectOption({ label: "Viewer" });
  await button("Save changes").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Sign out").click();
  await signIn(name);
  await expect(link("Users")).not.toBeVisible();
  await expect(link("Create issue")).not.toBeVisible();
  await link("Projects").click();
  await expect(page.locator(".project")).toHaveCount(1);
  await page.getByText("Mobile app", { exact: true }).click();
  await expect(button("Add member")).not.toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await page.locator("tbody tr").first().locator("a").first().click();
  await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
  await expect(button("Delete")).not.toBeVisible();
  await expect(link("Edit")).not.toBeVisible();
});
test("group, custom role, dashboard publication and analytics", async ({
  page,
}) => {
  const name = "Triage " + Date.now();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first();
  await page.goto("/");
  await field("Username").fill("browserqa");
  await field("Password").fill(process.env.E2E_PASSWORD!);
  await button("Sign in").click();
  await link("Users").click();
  await button("New group").click();
  await field("Group name").fill(name);
  await button("Save changes").click();
  await expect(button(name)).toBeVisible();
  await link("Roles & permissions").click();
  await button("New role").click();
  await field("Role name").fill(name);
  await page.getByRole("checkbox", { name: "projects · view" }).check();
  await page.getByRole("checkbox", { name: "issues · view" }).check();
  await button("Save changes").click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await link("Dashboards").click();
  await button("New dashboard").click();
  await field("Name").fill(name);
  await button("Create dashboard").click();
  await button("Dashboard settings").click();
  await page
    .getByRole("combobox", { name: "Visibility", exact: true })
    .selectOption("Workspace");
  await button("Save changes").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Publish").click();
  await expect(button("Unpublish")).toBeVisible();
  await button("Unpublish").click();
  await expect(button("Publish")).toBeVisible();
  await link("Analytics").click();
  await expect(page.getByText("Bugs by priority")).toBeVisible();
  await page.getByRole("combobox", { name: "Date range" }).selectOption("30");
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
});

test("keyboard search, issue editing, private file, link and notification", async ({
  page,
}) => {
  const password = process.env.E2E_PASSWORD!;
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await page.goto("/");
  await field("Username").fill("browserqa");
  await field("Password").fill(password);
  await button("Sign in").click();
  await page
    .getByRole("combobox", { name: "Project", exact: true })
    .selectOption({ label: "Mobile app" });
  await expect(page.getByText("32", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".recharts-pie-sector").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "../.local/project-overview.png",
    animations: "disabled",
  });
  await page.keyboard.press("Control+k");
  await expect(field("Search issues")).toBeFocused();
  await page.keyboard.type("MOB-1");
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "MOB-1", exact: true }).click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await field("Environment").fill("Chrome • staging");
  await button("Save changes").click();
  await expect(
    page.getByText("Chrome • staging", { exact: true }),
  ).toBeVisible();
  const name = "trace" + Date.now() + ".txt";
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from("Checkout trace"),
    });
  const download = page.waitForEvent("download");
  await button(name).click();
  expect((await download).suggestedFilename()).toBe(name);
  await field("Issue key").fill("MOB-2");
  await button("Link issue").click();
  await expect(page.getByRole("link", { name: "MOB-2" })).toBeVisible();
  await button("Notifications").click();
  await button("Mark read").first().click();
  await expect(page.getByText("Marked as read")).toBeAttached();
});
