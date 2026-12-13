"use client";

import { useState } from "react";
import type { Delivery } from "@/logic/types.ts";

type Draft = { state: "idle" | "writing" | "failed" } | { state: "ready"; note: string };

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

export function FollowUp({ order, outdated }: { order: Delivery; outdated: boolean }) {
  const [draft, setDraft] = useState<Draft>({ state: "idle" });

  async function write() {
    setDraft({ state: "writing" });
    try {
      setDraft({ state: "ready", note: await requestNote(order) });
    } catch {
      setDraft({ state: "failed" });
    }
  }

  return (
    <section className="follow-up" aria-label="Follow-up note">
      {draft.state === "ready" ? (
        <>
          <label htmlFor="note">Follow-up note for version {order.version}. Drafted by AI, so check it before you act.</label>
          <textarea id="note" rows={5} value={draft.note} onChange={(e) => setDraft({ state: "ready", note: e.target.value })} />
          {outdated && <p><strong>This note is out of date.</strong> It was written for version {order.version}.</p>}
        </>
      ) : (
        <div className="follow-up-actions">
          <button type="button" className="button" onClick={write} disabled={draft.state === "writing" || outdated}>
            {draft.state === "failed" ? "Try the draft again" : "Draft follow-up"}
          </button>
          <p role="status">
            {draft.state === "writing" && (
              <><span className="register working" aria-hidden="true"><i /><i /></span> Writing the note</>
            )}
            {draft.state === "failed" && "Draft unavailable. You can still review and approve this order."}
          </p>
        </div>
      )}
    </section>
  );
}
