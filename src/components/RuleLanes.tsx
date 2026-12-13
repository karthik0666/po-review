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
  exact: "Every order that matches the quote is auto-cleared. PO-006 is incorrect: its scan was read as ₹1,300, but the actual price was ₹1,800.",
  "exact-digital": "Only a digital order that matches the quote is auto-cleared. Every scan waits for an operator.",
};

/** Opens the popup with this id. The browser handles closing it, focus and the expanded state. */
function ScoreHelpButton({ id, label }: { id: string; label: string }) {
  return (
    <button type="button" className="score-help-button" popoverTarget={id}>
      {label}
      <svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1.5 1.5 6 6l4.5-4.5" />
      </svg>
    </button>
  );
}

export function RuleLanes() {
  const [shown, setShown] = useState<RuleId>(QUEUE_RULE);
  const { clearedIds, incorrectIds } = results.find((r) => r.id === shown)!;

  return (
    <section className="rules" id="why-this-rule" aria-labelledby="rules-title">
      <div>
        <h2 id="rules-title">Why the queue uses “{RULES[QUEUE_RULE].name}”</h2>
        <p>Two auto-clear rules were compared on eight orders a person had already checked. A good rule auto-clears as many as it can and gets none wrong.</p>
        <p>This one got none wrong, but eight orders are too few to prove it safe.</p>
      </div>

      <div className="terms">
        <div>
          <h3>Exact match</h3>
          <p>Auto-clears an order when its SKU, quantity and unit price all match the quote. It trusts the values as they were read, so a misread scan can still pass.</p>
        </div>
        <div>
          <h3>Exact match, digital only</h3>
          <p>Adds one condition: the order must be digital. Scans can be misread, so they always go to an operator. Safer, but more manual work.</p>
        </div>
        <div>
          <h3>Price confidence</h3>
          <p>How sure the software is that it read the price correctly, <span className="nowrap">from 0 to 1.</span> A high score can still be wrong, so neither rule relies on it.</p>
        </div>
      </div>

      <div className="scores">
        <h3>How each rule scored</h3>
        <table>
          <thead>
            <tr>
              <th scope="col" rowSpan={2}>Rule</th>
              <th scope="colgroup" colSpan={2}><span><ScoreHelpButton id="about-all" label="All orders" /></span></th>
              <th scope="colgroup" colSpan={2}><span><ScoreHelpButton id="about-scans" label="Scans only" /></span></th>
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
                </th>
                <td data-label="Auto-clears / total">{ratio(rule.overall.clears, rule.overall.total)}</td>
                <td data-label="Incorrect clears / auto-clears">{ratio(rule.overall.incorrect, rule.overall.clears)}</td>
                <td data-label="Scans: auto-clears / total">{ratio(rule.scans.clears, rule.scans.total)}</td>
                <td data-label="Scans: incorrect clears / auto-clears">{ratio(rule.scans.incorrect, rule.scans.clears)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div popover="auto" id="about-all" className="score-help" role="group" aria-label="About all orders">
          <p>Digital and scanned orders, counted together.</p>
          <h4>Auto-clears / total</h4>
          <p>How many orders the rule would approve without an operator, out of every order. Higher means less manual work.</p>
          <h4>Incorrect clears / auto-clears</h4>
          <p>How many of those were wrong, because the person who checked the order said it needed review. Lower is safer.</p>
        </div>
        <div popover="auto" id="about-scans" className="score-help" role="group" aria-label="About scans only">
          <p>Only orders that arrived as a scan. They are scored separately because software reads the values and can misread them.</p>
          <h4>Auto-clears / total</h4>
          <p>How many scans the rule would approve without an operator, out of every scan.</p>
          <h4>Incorrect clears / auto-clears</h4>
          <p>How many of those were wrong. N/A means the rule auto-cleared no scans, so there is nothing to score.</p>
        </div>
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
