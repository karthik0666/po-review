"use client";

import { useRef, useState } from "react";
import { po009v1, po009v2, quote, sampleOrders } from "@/fixtures.ts";
import { FIELD_NAMES, formatField, QUEUE_RULE, recommend } from "@/logic/rules.ts";
import type { Delivery } from "@/logic/types.ts";
import { approve, currentVersion, differences, FIELDS, receive, type Queue } from "@/logic/versions.ts";
import { Comparison } from "./Comparison.tsx";
import { FollowUp } from "./FollowUp.tsx";
import { OrderQueue } from "./OrderQueue.tsx";
import { RuleLanes } from "./RuleLanes.tsx";

const startingQueue = (): Queue =>
  receive(sampleOrders.reduce<Queue>((queue, order) => receive(queue, order), []), po009v1, true);

/** Opens on an order that differs from the quote, so the comparison explains itself. */
const firstOpen = sampleOrders[1];

function describeChanges(from: Delivery, to: Delivery) {
  const changes = differences(from, to);
  const changed = changes.map(
    (c) => `${FIELD_NAMES[c.field]} changed from ${formatField(c.field, c.from)} to ${formatField(c.field, c.to)}.`,
  );
  const same = FIELDS.filter((f) => !changes.some((c) => c.field === f)).map((f) => (f === "sku" ? "SKU" : FIELD_NAMES[f].toLowerCase()));
  if (same.length > 0) changed.push(`No change to ${same.join(" or ")}.`);
  return changed.join(" ");
}

export function ReviewDesk() {
  const [queue, setQueue] = useState(startingQueue);
  // The exact version on screen. A new delivery never replaces it without the operator.
  const [viewed, setViewed] = useState<Delivery>(firstOpen);
  const [blocked, setBlocked] = useState(false);
  const [deliveryNote, setDeliveryNote] = useState("Buyers can correct or resend an order at any time.");
  const [followUps, setFollowUps] = useState<Record<string, string>>({});
  const review = useRef<HTMLElement>(null);

  const order = queue.find((o) => o.poId === viewed.poId)!;
  const current = currentVersion(order);
  const outdated = current.version !== viewed.version;
  const approved = order.approvedVersion === viewed.version;
  const viewedKey = `${viewed.poId}-${viewed.version}`;
  const recommendation = recommend(QUEUE_RULE, viewed, quote);

  function open(delivery: Delivery) {
    setViewed(delivery);
    setBlocked(false);
  }

  function openFromQueue(delivery: Delivery) {
    open(delivery);
    // In one column the order opens below the queue, out of sight.
    if (matchMedia("(max-width: 900px)").matches) review.current?.scrollIntoView();
  }

  function deliver(delivery: Delivery) {
    const next = receive(queue, delivery);
    setQueue(next);
    setDeliveryNote(
      next === queue
        ? `${delivery.poId} version ${delivery.version} was already received. Nothing changed.`
        : `${delivery.poId} version ${delivery.version} received. It is now the current version.`,
    );
  }

  function approveViewed() {
    const result = approve(queue, viewed);
    if (result.ok) setQueue(result.queue);
    else setBlocked(true);
  }

  return (
    <div className="desk">
      <header className="masthead">
        <h1>Purchase order review</h1>
        <p className="muted">
          Check each order against the approved quote. Auto-clear means an order can be approved without an operator checking it.
          Each time a buyer corrects an order, it gets a new version.
        </p>
      </header>

      <div className="bench">
        <OrderQueue queue={queue} viewedId={viewed.poId} onOpen={openFromQueue} />

        <main className="review" ref={review}>
          <div className="summary">
            <div>
              <h2>{viewed.poId}, version {viewed.version}</h2>
              <p className="verdict">
                <strong>{recommendation.eligible ? "Eligible for auto-clear." : "Needs review."}</strong> {recommendation.reason}
              </p>
              <p className="muted">
                {viewed.source} order, price confidence {viewed.priceConfidence.toFixed(2)}.
                {order.manualReview && !approved && " In manual review, so an operator must check it."}
              </p>
            </div>
            {approved ? (
              <p className="approved" role="status">Version {viewed.version} approved</p>
            ) : (
              <button type="button" className="button solid" onClick={approveViewed}>Approve version {viewed.version}</button>
            )}
          </div>

          {outdated && (
            <div className="correction" role="alert" key={blocked ? "blocked" : "arrived"}>
              <p>
                <strong>
                  {blocked
                    ? `Version ${viewed.version} was not approved. Version ${current.version} has replaced it.`
                    : approved
                      ? `Version ${current.version} was received after version ${viewed.version} was approved, so it needs its own approval.`
                      : `Version ${current.version} was received while you were reviewing version ${viewed.version}.`}
                </strong>
                <br />
                {describeChanges(viewed, current)}
              </p>
              <button type="button" className="button solid" onClick={() => open(current)}>Open version {current.version}</button>
            </div>
          )}

          <Comparison order={viewed} quote={quote} />

          {!recommendation.eligible && !approved && (
            <FollowUp
              key={viewedKey}
              order={viewed}
              outdated={outdated}
              note={followUps[viewedKey]}
              onNote={(note) => setFollowUps((all) => ({ ...all, [viewedKey]: note }))}
            />
          )}

          <section className="deliveries" aria-labelledby="deliveries-title">
            <h2 id="deliveries-title">Buyer deliveries</h2>
            <button type="button" className="button quiet" onClick={() => deliver(po009v2)}>Receive PO-009 version 2</button>
            <button type="button" className="button quiet" onClick={() => deliver(po009v1)}>Receive PO-009 version 1 again</button>
            <p role="status">{deliveryNote}</p>
          </section>
        </main>
      </div>

      <RuleLanes />
    </div>
  );
}
