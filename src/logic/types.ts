export type Field = "sku" | "quantity" | "unitPrice";

export type Quote = { sku: string; quantity: number; unitPrice: number };

/** One received version of a purchase order, as extracted. */
export type Delivery = Quote & {
  poId: string;
  version: number;
  source: "Digital" | "Scan";
  priceConfidence: number;
};

export type FieldDifference = { field: Field; from: string | number; to: string | number };
