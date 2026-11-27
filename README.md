# mockcard-nextjs-demo

A Next.js App Router app with a **deliberately broken Stripe webhook route**, and the tests that show
how MockCard catches the bug: **two orders created for one payment** when the same webhook arrives twice
at the same moment. The tests call the route handlers directly, so no server is needed.

Author: Arixeva Labs <hello@arixevalabs.com> · [mockcard.io](https://www.mockcard.io) · MIT

## The bug

[`app/api/webhooks/stripe/broken/route.ts`](app/api/webhooks/stripe/broken/route.ts) verifies the
signature with Stripe's own library and looks idempotent. The shared [`applyEvent`](lib/orders.ts)
checks for an existing order before creating one:

```ts
const order = db.prepare("SELECT id FROM orders WHERE payment_intent_id = ?").get(intent.id);
await sleep(latencyMs);      // a call to the gateway, a stock reservation, a customer lookup
if (order) { /* update it */ return; }
db.prepare("INSERT INTO orders …").run(…);
```

One delivery at a time, that's correct: a second delivery finds the order and only updates it. But
gateways do send the same event twice, and sometimes concurrently (retries after a slow answer,
at-least-once delivery during incidents). Two copies arriving together both find no order during the
`await`, and both create one. Both answer `200`, so logs and uptime checks look perfect. The customer
gets two shipments, two emails, or two credits.

## The fix

[`app/api/webhooks/stripe/fixed/route.ts`](app/api/webhooks/stripe/fixed/route.ts) claims the event ID
in `processed_webhook_events` (primary key) before doing any work ([`lib/stripe-webhook.ts`](lib/stripe-webhook.ts)):

```ts
const claimed = db.prepare("INSERT OR IGNORE INTO processed_webhook_events (event_id) VALUES (?)").run(event.id);
if (claimed.changes === 0) return Response.json({ received: true, duplicate: true });
```

Only one copy can insert the row; the other is acknowledged and skipped. If processing fails, the claim
is released so Stripe's retry is processed normally. On Postgres, use
`INSERT … ON CONFLICT DO NOTHING RETURNING`, and also make `orders.payment_intent_id` unique.

## Run it

Requires **Node 22.13 or newer** (it uses the built-in `node:sqlite`, so there's no database to set up).

```sh
npm install
npm test
```

| Test | What it shows |
|---|---|
| `sequential-duplicate` | The test most teams write: send the webhook twice, one after the other. It **passes** against the broken route. This is why the bug ships. |
| `concurrent-duplicate` | MockCard's `duplicate` scenario replayed offline: the same signed event twice, **sent concurrently** by the SDK's `deliverAll` straight into the route handler with `inProcess()`. Both copies get `200`, and the broken route creates **two orders**. The fixed route creates one, every time. |
| `production-probe` | `withProbeGuard` acknowledges a signed MockCard production probe and skips it (no order); a forged one is rejected. |
| `mockcard-chaos` | A real MockCard chaos run (skipped until configured, see below). |

`npm run dev` serves the app on http://localhost:3000 if you want to send webhooks to it yourself.

## Run it with MockCard

1. In the [MockCard dashboard](https://www.mockcard.io/dashboard) (Pro or Agency), create a project
   with the **Stripe** format, and store `whsec_mockcard_demo_test_secret` as its test-mode webhook
   secret (or use your own and set `STRIPE_WEBHOOK_SECRET` to match). MockCard then signs every event
   with a real `Stripe-Signature`, so the route's unchanged signature check runs too.
2. Create a **CI key**. Copy `.env.example` to `.env` and set `MOCKCARD_API_KEY` and `MOCKCARD_PROJECT_ID`.
3. Run the tests:

```sh
npm test                                   # fixed route: passes
MOCKCARD_DEMO_ROUTE=broken npm test        # broken route: the chaos run fails
```

MockCard plans the run and signs the events, the SDK delivers them into the route handler in-process,
runs the outcome assertion (`one order for one payment`) against this database, and reports back. The
run is scored and stored in your MockCard run history. Against the broken route it fails with:

```
Expected MockCard run run_… to pass, but it failed (score …/100)
  ✗ duplicate · one order for one payment: Found 2 orders for payment pi_mock_…
```

Status codes alone can't see this bug: both copies answer `200`. Catching it takes the outcome
assertion, which needs your database, so it runs in your test suite.

The workflow in [`.github/workflows/payment-chaos.yml`](.github/workflows/payment-chaos.yml) runs all
of this on every push.

## Production

Both routes are wrapped in `withProbeGuard` from [`@mockcard/nextjs`](https://www.npmjs.com/package/@mockcard/nextjs):
a MockCard production monitor sends a signed probe that is answered with `MockCard-Probe-Ack: skipped`
before your handler runs, so no order is ever touched. Set `MOCKCARD_PROBE_SECRET` to the project's
probe secret.

## Files

| File | Purpose |
|---|---|
| `app/api/webhooks/stripe/broken/route.ts` | The broken route |
| `app/api/webhooks/stripe/fixed/route.ts` | The fixed route |
| `lib/stripe-webhook.ts` | Signature check and duplicate handling (shared) |
| `lib/orders.ts` | Applies payment events to orders (shared) |
| `lib/db.ts` | `orders` and `processed_webhook_events` (built-in SQLite) |
| `test/support/stripe-events.ts` | Stripe-signed events and the `duplicate` delivery plan |

Plain Node or Express? See [mockcard-node-demo](https://github.com/arixevalabs/mockcard-node-demo).
PHP? See [mockcard-laravel-demo](https://github.com/arixevalabs/mockcard-laravel-demo).
