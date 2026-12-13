import { FIELD_NAMES, formatField } from "@/logic/rules.ts";
import type { Quote } from "@/logic/types.ts";
import { FIELDS } from "@/logic/versions.ts";

/**
 * Order and quote are printed over each other in two inks. Equal values land in register
 * and read as one dark value. Different values separate into two labelled columns.
 */
export function Comparison({ order, quote }: { order: Quote; quote: Quote }) {
  return (
    <dl className="comparison">
      {FIELDS.map((field) => {
        const ordered = formatField(field, order[field]);
        const quoted = formatField(field, quote[field]);
        const matches = ordered === quoted;
        return (
          <div key={field} data-matches={matches}>
            <dt>{FIELD_NAMES[field]}</dt>
            <dd>
              <span className="sr-only">Order {ordered}, quote {quoted}.</span>
              <span className="plates" aria-hidden="true">
                <span className="plate plate-order">{ordered}</span>
                <span className="plate plate-quote">{quoted}</span>
                <small>{matches ? "Order and quote" : "Order"}</small>
                {!matches && <small className="quote-label">Quote</small>}
              </span>
              <span className="match">{matches ? "Matches" : "Differs"}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
