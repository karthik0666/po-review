import { formatField, isLowConfidenceScan } from "../../../logic/rules.ts";
import type { Delivery, Quote } from "../../../logic/types.ts";

const TIMEOUT_MS = 20_000;

const INSTRUCTIONS = `You write short internal notes for an operator at a distributor who is checking a purchase order against an approved quote.
Write to the operator, not to the buyer. Use plain text, at most 80 words, in exactly two short paragraphs.
Start the first with "Check:" and say what to check. Start the second with "Next:" and say what to do next.
Use only the facts given. Do not guess the cause of a difference, and do not invent names, dates, prices or policies.
If the order is a scan, the values were extracted by software and may be misread, so tell the operator to compare them with the original document.`;

const LOW_CONFIDENCE_INSTRUCTION = `This is a low-confidence scan. Tell the operator to check the original document before contacting the buyer.`;

export function buildPrompt(order: Delivery, quote: Quote, reason: string) {
  const lines = [
    `Purchase order ${order.poId}, version ${order.version}`,
    `Source: ${order.source}`,
    `Order SKU: ${order.sku}. Quote SKU: ${quote.sku}`,
    `Order quantity: ${order.quantity}. Quote quantity: ${quote.quantity}`,
    `Order unit price (extracted): ${formatField("unitPrice", order.unitPrice)}. Quote unit price: ${formatField("unitPrice", quote.unitPrice)}`,
    `Price confidence: ${order.priceConfidence.toFixed(2)}`,
    `Why it needs review: ${reason}`,
  ];
  if (isLowConfidenceScan(order)) lines.push(LOW_CONFIDENCE_INSTRUCTION);
  return lines.join("\n");
}

type GeminiResponse = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

/** Returns the note, or throws. The caller turns any error into "draft unavailable". */
export async function writeNote(order: Delivery, quote: Quote, reason: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const model = process.env.GEMINI_MODEL || "gemini-4-hydrogen";

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
        contents: [{ role: "user", parts: [{ text: buildPrompt(order, quote, reason) }] }],
        generationConfig: { thinkingConfig: { thinkingLevel: "low" } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!response.ok) throw new Error(`Gemini answered ${response.status}`);

  const candidate = ((await response.json()) as GeminiResponse).candidates?.[0];
  const note = candidate?.content?.parts
    ?.filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!note || candidate?.finishReason !== "STOP") throw new Error("Gemini returned no complete note");
  if (isLowConfidenceScan(order) && !/original/i.test(note)) {
    throw new Error("Note for a low-confidence scan does not mention the original");
  }
  return note;
}
