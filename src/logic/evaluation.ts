import type { Delivery, Quote } from "./types.ts";
import { recommend, type RuleId } from "./rules.ts";

export type VerifiedOutcome = "Clear" | "Review";

export type Score = { total: number; clears: number; incorrect: number };

export type Evaluation = {
  overall: Score;
  scans: Score;
  clearedIds: string[];
  incorrectIds: string[];
};

/** Scores a rule. Verified outcomes are compared with its decisions and never passed into it. */
export function evaluate(
  rule: RuleId,
  orders: Delivery[],
  quote: Quote,
  outcomes: Record<string, VerifiedOutcome>,
): Evaluation {
  const cleared = orders.filter((o) => recommend(rule, o, quote).eligible);
  const incorrect = cleared.filter((o) => outcomes[o.poId] === "Review");
  const score = (include: (o: Delivery) => boolean): Score => ({
    total: orders.filter(include).length,
    clears: cleared.filter(include).length,
    incorrect: incorrect.filter(include).length,
  });
  return {
    overall: score(() => true),
    scans: score((o) => o.source === "Scan"),
    clearedIds: cleared.map((o) => o.poId),
    incorrectIds: incorrect.map((o) => o.poId),
  };
}

export const ratio = (part: number, whole: number) => (whole === 0 ? "N/A" : `${part}/${whole}`);
