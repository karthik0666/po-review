# From brief to deployment

This is a record of how the app was built: what each phase started with, what came out of it, and what that changed. It was last updated on 2026-12-13.

| Phase | Started with | Ended with |
|---|---|---|
| 1. Requirements | The brief and nine sample orders | Eight requirements and a few assumptions |
| 2. Analysis | Sample orders and verified outcomes | Scores for three rules, and a choice |
| 3. System design | Requirements and the chosen rule | Data model, functions and one API endpoint |
| 4. UI design | The operator's workflow | Three clickable designs, one picked |
| 5. Build | The design and data model | The app |
| 6. Test | The requirements and a running app | Automated tests and a list of fixed bugs |
| 7. Deploy | A tested commit and a Gemini key | A public URL on the same commit as `main` |
| 8. Operate | Not started | See the end of this page |

## 1. Requirements

The user is an operator at a distributor. They want to accept good orders quickly and catch the bad ones.

| | The app has to | How it's checked |
|---|---|---|
| R1 | Compare SKU, quantity and unit price with the quote, and show the version, recommendation and reason | Browser test |
| R2 | Refuse approval of an old version, show what changed, and open the new one | Logic and browser tests with PO-009 |
| R3 | Ignore a delivery it already has, and keep one row per order | Logic and browser tests with PO-009 |
| R4 | Score two rules, for all orders and for scans, with N/A when there is nothing to divide by | Logic and browser tests |
| R5 | Use verified outcomes for scoring and nothing else | Logic and prompt tests with PO-006 |
| R6 | Use the chosen rule in the queue and name it on screen | Browser test |
| R7 | Draft an editable note on the server, and for a low-confidence scan, say to check the original first | Prompt tests, plus live drafts for the eight orders that need review |
| R8 | Say so when a draft fails, and keep the review working | Browser test |

Assumptions: each order has one line, all orders share one quote, state can live in the browser, and nobody signs in.

## 2. Analysis

Three rules were scored against the eight verified orders. The last two columns count scans only.

| Rule | Auto-clears / total | Incorrect clears / auto-clears | Scans: auto-clears / total | Scans: incorrect clears / auto-clears |
|---|---|---|---|---|
| Exact match | 4/8 | 1/4 | 3/4 | 1/3 |
| Exact match, confidence 0.90 or more | 3/8 | 1/3 | 2/4 | 1/2 |
| Exact match, digital only | 1/8 | 0/1 | 0/4 | N/A |

The middle row settled it. Confidence looks like the natural filter, but PO-006 is wrong at 0.98 and PO-007 is right at 0.62. Adding the limit loses a good order and keeps the bad one. Digital only clears fewer orders, and none of them wrongly, so that's the rule in the queue.

## 3. System design

There are four kinds of data. A **quote** has a SKU, quantity and unit price. A **delivery** is one version of an order as it arrived, with its source and price confidence. An **order** groups its deliveries and remembers whether it is in manual review and which version was approved. A **verified outcome** says Clear or Review, and is stored apart from the orders.

Four functions do the work, and none of them know about React:

- `receive` adds a delivery to the queue. If that version is already there, the queue comes back unchanged.
- `approve` takes the version on screen. If a newer one exists, it refuses and lists the changes.
- `recommend` applies a rule to an order and gives a reason.
- `evaluate` scores a rule against the verified outcomes.

The only endpoint is `POST /api/draft`, called with something like `{ "poId": "PO-008", "version": 1 }`. It answers:

| Status | When |
|---|---|
| 200 | The note is ready, as `{ "note": "Check: ... Next: ..." }` |
| 404 | There is no such order or version |
| 409 | The order doesn't need review, so there is nothing to follow up |
| 503 | Gemini failed, took too long or returned half a note, or the key is missing |

An approval belongs to one version. If an approved order is corrected later, it has to be approved again.

## 4. UI design

An operator opens an order with one question: does this match the quote, and if not, where?

The design answers that with two colours. The order is printed in blue and the quote in orange, on top of each other. When they're the same they land as one dark value. When they differ they move apart, with a line between them and a label under each.

Two other designs were tried. One looked like paper slips, and most of it was decoration. The other sorted every order into lanes, which would get unwieldy with a long queue. The lanes turned out to be a good way to compare the rules, so they stayed for that.

## 5. Build

The logic came first, then the endpoint, then the screen. That order meant the version and rule handling were already tested before there was anything to click.

## 6. Test

These were found by tests or by looking at the screen, and fixed:

- At 1024 px, two long prices ran into each other and could be misread.
- The first Gemini model timed out so often on the free tier that drafts mostly failed.
- At 320 px the page scrolled sideways.
- On a phone, opening an order seemed to do nothing, because it opened below the queue.
- Buyer deliveries was off the bottom of a laptop screen, so the correction flow was easy to miss. The type is now smaller, and a test checks that a whole review fits.
- The same thing had different names in different places, such as "agrees" and "match". Each idea now has one name.
- The rule comparison at the bottom showed numbers without saying what they were for. It now opens with the reason for the rule, and the queue links to it.
- An edited follow-up note disappeared when you opened another order. It is now kept until the page is reloaded.
- Gemini's free tier sometimes hung for over 12 seconds, twice in a row, and the draft failed. A slow request now starts a second one instead of waiting.

## 7. Deploy

Before calling it done: the tests pass against the live URL, the page opens without signing in, real drafts come back, and the live commit is the same as `main`.

## 8. What a real system would still need

- **A database.** Orders live in the browser today. Approval would also need the version check repeated on the server.
- **Sign-in**, so there is a record of who approved what.
- **Real deliveries** by email or EDI. Right now you trigger them with a button.
- **More verified orders.** Eight is too few, and the rules should be scored again before changing which one is in use.
- **The original scan on screen**, next to the values read from it.
