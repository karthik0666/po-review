import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import quote from "../../../../data/quote.json" with { type: "json" };
import orderData from "../../../../data/purchase-orders.json" with { type: "json" };
import type { Delivery } from "../../../logic/types.ts";
import { buildPrompt, writeNote } from "./gemini.ts";

const order = (id: string) => (orderData as Delivery[]).find((o) => o.poId === id)!;
const realFetch = globalThis.fetch;

const answer = (text: string, finishReason = "STOP", status = 200) => {
  globalThis.fetch = async () =>
    Response.json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] }, { status });
};

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("the prompt carries the order and quote fields", () => {
  const prompt = buildPrompt(order("PO-008"), quote, "Unit price differs.");
  for (const part of ["PO-008", "version 1", "A100", "₹1,800", "₹1,300", "0.61"]) assert.ok(prompt.includes(part), part);
});

test("only a low-confidence scan gets the check-the-original-first instruction", () => {
  const asksFirst = (id: string) => /before contacting the buyer/.test(buildPrompt(order(id), quote, ""));
  assert.deepEqual(["PO-002", "PO-006", "PO-007", "PO-008"].map(asksFirst), [false, false, true, true]);
});

test("the prompt for PO-006 does not contain its verified price or outcome", () => {
  assert.doesNotMatch(buildPrompt(order("PO-006"), quote, "This is a scan."), /1,?800|verified|outcome/i);
});

test("returns the note", async () => {
  answer(" Check: the quantity. ");
  assert.equal(await writeNote(order("PO-003"), quote, ""), "Check: the quantity.");
});

test("uses the backup model when the first one fails", async () => {
  const asked: string[] = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url).match(/models\/(.+):/)![1]);
    if (asked.length === 1) return new Response(null, { status: 503 });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Check: the SKU." }] } }] });
  };
  assert.equal(await writeNote(order("PO-004"), quote, ""), "Check: the SKU.");
  assert.deepEqual(asked, ["gemini-3.5-flash-lite", "gemini-4-hydrogen"]);
});

test("does not wait for a model that stalls", async (t) => {
  t.mock.method(console, "warn", () => {});
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) await new Promise((resolve) => setTimeout(resolve, 6_000));
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: `Check: answer ${calls}.` }] } }] });
  };
  const started = Date.now();
  assert.equal(await writeNote(order("PO-004"), quote, ""), "Check: answer 2.");
  assert.ok(Date.now() - started < 5_500);
});

test("rejects provider errors, empty or cut-off notes, and a missing key", async () => {
  answer("x", "STOP", 429);
  await assert.rejects(writeNote(order("PO-003"), quote, ""), /429/);
  answer("");
  await assert.rejects(writeNote(order("PO-003"), quote, ""), /no complete note/);
  answer("Check: the", "MAX_TOKENS");
  await assert.rejects(writeNote(order("PO-003"), quote, ""), /no complete note/);
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(writeNote(order("PO-003"), quote, ""), /not set/);
});

test("rejects a low-confidence scan note that never mentions the original", async () => {
  answer("Check: the price. Next: call the buyer.");
  await assert.rejects(writeNote(order("PO-008"), quote, ""), /original/);
});
