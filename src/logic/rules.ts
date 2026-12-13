import type { Delivery, Quote } from "./types.ts";
import { differences } from "./versions.ts";

export type RuleId = "exact" | "exact-digital";

export type Recommendation = {
  eligible: boolean;
  reason: string;
};

export const RULES: Record<RuleId, { name: string; description: string }> = {
  exact: { name: "Exact match", description: "SKU, quantity and unit price match the quote." },
  "exact-digital": {
    name: "Exact match, digital only",
    description: "Exact match, and the order is digital, not a scan.",
  },
};

/**
 * Digital only, not a confidence threshold: PO-006 was misread at 0.98, so a threshold
 * keeps that bad clear and drops PO-007, which was correct.
 */
export const QUEUE_RULE: RuleId = "exact-digital";

/** Used for advice in the follow-up note. It never decides a clearance. */
export const LOW_CONFIDENCE = 0.9;

export const isLowConfidenceScan = (order: Delivery) =>
  order.source === "Scan" && order.priceConfidence < LOW_CONFIDENCE;

export const FIELD_NAMES = { sku: "SKU", quantity: "Quantity", unitPrice: "Unit price" } as const;

export const formatField = (field: keyof Quote, value: string | number) =>
  field === "unitPrice" ? `₹${value.toLocaleString("en-IN")}` : String(value);

export function recommend(rule: RuleId, order: Delivery, quote: Quote): Recommendation {
  const mismatches = differences(quote, order);
  if (mismatches.length > 0) {
    const reason = mismatches
      .map((m) => `${FIELD_NAMES[m.field]} is ${formatField(m.field, m.to)}, quote says ${formatField(m.field, m.from)}.`)
      .join(" ");
    return { eligible: false, reason };
  }
  if (rule === "exact-digital" && order.source === "Scan") {
    return {
      eligible: false,
      reason: isLowConfidenceScan(order)
        ? `All three fields match, but this is a scan and price confidence is only ${order.priceConfidence.toFixed(2)}.`
        : "All three fields match, but this is a scan. Scans can be misread even at high confidence.",
    };
  }
  return {
    eligible: true,
    reason:
      rule === "exact-digital"
        ? "SKU, quantity and unit price match the quote, and the order is digital."
        : "SKU, quantity and unit price match the quote.",
  };
}
