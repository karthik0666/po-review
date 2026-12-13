import type { KeyboardEvent } from "react";
import { quote } from "@/fixtures.ts";
import { QUEUE_RULE, recommend, RULES } from "@/logic/rules.ts";
import type { Delivery } from "@/logic/types.ts";
import { currentVersion, differences, type Order, type Queue } from "@/logic/versions.ts";

function status(order: Order) {
  const current = currentVersion(order);
  if (order.approvedVersion === current.version) return "Approved";
  if (order.manualReview) return "In manual review";
  return recommend(QUEUE_RULE, current, quote).eligible ? "Eligible for auto-clear" : "Needs review";
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const item = (event.target as HTMLElement).closest("li");
  const next = event.key === "ArrowDown" ? item?.nextElementSibling : item?.previousElementSibling;
  if (!next) return;
  event.preventDefault();
  next.querySelector("button")?.focus();
}

type Props = { queue: Queue; viewedId: string; onOpen: (delivery: Delivery) => void };

export function OrderQueue({ queue, viewedId, onOpen }: Props) {
  return (
    <nav aria-labelledby="queue-title" onKeyDown={moveFocus}>
      <h2 id="queue-title">Queue</h2>
      <p className="muted">Rule in use: <strong className="nowrap">{RULES[QUEUE_RULE].name}</strong> <a href="#why-this-rule">Why this rule?</a></p>
      <p className="queue-key muted">
        <span className="register" data-matches="true" aria-hidden="true"><i /><i /></span> Matches quote
        <span className="register" data-matches="false" aria-hidden="true"><i /><i /></span> Differs
      </p>
      <ul className="queue">
        {queue.map((order) => {
          const current = currentVersion(order);
          const matches = differences(quote, current).length === 0;
          return (
            <li key={order.poId}>
              <button type="button" aria-current={order.poId === viewedId || undefined} onClick={() => onOpen(current)}>
                <span className="register" data-matches={matches} aria-hidden="true"><i /><i /></span>
                <span>
                  <strong>{order.poId}</strong> <span className="muted">v{current.version}, {current.source.toLowerCase()}</span>
                  <br />
                  <span className="muted">{status(order)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
