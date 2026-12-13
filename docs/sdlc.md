# SDLC: inputs and outputs by phase

Each phase uses the output of the one before it. Status is as of 2026-12-13.

| Phase | Inputs | Outputs | Status |
|---|---|---|---|
| 1. Requirements | Assignment brief, nine sample orders | Requirement list, traps and assumptions | Done |
| 2. Analysis | Sample orders, verified outcomes | Scores for three candidate rules, rule decision | Done |
| 3. System design | Requirements, rule decision | Data model, module boundaries, API contract, failure states | Done |
| 4. UI design | Workflow, data model | Three clickable directions, one chosen | Done |
| 5. Build | Design, data model, API contract | Working app in `src/`, fixtures in `data/` | Done |
| 6. Test | Requirements, running app | Unit and browser tests, list of bugs fixed | Done |
| 7. Deploy | Tested commit, Gemini key, Vercel project | Public URL running the same commit as the default branch | To do |
| 8. Operate | Logs, operator feedback, new verified outcomes | Rule changes backed by data | After release |

## 1. Requirements

**Actor:** an operator at a distributor. **Goal:** accept correct orders and stop wrong ones.

| ID | Requirement | Checked by |
|---|---|---|
| R1 | Compare SKU, quantity and extracted unit price with the quote. Show version, recommendation and reason. | Browser test: reviews an order |
| R2 | Block approval of an outdated version, show what changed, open the new one. | Logic and browser tests: PO-009 |
| R3 | Receiving the same version twice changes nothing. One row per order. | Logic and browser tests: PO-009 |
| R4 | Score two rules, overall and for scans. Show N/A for a zero denominator. | Logic test: scores. Browser test: compares rules |
| R5 | Use verified outcomes only for scoring. | Logic and prompt tests: PO-006 |
| R6 | Use the chosen rule in the queue and name it on screen. | Browser test: reviews an order |
| R7 | Draft an editable note with an LLM on the server. A low-confidence scan says to check the original first. | Prompt tests, and live drafts for all eight orders that need review |
| R8 | If the LLM fails, say so and keep the review usable. | Browser test: draft fails |

**Assumptions:** one line item per order, one shared quote, state held in the browser, no sign-in.

## 2. Analysis

| Rule | Auto-clears | Incorrect | Scan auto-clears | Scan incorrect |
|---|---|---|---|---|
| Exact match | 4/8 | 1/4 | 3/4 | 1/3 |
| Exact match, confidence 0.90 or more | 3/8 | 1/3 | 2/4 | 1/2 |
| Exact match, digital only (chosen) | 1/8 | 0/1 | 0/4 | N/A |

**Finding:** confidence does not separate good scans from bad ones. PO-006 is wrong at 0.98 and PO-007 is right at 0.62.

## 3. System design

**Data model**

| Entity | Fields |
|---|---|
| Quote | SKU, quantity, unit price |
| Delivery | Order number, version, source, SKU, quantity, unit price, price confidence |
| Order | Order number, versions received, held for manual review, approved version |
| Verified outcome | Order number, Clear or Review. Stored apart from orders. |

**Functions**

| Function | Input | Output |
|---|---|---|
| `receive` | Queue, delivery | Queue. Unchanged if that version was already received. |
| `approve` | Queue, version on screen | Updated queue, or a refusal with the current version and the changes |
| `recommend` | Rule, order, quote | Eligible or not, and the reason |
| `evaluate` | Rule, orders, quote, verified outcomes | Counts for all orders and for scans |

**API: `POST /api/draft`**

| | |
|---|---|
| Input | `{ "poId": "PO-008", "version": 1 }` |
| 200 | `{ "note": "Check: ... Next: ..." }` |
| 404 | Unknown order or version |
| 409 | The order does not need review |
| 503 | Provider error, timeout, incomplete note or missing key |

**Order states:** needs review or eligible, then approved. A new version returns an approved order to review, because approval belongs to one version.

## 4. UI design

- **Input:** the operator's main question is "does this order match the quote, and where not?"
- **Output:** order in blue and quote in orange, printed over each other. Equal values overlap into one dark value. Different values separate.
- **Rejected:** a paper-slip design, which was mostly decoration, and a lanes-only design, which does not suit a long queue. The lanes were kept for the rule comparison.

## 5. Build

Logic first, then the endpoint, then the screen. Logic has no dependency on React, so the same functions serve the UI, the endpoint and the tests.

## 6. Test

Bugs found by tests and visual checks, and fixed before release:

| Bug | Effect on the operator |
|---|---|
| Two long prices collided at 1024 px | A price could be misread |
| The first LLM model often timed out on the free tier | Draft follow-up mostly failed |
| Page scrolled sideways at 320 px | Hard to use on a small phone |
| On a phone, an opened order stayed below the queue | Looked as if nothing happened |

## 7. Deploy

Release checks: tests pass against the live URL, the page opens signed out, drafts work for PO-007 and PO-008, and the deployed commit equals the default branch.

## 8. Operate: what a real system would add

| Gap today | Needed for production |
|---|---|
| State lives in the browser | Database, with the version check repeated on the server at approval |
| No sign-in | Operator accounts and an approval history |
| Deliveries are triggered by hand | Intake from email or EDI, keyed by order number and version |
| Eight verified orders | More outcomes, with rules re-scored before any change |
| Original scan is not shown | Document viewer beside the extracted fields |
