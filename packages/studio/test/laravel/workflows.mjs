import { expect } from "@playwright/test";
import { button, expose } from "./graph.mjs";

export async function checkWorkflows(owner, { open, origin }) {
  await expect(owner.locator("footer")).toContainText("Unsaved");
  await owner.keyboard.press("Control+k");
  await expect(
    owner.locator(".entry").filter({ hasText: "Save text" }),
  ).toHaveCount(1);
  await owner.getByLabel("Search nodes").fill("Text");
  await owner.keyboard.press("Enter");
  await owner
    .getByLabel("Text", { exact: true })
    .filter({ visible: true })
    .last()
    .fill("  AlDente  ");
  const socket = await owner
    .locator('.out [aria-label="Result"]')
    .boundingBox();
  await owner.mouse.move(
    socket.x + socket.width / 2,
    socket.y + socket.height / 2,
  );
  await owner.mouse.down();
  await owner.mouse.move(1150, 460, { steps: 10 });
  await owner.mouse.up();
  await owner
    .locator(".entry")
    .filter({ hasText: "Change case" })
    .getByRole("button")
    .click();
  await expect(owner.locator(".react-flow__edge")).toHaveCount(1);
  await expose(owner, ["answer"], 1);
  await owner.getByTitle("Create composition").click();
  await owner.getByLabel("Composition name").fill("Transform");
  await button(owner, "Create").click();
  await owner
    .locator(".aldente-header")
    .filter({ hasText: "Transform" })
    .click({ button: "right" });
  await owner.locator(".pop").getByText("Save to composition library").click();
  await button(owner, "Publish v1").click();
  await expect(owner.locator(".release")).toContainText("Transform");
  await owner.keyboard.press("Control+s");
  await owner.getByLabel("Workflow name").fill("Saved workflow");
  await owner
    .locator("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(owner.locator("footer")).toContainText("Saved on server");
  const page = await open(false);
  await expect(page.getByRole("tab")).toContainText("Saved workflow");
  await button(page, "Pause after Text").click();
  await button(page, "Queue").click();
  await expect(button(page, "Continue")).toBeVisible();
  await expect(page.locator(".monitor")).toContainText("AlDente");
  await button(page, "Step").click();
  await expect(page.locator(".monitor")).toContainText("ALDENTE");
  await button(page, "Continue").click();
  await expect(page.locator(".release pre")).toHaveJSProperty(
    "textContent",
    "  ALDENTE  ",
  );

  await button(page, "Workflow interface").click();
  await page.getByLabel("Public name").fill("message");
  await button(page, "Expose").click();
  await expect(button(page, "Remove message")).toBeVisible();
  await page.keyboard.press("Control+s");
  await expect(page.locator("footer")).toContainText("Saved on server");
  await button(page, "Create key").click();
  await button(page, "Confirm create").click();
  const headers = {
    Authorization:
      "Bearer " + (await page.getByLabel("Workflow key").inputValue()),
    Accept: "application/json",
  };
  const api = origin + "/aldente/api";
  const [workflow] = await (
    await fetch(api + "/workflows", { headers })
  ).json();
  const remote = api + "/workflows/" + workflow.id;
  const schema = await (await fetch(remote + "/schema", { headers })).json();
  expect(schema.inputs[0].name).toBe("message");
  const response = await fetch(remote + "/runs", {
    headers: { ...headers, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({ inputs: { message: "remote hello" } }),
  });
  expect(response.status).toBe(202);
  const remoteRun = api + "/runs/" + (await response.json()).id;
  await expect
    .poll(
      async () => (await (await fetch(remoteRun, { headers })).json()).status,
    )
    .toBe("completed");
  const values = await (
    await fetch(remoteRun + "/outputs", { headers })
  ).json();
  expect(values[0]).toMatchObject({ id: "answer", value: "REMOTE HELLO" });
  await button(page, "Revoke").click();
  await button(page, "Confirm revoke").click();
  await expect(
    page.getByRole("status").filter({ hasText: "Key revoked" }),
  ).toBeVisible();
  expect((await fetch(remoteRun, { headers })).status).toBe(401);
  await button(page, "Queue options").click();
  await page.getByLabel("Copies").fill("2");
  await page.getByLabel("message", { exact: true }).fill("Batch");
  await button(page, "Queue 2 copies").click();
  await expect(button(page, "Continue")).toBeVisible();
  await expect(page.locator(".monitor")).toContainText("Batch");
  await expect(page.locator(".job").filter({ hasText: "queued" })).toHaveCount(
    1,
  );
  await button(page, "Pause after Transform").click();
  await expect(button(page, "Remove breakpoint Transform")).toBeVisible();
  await button(page, "Continue").click();
  await expect(page.locator(".monitor")).toContainText("BATCH");
  await button(page, "Cancel run").click();
  await expect(page.locator(".monitor")).toContainText("cancelled");
  await page.locator(".job").filter({ hasText: "paused" }).click();
  await button(page, "Continue").click();
  await expect(page.locator(".release pre")).toHaveText("BATCH");
  await button(page, "Composition library").click();
  await expect(page.locator(".release")).toContainText("Transform");
  await button(page, "New workflow").click();
  await button(page, "Add linked").click();
  await expect(page.locator(".linked")).toContainText("v1");
  await expect(page.locator("footer")).toContainText("Draft on server");
  await button(owner, "New workflow").click();
  await expect(owner.getByRole("alert")).toContainText("Another session");
  await page.reload();
  await expect(page.locator(".linked")).toContainText("v1");
  await button(page, "Queue").click();
  await expect(page.getByRole("alert")).toContainText("Connect");
  await button(page, "Dismiss").click();
  return page;
}
