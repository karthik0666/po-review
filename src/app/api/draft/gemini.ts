import { setTimeout as wait } from "node:timers/promises";
import { formatField, isLowConfidenceScan } from "../../../logic/rules.ts";
import type { Delivery, Quote } from "../../../logic/types.ts";

// Free-tier models stall at random, and asking again is usually faster than waiting.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const BACKUP_MODEL = "gemini-4-hydrogen";
const SLOW_MS = 4_000;
// The last of three requests starts after 8 s, so this keeps the total under the route's 30 s.
const TIMEOUT_MS = 15_000;

const INSTRUCTIONS = `You write short internal notes for an operator at a distributor who is checking a purchase order against an approved quote.
Write to the operator, not to the buyer. Use plain text, at most 80 words, in exactly two short paragraphs.
Start the first with "Check:" and say what to check. Start the second with "Next:" and say what to do next.
Use only the facts given. Do not guess the cause of a difference, and do not invent names, dates, prices or policies.`;

const SCAN_GUIDANCE = `This is a scan, so software extracted the values and may have misread them. The check is to compare them with the original document. The next step depends on what the original says: approve if it matches the quote, or contact the buyer if it does not.`;

const DIGITAL_GUIDANCE = `This is a digital order, so the difference is in the order itself and is not a reading error. The check is the field that differs, with both values. The next step is to contact the buyer to confirm which value is right, and to hold the order until a corrected order or an updated quote arrives.`;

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
    order.source === "Scan" ? SCAN_GUIDANCE : DIGITAL_GUIDANCE,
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
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  return firstNote([model, BACKUP_MODEL, model], (m) => askModel(m, key, order, quote, reason));
}

/** Asks the next model when one fails or is slow. The first note to arrive wins. */
async function firstNote([model, ...rest]: string[], ask: (model: string) => Promise<string>): Promise<string> {
  const asked = ask(model);
  if (rest.length === 0) return asked;
  const problem = await Promise.race([
    asked.then(() => null, (error) => (error instanceof Error ? error.message : String(error))),
    wait(SLOW_MS, `no answer in ${SLOW_MS} ms`, { ref: false }),
  ]);
  if (problem === null) return asked;
  console.warn(`${model}: ${problem}. Asking ${rest[0]}.`);
  const next = firstNote(rest, ask);
  return Promise.any([asked, next]).catch(() => next);
}

async function askModel(model: string, key: string, order: Delivery, quote: Quote, reason: string) {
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
