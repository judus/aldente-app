import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
export const header = (p: Page, name: string) =>
  p.locator(".aldente-header").filter({ hasText: name });
export const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
export const title = (p: Page) => p.getByLabel("Title", { exact: true });
export async function group(p: Page, name: string) {
  await p.getByTitle("Create composition").click();
  await p.getByLabel("Composition name").fill(name);
  await button(p, "Create").click();
}
export async function publish(p: Page, name: string, version: number) {
  await header(p, name).click({ button: "right" });
  await p.locator(".pop").getByText("Save to composition library").click();
  const dialog = p.getByRole("dialog");
  if (version === 1) {
    await dialog.getByLabel("Category").fill("Design");
    await dialog.getByLabel("Description").fill("Poster tools");
  }
  await dialog.getByText("Publish v" + version).click();
  await expect(p.locator(".release").filter({ hasText: name })).toContainText(
    "Poster tools",
  );
}
export async function exported(p: Page) {
  await p.getByLabel("Workflow", { exact: true }).click();
  const download = p.waitForEvent("download");
  await p.getByText("Export JSON").click();
  return readFile(await (await download).path());
}
export async function openGraph({ page: p }: { page: Page }) {
  p.on("pageerror", (e) => {
    throw e;
  });
  await p.goto("/");
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
}
