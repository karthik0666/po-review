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

/** What to notice in the lanes, for someone seeing them for the first time. */
const LANE_NOTES: Record<RuleId, string> = {
  exact: "Every order that matches the quote is auto-cleared, including PO-006, which should have been reviewed.",
  "exact-digital": "Only a digital order that matches the quote is auto-cleared. Every scan waits for an operator.",
};

export function RuleLanes() {
  const [shown, setShown] = useState<RuleId>(QUEUE_RULE);
  const { clearedIds, incorrectIds } = results.find((r) => r.id === shown)!;

  return (
    <section className="rules" id="why-this-rule" aria-labelledby="rules-title">
      <div>
        <h2 id="rules-title">Why the queue uses “{RULES[QUEUE_RULE].name}”</h2>
        <p>
          Two auto-clear rules were compared on eight orders that a person had already checked. A good rule auto-clears as many
          orders as it can and gets none of them wrong.
        </p>
      </div>

      <div className="reasons">
        <div>
          <h3>Exact match lets a wrong order through</h3>
          <p>It would auto-clear <span className="nowrap">PO-006</span>. The scan was read as ₹1,300, the same as the quote, but the actual price was ₹1,800.</p>
        </div>
        <div>
          <h3>Price confidence would not catch it</h3>
          <p><span className="nowrap">PO-006</span> was wrong at 0.98 confidence, and <span className="nowrap">PO-007</span> was right at 0.62. A limit would keep the wrong one and stop the right one.</p>
        </div>
        <div>
          <h3>Digital only is safer, but slower</h3>
          <p>It gets none wrong here, but two correct scans, <span className="nowrap">PO-005</span> and <span className="nowrap">PO-007</span>, need review. Eight orders cannot prove it safe.</p>
        </div>
      </div>

      <div className="scores">
        <h3>How each rule scored</h3>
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
                  <small>{rule.description}</small>
                </th>
                <td data-label="Auto-clears / total">{ratio(rule.overall.clears, rule.overall.total)}</td>
                <td data-label="Incorrect clears / auto-clears">{ratio(rule.overall.incorrect, rule.overall.clears)}</td>
                <td data-label="Scans: auto-clears / total">{ratio(rule.scans.clears, rule.scans.total)}</td>
                <td data-label="Scans: incorrect clears / auto-clears">{ratio(rule.scans.incorrect, rule.scans.clears)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          An auto-clear is incorrect when the person who checked the order said it needed review. N/A means no scans were auto-cleared.
        </p>
      </div>

      <div className="by-order">
        <div className="by-order-head">
          <div>
            <h3>Where each order goes</h3>
            <p>{LANE_NOTES[shown]}</p>
          </div>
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
      </div>
    </section>
  );
}
