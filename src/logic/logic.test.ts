import assert from "node:assert/strict";
import { test } from "node:test";
import quote from "../../data/quote.json" with { type: "json" };
import orderData from "../../data/purchase-orders.json" with { type: "json" };
import correctionData from "../../data/po-009-deliveries.json" with { type: "json" };
import outcomeData from "../../data/verified-outcomes.json" with { type: "json" };
import { evaluate, ratio, type VerifiedOutcome } from "./evaluation.ts";
import { recommend, type RuleId } from "./rules.ts";
import type { Delivery } from "./types.ts";
import { approve, currentVersion, receive, type Queue } from "./versions.ts";

const orders = orderData as Delivery[];
const [v1, v2] = correctionData as Delivery[];
const outcomes = outcomeData as Record<string, VerifiedOutcome>;
const order = (id: string) => orders.find((o) => o.poId === id)!;
const started = (): Queue => receive([], v1, true);

test("scores both rules on the eight sample orders", () => {
  const scores = (rule: RuleId) => {
    const { overall: o, scans: s } = evaluate(rule, orders, quote, outcomes);
    return [ratio(o.clears, o.total), ratio(o.incorrect, o.clears), ratio(s.clears, s.total), ratio(s.incorrect, s.clears)];
  };
  assert.deepEqual(scores("exact"), ["4/8", "1/4", "3/4", "1/3"]);
  assert.deepEqual(scores("exact-digital"), ["1/8", "0/1", "0/4", "N/A"]);
});

test("the incorrect clear under exact match is PO-006", () => {
  assert.deepEqual(evaluate("exact", orders, quote, outcomes).incorrectIds, ["PO-006"]);
});

test("a recommendation names every field that differs", () => {
  assert.equal(recommend("exact", order("PO-002"), quote).reason, "Unit price is ₹1,350, quote says ₹1,300.");
  assert.equal(recommend("exact", order("PO-003"), quote).reason, "Quantity is 12, quote says 10.");
  assert.equal(recommend("exact", order("PO-004"), quote).reason, "SKU is B200, quote says A100.");
  const both = recommend("exact", { ...order("PO-004"), quantity: 9 }, quote).reason;
  assert.match(both, /SKU.*Quantity/);
});

test("the recommendation for PO-006 does not reveal the verified price", () => {
  const result = recommend("exact-digital", order("PO-006"), quote);
  assert.equal(result.eligible, false);
  assert.doesNotMatch(result.reason, /1,?800/);
});

test("PO-009 v1 is held for manual review although the rule finds it eligible", () => {
  assert.equal(started()[0].manualReview, true);
  assert.equal(recommend("exact-digital", v1, quote).eligible, true);
});

test("approving v1 after v2 arrives is blocked and lists the change", () => {
  const queue = receive(started(), v2);
  const result = approve(queue, v1);
  assert.deepEqual(result, { ok: false, currentVersion: 2, changes: [{ field: "quantity", from: 10, to: 12 }] });
  assert.equal(queue[0].approvedVersion, null);
});

test("replaying v1 leaves one PO-009 with v2 current", () => {
  const queue = receive(started(), v2);
  const replayed = receive(queue, v1);
  assert.equal(replayed, queue);
  assert.equal(replayed.length, 1);
  assert.equal(currentVersion(replayed[0]).version, 2);
});

test("a late older version never becomes current", () => {
  const queue = receive(receive([], v2), v1);
  assert.equal(queue.length, 1);
  assert.equal(currentVersion(queue[0]).version, 2);
});

test("an approval applies to one version, so a later correction needs its own", () => {
  const approved = approve(started(), v1);
  assert.ok(approved.ok);
  const corrected = receive(approved.queue, v2);
  assert.equal(corrected[0].approvedVersion, 1);
  assert.equal(currentVersion(corrected[0]).version, 2);
  assert.ok(approve(corrected, v2).ok);
});
