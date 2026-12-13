import quoteData from "@data/quote.json";
import orderData from "@data/purchase-orders.json";
import correctionData from "@data/po-009-deliveries.json";
import type { Delivery, Quote } from "@/logic/types.ts";

export const quote: Quote = quoteData;

/** PO-001 to PO-008, all version 1. Also the set used to score the rules. */
export const sampleOrders = orderData as Delivery[];

export const [po009v1, po009v2] = correctionData as Delivery[];

export const allDeliveries = [...sampleOrders, po009v1, po009v2];
