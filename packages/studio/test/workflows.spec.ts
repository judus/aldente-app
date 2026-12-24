import { expect, test, type Page } from "@playwright/test";

const title = (p: Page) => p.getByLabel("Title", { exact: true });
const tab = (p: Page, name: string) =>
  p.getByRole("tab").filter({ hasText: name });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const nameField = (p: Page) => p.getByLabel("Workflow name");
async function saveAs(p: Page, name: string) {
  await p.keyboard.press("Control+Shift+s");
  await nameField(p).fill(name);
  await button(p, "Save copy").click();
  await expect(tab(p, name)).toHaveAttribute("aria-selected", "true");
}
test.beforeEach(async ({ page: p }) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.goto("/");
  await expect(tab(p, "North Atlantic")).toBeVisible();
});
test("save as keeps the original, undo respects save boundaries and tabs survive reload", async ({
  page: p,
}) => {
  await title(p).fill("First");
  await p.keyboard.press("Control+s");
  await expect(p.locator("footer")).toContainText("Saved locally");
  await title(p).fill("Second");
  await p.getByTitle("Undo").click();
  await expect(title(p)).toHaveValue("First");
  await expect(tab(p, "North Atlantic").locator(".draft")).toHaveCount(0);
  await title(p).fill("Draft");
  await saveAs(p, "Baltic");
  await title(p).fill("Night");
  await p.keyboard.press("Control+s");
  await tab(p, "North Atlantic").click();
  await expect(title(p)).toHaveValue("Draft");
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(title(p)).toHaveValue("Draft");
  await button(p, "Close North Atlantic").click();
  await button(p, "Cancel").click();
  await expect(p.getByRole("tab")).toHaveCount(2);
  await button(p, "Close North Atlantic").click();
  await button(p, "Discard").click();
  await expect(title(p)).toHaveValue("Night");
  await button(p, "Workflow").click();
  await button(p, "Open North Atlantic").click();
  await expect(title(p)).toHaveValue("First");
  await button(p, "Open North Atlantic").click();
  await expect(p.getByRole("tab")).toHaveCount(2);
});
test("a note alone survives reload and prompts before closing", async ({
  page: p,
}) => {
  await button(p, "New workflow").click();
  await p.getByTitle("Add note").click();
  await p.getByLabel("Note text").fill("Plan this workflow");
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await p.reload();
  await expect(p.locator(".sticky-text")).toHaveText("Plan this workflow");
  await button(p, "Close Untitled").click();
  await button(p, "Cancel").click();
  await expect(p.locator(".sticky-text")).toHaveText("Plan this workflow");
});
test("new, save, find, rename, favorite and confirm deletion", async ({
  page: p,
}) => {
  await button(p, "New workflow").click();
  await expect(p.locator(".aldente-card")).toHaveCount(0);
  await p.keyboard.press("Control+s");
  await nameField(p).fill(" NORTH ATLANTIC ");
  await button(p, "Save").and(p.locator("dialog button")).click();
  await expect(p.getByRole("alert")).toContainText("already in use");
  await nameField(p).fill("  Notebook  ");
  await nameField(p).press("Enter");
  await expect(tab(p, "Notebook")).toHaveAttribute("aria-selected", "true");
  await button(p, "Workflow").click();
  await button(p, "Rename Notebook").click();
  await nameField(p).fill("Research");
  await button(p, "Rename").click();
  await button(p, "Favorite Research").click();
  await p.getByLabel("Search workflows").fill("sea");
  await expect(p.locator(".browser li")).toHaveCount(1);
  await button(p, "Close Research").click();
  await button(p, "Open Research").click();
  await expect(p.locator("footer")).toContainText("Saved locally");
  await p.reload();
  await expect(tab(p, "Research")).toHaveAttribute("aria-selected", "true");
  await button(p, "Workflow").click();
  await expect(button(p, "Favorite Research")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(p, "Delete Research").click();
  await button(p, "Cancel").click();
  await expect(tab(p, "Research")).toHaveCount(1);
  await button(p, "Delete Research").click();
  await button(p, "Delete").click();
  await expect(p.locator("footer")).toContainText("Saved locally");
  await p.reload();
  await button(p, "Workflow").click();
  await expect(button(p, "Open Research")).toHaveCount(0);
  await expect(title(p)).toHaveValue("North\nAtlantic");
});
test("undo, composition navigation, zoom and run results are scoped to the tab", async ({
  page: p,
}) => {
  await saveAs(p, "Sea");
  await title(p).fill("Sea");
  await button(p, "Run").click();
  await expect(p.locator(".artifact")).toContainText("Sea");
  await button(p, "Close panel").click();
  await p.getByTitle("Zoom out").click();
  await expect(p.locator(".camera")).toContainText("80%");
  await p.locator(".aldente-header").first().click();
  await p.getByTitle("Create composition").click();
  await p.getByLabel("Composition name").fill("Words");
  await button(p, "Create").click();
  await button(p, "Edit composition").click();
  await tab(p, "North Atlantic").click();
  await expect(p.locator(".aldente-card")).toHaveCount(4);
  await expect(p.getByTitle("Undo")).toBeDisabled();
  await button(p, "Outputs").click();
  await expect(p.locator(".artifact")).toHaveCount(0);
  await tab(p, "Sea").click();
  await expect(p.locator(".artifact")).toHaveCount(1);
  await expect(p.locator(".aldente-card")).toHaveCount(1);
  await p.locator("nav").getByText("Sea").click();
  await expect(p.locator(".camera")).toContainText("80%");
  await p.getByTitle("Undo").click();
  await expect(title(p)).toHaveValue("Sea");
  await p.getByTitle("Undo").click();
  await expect(title(p)).toHaveValue("North\nAtlantic");
});
test("a stale browser window cannot overwrite newer edits", async ({
  page: p,
  context,
}) => {
  const other = await context.newPage();
  await other.goto("/");
  await expect(title(other)).toBeVisible();
  await title(p).fill("Latest");
  await expect(p.locator("footer")).toContainText("Draft stored locally");
  await title(other).fill("Conflict");
  await expect(other.getByRole("alert")).toContainText(
    "Another browser window",
  );
  await other.close();
  await p.reload();
  await expect(title(p)).toHaveValue("Latest");
});
test("a pre-manager browser save migrates once", async ({
  browser,
  baseURL,
}) => {
  const fresh = await browser.newPage();
  await fresh.addInitScript(() =>
    localStorage.setItem(
      "aldente.north-atlantic.1",
      JSON.stringify({
        format: 1,
        root: {
          nodes: [
            {
              id: "note",
              type: "text",
              position: { x: 0, y: 0 },
              values: { title: "Existing" },
            },
          ],
          cables: [],
        },
        definitions: [],
      }),
    ),
  );
  await fresh.goto(baseURL ?? "/");
  await expect(title(fresh)).toHaveValue("Existing");
  await title(fresh).fill("Updated");
  await fresh.keyboard.press("Control+s");
  await expect(fresh.locator("footer")).toContainText("Saved locally");
  await fresh.reload();
  await expect(title(fresh)).toHaveValue("Updated");
  await fresh.close();
});
test("closing a changed background tab can save it without changing the foreground workflow", async ({
  page: p,
}) => {
  await title(p).fill("Before close");
  await button(p, "New workflow").click();
  await button(p, "Close North Atlantic").click();
  await p
    .locator("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(tab(p, "Untitled")).toHaveAttribute("aria-selected", "true");
  await button(p, "Workflow").click();
  await button(p, "Open North Atlantic").click();
  await expect(title(p)).toHaveValue("Before close");
  await expect(tab(p, "North Atlantic").locator(".draft")).toHaveCount(0);
});

test("the composition library upgrade preserves existing workflow drafts", async ({
  browser,
}) => {
  const fresh = await browser.newPage();
  try {
    await fresh.route("**/seed.html", (route) =>
      route.fulfill({ contentType: "text/html", body: "<html></html>" }),
    );
    await fresh.goto("/seed.html");
    await fresh.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open("aldente.graph.studio", 1);
          request.onerror = () => reject(request.error);
          request.onupgradeneeded = () => {
            const db = request.result;
            const id = crypto.randomUUID();
            const saved = {
              format: 1,
              root: { nodes: [], cables: [] },
              definitions: [],
            };
            const draft = {
              ...saved,
              root: {
                nodes: [
                  {
                    id: "note",
                    type: "text",
                    position: { x: 0, y: 0 },
                    values: { title: "Unfinished" },
                  },
                ],
                cables: [],
              },
            };
            db.createObjectStore("session").add(
              { active: id, open: [id], revision: crypto.randomUUID() },
              "current",
            );
            db.createObjectStore("workflows", { keyPath: "id" }).add({
              id,
              name: "Existing workflow",
              modified: 1,
              favorite: true,
              saved,
              draft,
            });
          };
          request.onsuccess = () => {
            request.result.close();
            resolve();
          };
        }),
    );
    await fresh.goto("/");
    await expect(tab(fresh, "Existing workflow").locator(".draft")).toHaveCount(
      1,
    );
    await expect(title(fresh)).toHaveValue("Unfinished");
    await button(fresh, "Composition library").click();
    await expect(fresh.locator(".shelf")).toContainText(
      "Publish a local composition",
    );
  } finally {
    await fresh.close();
  }
});
