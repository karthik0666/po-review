# Purchase order review

A distributor gets a purchase order and has to check it against the quote they approved. This app puts both on one screen, says whether they match, and stops you from approving an order the buyer has since corrected.

Live app: https://po-review-xi.vercel.app

## Running it

```bash
npm install
cp .env.example .env.local   # put your Gemini key in here
npm run dev
```

You can skip the key if you only want to look around. Everything works without it except Draft follow-up, which will tell you the draft is unavailable.

There are two sets of tests. `npm test` covers the logic: versions, rules, scoring, and what gets sent to the LLM. `npm run test:e2e` opens Chrome and goes through the whole workflow, checks accessibility (WCAG 2.2 AA), and makes sure nothing is cut off between 320 and 1920 px wide.

## What "auto-clear" means

An order is eligible for auto-clear when the rule thinks it can be approved without an operator checking it. Anything else needs review. The app only recommends. It never approves an order by itself.

## Trying the correction flow

1. Open PO-009. It starts on version 1, in manual review.
2. Under Buyer deliveries, click **Receive PO-009 version 2**. Your screen stays on version 1 and tells you a newer one came in.
3. Click **Approve version 1**. It's refused, and you see that the quantity went from 10 to 12.
4. Open version 2, then click **Receive PO-009 version 1 again**. Nothing changes: there is still one PO-009 and version 2 is still current.

Everything is kept in the browser, so reloading the page puts the queue back to the start.

## Why it works this way

**The second rule only clears digital orders.** A confidence limit was the obvious choice, but the data argues against it. PO-006 was misread at 0.98 confidence, and PO-007 was read correctly at 0.62. A limit of 0.90 would let the bad one through and hold back the good one. Clearing only digital orders gives no incorrect clears here, but PO-005 and PO-007 now need a person even though they were fine. Eight orders can't prove a rule is safe, so treat this as a starting point.

**You approve the version you're looking at.** If a newer version comes in, the approval is refused. That check is in `src/logic/versions.ts`, so it doesn't depend on a button being hidden.

**Manual review and the rule are separate things.** PO-009 version 1 matches the quote, so the rule calls it eligible. It is still in manual review, and the screen shows both.

**Verified outcomes are only used for scoring.** They sit in their own file, and the rules, the queue and the LLM never see them.

**The draft endpoint takes an order number and a version, nothing else.** The app is public, and this way nobody can use the key to run their own prompts. Notes are cached for an hour, which saves quota.

**There are two Gemini models.** On the free tier, `gemini-4-hydrogen` was slow (7 to 18 seconds) and timed out on one order in eight. `gemini-3.5-flash-lite` answered all eight in under 3 seconds each, and its notes were just as accurate. So Flash-Lite goes first. Both can stall at random on the free tier, so if there is no answer in 4 seconds the other model is asked too, and whichever note arrives first is used.

## Finding your way around

| Path | What's there |
|---|---|
| `src/app/`, `src/components/` | The review screen |
| `src/app/api/draft/` | The server-side LLM endpoint |
| `src/logic/` | Version handling, clearance rules and evaluation |
| `data/` | The quote, the orders and the verified outcomes |
| `tests/` | Browser tests |
| `docs/sdlc.md` | How the project went from brief to deployment |
