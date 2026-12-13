"use client";

import { Fragment, useState, type CSSProperties } from "react";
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
        <p>Pick a rule to see which of the eight verified orders it would auto-clear. The queue does not change.</p>
        <p className="muted">Blue is the order and orange is the quote. They overlap when all three fields match. Squares are scans.</p>
        <div className="rule-picker" role="group" aria-label="Rule shown in the lanes">
          {results.map((rule) => (
            <button type="button" key={rule.id} className="button" aria-pressed={rule.id === shown} onClick={() => setShown(rule.id)}>
              {rule.name}
            </button>
          ))}
        </div>
      </div>

      <div className="lanes">
        <p className="lane lane-clear">Eligible for auto-clear</p>
        <p className="lane lane-review">Needs review</p>
        <ul aria-label={`Orders under ${RULES[shown].name}`}>
          {sampleOrders.map((order, i) => {
            const cleared = clearedIds.includes(order.poId);
            const incorrect = incorrectIds.includes(order.poId);
            return (
              <li key={order.poId} data-cleared={cleared} data-incorrect={incorrect} style={{ "--i": i } as CSSProperties}>
                <span className="register" data-source={order.source} data-matches={differences(quote, order).length === 0} aria-hidden="true"><i /><i /></span>
                <span>
                  <span className="sr-only">{order.poId} </span>
                  <span aria-hidden="true">{order.poId.slice(3)}</span>
                  <small>{incorrect ? "Incorrect" : order.source}</small>
                  <span className="sr-only">
                    {cleared ? " eligible for auto-clear" : " needs review"}{incorrect && ", but its verified outcome is Review"}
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
              <th scope="col" rowSpan={2}>Rule</th>
              <th scope="colgroup" colSpan={2}><span>All orders</span></th>
              <th scope="colgroup" colSpan={2}><span>Scans only</span></th>
            </tr>
            <tr>
              {["all", "scans"].map((group) => (
                <Fragment key={group}>
                  <th scope="col"><span>Auto-clears /</span> <span>total</span></th>
                  <th scope="col"><span>Incorrect clears /</span> <span>auto-clears</span></th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((rule) => (
              <tr key={rule.id}>
                <th scope="row">
                  {rule.name}
                  <small>{rule.id === QUEUE_RULE ? "Rule in use. " : ""}{rule.description}</small>
                </th>
                <td data-label="Auto-clears / total">{ratio(rule.overall.clears, rule.overall.total)}</td>
                <td data-label="Incorrect clears / auto-clears">{ratio(rule.overall.incorrect, rule.overall.clears)}</td>
                <td data-label="Scans: auto-clears / total">{ratio(rule.scans.clears, rule.scans.total)}</td>
                <td data-label="Scans: incorrect clears / auto-clears">{ratio(rule.scans.incorrect, rule.scans.clears)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <strong>Why digital only is in use:</strong> Exact match would auto-clear PO-006, a scan read as ₹1,300 when the actual
          price was ₹1,800. Its price confidence was 0.98, so a confidence limit would miss it too. The cost is that PO-005 and
          PO-007, two correct scans, now need review. Eight orders are too few to prove either rule safe.
        </p>
      </div>
    </section>
  );
}
