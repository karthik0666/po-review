import { FIELD_NAMES, formatField } from "@/logic/rules.ts";
import type { Quote } from "@/logic/types.ts";
import { FIELDS } from "@/logic/versions.ts";

/**
 * Order and quote are printed over each other in two inks. Equal values land in register
 * and read as one dark value. Different values separate, so both stay readable.
 */
export function Comparison({ order, quote }: { order: Quote; quote: Quote }) {
  return (
    <dl className="comparison">
      {FIELDS.map((field) => {
        const ordered = formatField(field, order[field]);
        const quoted = formatField(field, quote[field]);
        const agrees = ordered === quoted;
        return (
          <div key={field} data-agrees={agrees}>
            <dt>{FIELD_NAMES[field]}</dt>
            <dd>
              <span className="sr-only">Order {ordered}, quote {quoted}.</span>
              <span className="plates" aria-hidden="true">
                <span className="plate plate-order">{ordered}</span>
                <span className="plate plate-quote">{quoted}</span>
              </span>
              <span className="match">{agrees ? "Agrees" : "Differs"}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
