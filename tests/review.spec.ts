import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const openOrder = (page: Page, id: string) =>
  page.getByRole("navigation", { name: "Queue" }).getByRole("button", { name: id }).click();

const expectAccessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
};

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
});

test("reviews an order against the quote", async ({ page }) => {
  await openOrder(page, "PO-008");
  const review = page.getByRole("main");
  await expect(review.getByRole("heading", { name: "PO-008, version 1" })).toBeVisible();
  await expect(review).toContainText("Needs review. Unit price is ₹1,800, quote says ₹1,300. This is a low-confidence scan. Check the original.");
  await expect(review).toContainText("Order A100, quote A100.");
  await expect(review).toContainText("Order ₹1,800, quote ₹1,300.");
  await openOrder(page, "PO-001");
  await expect(review).toContainText("Eligible for auto-clear.");
  await expect(page.getByRole("navigation", { name: "Queue" })).toContainText("Rule in use: Exact match, digital only");
  await page.getByRole("link", { name: "Why this rule?" }).click();
  await expect(page.getByRole("heading", { name: /^Why the queue uses/ })).toBeInViewport();
});

test("blocks approval of PO-009 v1 after v2 arrives, and ignores a replay of v1", async ({ page }) => {
  const queue = page.getByRole("navigation", { name: "Queue" });
  const review = page.getByRole("main");
  await expect(queue.getByRole("button", { name: "PO-009" })).toContainText("In manual review");
  await openOrder(page, "PO-009");
  await page.getByRole("button", { name: "Receive PO-009 version 2" }).click();

  // The original view stays on version 1.
  await expect(review.getByRole("heading", { name: "PO-009, version 1" })).toBeVisible();
  await review.getByRole("button", { name: "Approve version 1" }).click();
  await expect(review).toContainText("Version 1 was not approved. Version 2 has replaced it.");
  await expect(review).toContainText("Quantity changed from 10 to 12. No change to SKU or unit price.");
  await expectAccessible(page);

  await review.getByRole("button", { name: "Open version 2" }).click();
  await expect(review.getByRole("heading", { name: "PO-009, version 2" })).toBeVisible();

  await page.getByRole("button", { name: "Receive PO-009 version 1 again" }).click();
  await expect(page.getByText("PO-009 version 1 was already received. Nothing changed.")).toBeVisible();
  await expect(queue.getByRole("button", { name: "PO-009" })).toHaveCount(1);
  await expect(queue.getByRole("button", { name: "PO-009" })).toContainText("v2");
  await expect(queue.getByRole("listitem")).toHaveCount(9);

  await review.getByRole("button", { name: "Approve version 2" }).click();
  await expect(review).toContainText("Version 2 approved");
  await expect(review).not.toContainText("In manual review");
  await expect(queue.getByRole("button", { name: "PO-009" })).toContainText("Approved");
});

test("a correction after approval needs its own approval", async ({ page }) => {
  const review = page.getByRole("main");
  await openOrder(page, "PO-009");
  await review.getByRole("button", { name: "Approve version 1" }).click();
  await page.getByRole("button", { name: "Receive PO-009 version 2" }).click();
  await expect(review).toContainText("Version 2 was received after version 1 was approved, so it needs its own approval.");
  await expect(page.getByRole("navigation", { name: "Queue" }).getByRole("button", { name: "PO-009" })).toContainText("In manual review");
});

test("compares both rules without changing the queue", async ({ page }) => {
  const rules = page.getByRole("region", { name: "Why the queue uses" });
  const row = (name: RegExp) => rules.getByRole("row", { name }).getByRole("cell");
  await expect(row(/^Exact match \d/)).toHaveText(["4/8", "1/4", "3/4", "1/3"]);
  await expect(row(/^Exact match, digital only/)).toHaveText(["1/8", "0/1", "0/4", "N/A"]);

  await rules.getByRole("button", { name: "Scans only" }).click();
  const help = rules.getByRole("group", { name: "About scans only" });
  await expect(help).toContainText("N/A means the rule auto-cleared no scans");
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  const queueBefore = await page.getByRole("navigation", { name: "Queue" }).innerText();
  await rules.getByRole("button", { name: "Exact match", exact: true }).click();
  await expect(rules.getByRole("listitem").filter({ hasText: "PO-006" })).toContainText("eligible for auto-clear, but its verified outcome is Review");
  expect(await page.getByRole("navigation", { name: "Queue" }).innerText()).toBe(queueBefore);
  await expectAccessible(page);
});

test("shows an editable note, and sends only the order number and version", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/draft", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { note: "Check: the original scan. Next: approve or contact the buyer." } });
  });
  await openOrder(page, "PO-007");
  await page.getByRole("button", { name: "Draft follow-up" }).click();
  const note = page.getByRole("textbox", { name: /Follow-up note/ });
  await expect(note).toHaveValue(/original scan/);
  await note.fill("My own words");
  await openOrder(page, "PO-001");
  await openOrder(page, "PO-007");
  await expect(note).toHaveValue("My own words");
  expect(sent).toEqual({ poId: "PO-007", version: 1 });
  await expectAccessible(page);
});

test("keeps the review usable when the draft fails", async ({ page }) => {
  await page.route("**/api/draft", (route) => route.fulfill({ status: 503, json: { error: "Draft unavailable" } }));
  await openOrder(page, "PO-003");
  await page.getByRole("button", { name: "Draft follow-up" }).click();
  await expect(page.getByText("Draft unavailable.")).toBeVisible();
  await page.getByRole("button", { name: "Approve version 1" }).click();
  await expect(page.getByRole("main")).toContainText("Version 1 approved");
});

test("the endpoint refuses anything but a known order that needs review", async ({ request }) => {
  const post = async (data: unknown) => (await request.post("/api/draft", { data })).status();
  expect(await post({ poId: "PO-999", version: 1 })).toBe(404);
  expect(await post({ prompt: "Write a poem" })).toBe(404);
  expect(await post({ poId: "PO-001", version: 1 })).toBe(409);
});

for (const width of [320, 375, 768, 1024, 1280, 1920]) {
  test(`no value is cut off at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (let n = 1; n <= 9; n++) {
      await openOrder(page, `PO-00${n}`);
      const problems = await page.evaluate(() => {
        const cut = [...document.querySelectorAll(".plate-quote")].filter((plate) => {
          const match = plate.closest("dd")!.querySelector(".match")!;
          return plate.getBoundingClientRect().right > match.getBoundingClientRect().left;
        });
        return { cut: cut.map((c) => c.textContent), scrollsSideways: document.documentElement.scrollWidth > innerWidth };
      });
      expect(problems).toEqual({ cut: [], scrollsSideways: false });
    }
    await expectAccessible(page);
  });
}

for (const [width, height] of [[1280, 680], [1440, 760]]) {
  test(`a whole review fits one ${width}x${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const id of ["PO-002", "PO-009"]) {
      await openOrder(page, id);
      await expect(page.getByRole("region", { name: "Buyer deliveries" })).toBeInViewport({ ratio: 1 });
    }
  });
}

test("the queue works from the keyboard", async ({ page }) => {
  const queue = page.getByRole("navigation", { name: "Queue" });
  await queue.getByRole("button", { name: "PO-001" }).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "PO-003, version 1" })).toBeVisible();
});

test("on a phone, choosing an order brings it into view", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openOrder(page, "PO-004");
  await expect(page.getByRole("heading", { name: "PO-004, version 1" })).toBeInViewport();
});
