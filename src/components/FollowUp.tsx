"use client";

import { useState } from "react";
import type { Delivery } from "@/logic/types.ts";

async function requestNote(order: Delivery): Promise<string> {
  const response = await fetch("/api/draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ poId: order.poId, version: order.version }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Draft request answered ${response.status}`);
  return ((await response.json()) as { note: string }).note;
}

type Props = { order: Delivery; outdated: boolean; note?: string; onNote: (note: string) => void };

/** The note lives in the parent, so it survives opening another order. */
export function FollowUp({ order, outdated, note, onNote }: Props) {
  const [request, setRequest] = useState<"idle" | "writing" | "failed">("idle");

  async function write() {
    setRequest("writing");
    try {
      onNote(await requestNote(order));
      setRequest("idle");
    } catch {
      setRequest("failed");
    }
  }

  return (
    <section className="follow-up" aria-label="Follow-up note">
      {note !== undefined ? (
        <>
          <label htmlFor="note">Follow-up note for version {order.version}. Drafted by AI, so check it before you act.</label>
          <textarea id="note" rows={5} value={note} onChange={(e) => onNote(e.target.value)} />
          {outdated && <p><strong>This note is out of date.</strong> It was written for version {order.version}.</p>}
        </>
      ) : (
        <div className="follow-up-actions">
          <button type="button" className="button" onClick={write} disabled={request === "writing" || outdated}>
            {request === "failed" ? "Try the draft again" : "Draft follow-up"}
          </button>
          <p role="status">
            {request === "writing" && (
              <><span className="register working" aria-hidden="true"><i /><i /></span> Writing the note</>
            )}
            {request === "failed" && "Draft unavailable. You can still review and approve this order."}
          </p>
        </div>
      )}
    </section>
  );
}
