"use client";

import { useState, type CSSProperties } from "react";
import outcomeData from "@data/verified-outcomes.json";
import { quote, sampleOrders } from "@/fixtures.ts";
import { evaluate, ratio, type VerifiedOutcome } from "@/logic/evaluation.ts";
import { QUEUE_RULE, RULES, type RuleId } from "@/logic/rules.ts";
import { differences } from "@/logic/versions.ts";

const outcomes = outcomeData as Record<string, VerifiedOutcome>;

const results = (Object.keys(RULES) as RuleId[]).map((id) => ({
  id,
  ...RULES[id],
  ...evaluate(id, sampleOrders, quote, outcomes),
}));

export function RuleLanes() {
  const [shown, setShown] = useState<RuleId>(QUEUE_RULE);
  const { clearedIds, incorrectIds } = results.find((r) => r.id === shown)!;

  return (
    <section className="rules" aria-labelledby="rules-title">
      <div className="rules-intro">
        <h2 id="rules-title">Compare the auto-clear rules</h2>
        <p>Pick a rule to see which of the eight verified orders it would clear. This does not change the queue.</p>
        <div className="rule-picker" role="group" aria-label="Rule shown in the lanes">
          {results.map((rule) => (
            <button type="button" key={rule.id} className="button" aria-pressed={rule.id === shown} onClick={() => setShown(rule.id)}>
              {rule.name}
            </button>
          ))}
        </div>
      </div>

      <div className="lanes">
        <p className="lane lane-clear">Auto-clear</p>
        <p className="lane lane-review">Needs review</p>
        <ul aria-label={`Orders under ${RULES[shown].name}`}>
          {sampleOrders.map((order, i) => {
            const cleared = clearedIds.includes(order.poId);
            const incorrect = incorrectIds.includes(order.poId);
            return (
              <li key={order.poId} data-cleared={cleared} data-incorrect={incorrect} style={{ "--i": i } as CSSProperties}>
                <span className="register" data-source={order.source} data-agrees={differences(quote, order).length === 0} aria-hidden="true"><i /><i /></span>
                <span>
                  <span className="sr-only">{order.poId} </span>
                  <span aria-hidden="true">{order.poId.slice(3)}</span>
                  <small>{incorrect ? "Wrong" : order.source}</small>
                  <span className="sr-only">
                    {cleared ? " auto-cleared" : " needs review"}{incorrect && ", but it should have been reviewed"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="scores">
        <table>
          <thead>
            <tr>
              <th scope="col">Rule</th>
              <th scope="col">Auto-clears / total</th>
              <th scope="col">Incorrect / auto-clears</th>
              <th scope="col">Scans: auto-clears / total</th>
              <th scope="col">Scans: incorrect / auto-clears</th>
            </tr>
          </thead>
          <tbody>
            {results.map((rule) => (
              <tr key={rule.id}>
                <th scope="row">
                  {rule.name}
                  <small>{rule.id === QUEUE_RULE ? "Used in the queue. " : ""}{rule.description}</small>
                </th>
                <td data-label="Auto-clears / total">{ratio(rule.overall.clears, rule.overall.total)}</td>
                <td data-label="Incorrect / auto-clears">{ratio(rule.overall.incorrect, rule.overall.clears)}</td>
                <td data-label="Scans: auto-clears / total">{ratio(rule.scans.clears, rule.scans.total)}</td>
                <td data-label="Scans: incorrect / auto-clears">{ratio(rule.scans.incorrect, rule.scans.clears)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <strong>Why digital only:</strong> exact match clears PO-006, a scan read as ₹1,300 at 0.98 confidence when the real price
          was ₹1,800. A confidence threshold would still clear it. The cost is two correct scans, PO-005 and PO-007, that an
          operator now checks. Eight orders are too few to prove a rule safe.
        </p>
      </div>
    </section>
  );
}
