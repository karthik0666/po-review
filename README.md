# Purchase order review

One screen for checking purchase orders against an approved quote before accepting them.

## Run it

```bash
npm install
cp .env.example .env.local   # add a Gemini key, used on the server only
npm run dev
```

Everything except Draft follow-up works without a key.

| Command | Checks |
|---|---|
| `npm test` | Version handling, rules, scoring, the LLM prompt and its failure cases |
| `npm run test:e2e` | The full workflow in Chrome, WCAG 2.2 AA rules, and layout from 320 to 1920 px |

## Where things are

| Path | Contents |
|---|---|
| `src/components/`, `src/app/` | Review screen |
| `src/app/api/draft/` | Server-side LLM endpoint |
| `src/logic/` | Version handling, clearance rules and evaluation. No React. |
| `data/` | Quote, deliveries, and verified outcomes in their own file |
| `docs/sdlc.md` | What went into and came out of each phase |

## Decisions

- **The second rule is "digital only", not a confidence threshold.** PO-006 was misread at 0.98 confidence. A 0.90 threshold still clears it and drops PO-007, which was correct. Digital only makes no incorrect clears on this sample, and costs two correct ones. Eight orders are too few to prove it safe.
- **Approval is tied to the version on screen.** A new delivery never replaces an open view. Approving an outdated version is refused in `src/logic/versions.ts`, not only in the UI.
- **Manual review is separate from the recommendation.** PO-009 v1 matches the quote, so the rule finds it eligible, and it is still held for an operator.
- **Verified outcomes only score the rules.** They are never passed to a rule, the queue or the LLM.
- **The draft endpoint accepts an order number and version, not text.** It reads the fields from `data/`, so a public visitor cannot use it to run other prompts. Each note is cached for an hour to protect the key's quota.
- **Two Gemini models.** On 2026-12-13 the free tier of `gemini-4-hydrogen` took 7 to 18 seconds and timed out on one of eight orders. `gemini-3.5-flash-lite` answered all eight, in under 3 seconds each, with notes of the same accuracy. It goes first and Hydrogen is the backup.
- **State is local and buyer deliveries are triggered by hand.** Use the two buttons under Buyer deliveries to send PO-009 version 2, or version 1 again. Reloading the page restores the starting queue.
