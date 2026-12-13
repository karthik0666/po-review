import type { Delivery, Field, FieldDifference, Quote } from "./types.ts";

export type Order = {
  poId: string;
  /** Every distinct version received, oldest first. The last one is current. */
  versions: Delivery[];
  /** Held for an operator, whatever the rule recommends. */
  manualReview: boolean;
  approvedVersion: number | null;
};

export type Queue = Order[];

export const FIELDS: Field[] = ["sku", "quantity", "unitPrice"];

export const currentVersion = (order: Order): Delivery => order.versions[order.versions.length - 1];

export function differences(from: Quote, to: Quote): FieldDifference[] {
  return FIELDS.filter((field) => from[field] !== to[field]).map((field) => ({
    field,
    from: from[field],
    to: to[field],
  }));
}

/** Adds a delivery. A version already received changes nothing, so replays are safe. */
export function receive(queue: Queue, delivery: Delivery, manualReview = false): Queue {
  const order = queue.find((o) => o.poId === delivery.poId);
  if (!order) {
    return [...queue, { poId: delivery.poId, versions: [delivery], manualReview, approvedVersion: null }];
  }
  if (order.versions.some((v) => v.version === delivery.version)) return queue;
  const versions = [...order.versions, delivery].sort((a, b) => a.version - b.version);
  return queue.map((o) => (o === order ? { ...order, versions } : o));
}

export type Approval =
  | { ok: true; queue: Queue }
  | { ok: false; currentVersion: number; changes: FieldDifference[] };

/** Approves the version the operator was looking at, and only if it is still current. */
export function approve(queue: Queue, viewed: Delivery): Approval {
  const order = queue.find((o) => o.poId === viewed.poId);
  if (!order) throw new Error(`Unknown purchase order ${viewed.poId}`);
  const current = currentVersion(order);
  if (current.version !== viewed.version) {
    return { ok: false, currentVersion: current.version, changes: differences(viewed, current) };
  }
  return {
    ok: true,
    queue: queue.map((o) => (o === order ? { ...order, approvedVersion: viewed.version } : o)),
  };
}
