/**
 * The Stripe webhook handling shared by both routes. They differ only in duplicate handling:
 *
 *  - broken: verifies the signature and applies the event. It looks idempotent (it checks for an
 *    existing order first), but two concurrent copies of one event create two orders.
 *  - fixed: claims the event ID in processed_webhook_events (primary key) before doing any work. Only
 *    one copy can claim it; the other is acknowledged and skipped. If processing fails, the claim is
 *    released so Stripe's retry is processed normally.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import Stripe from "stripe";
import { getDb } from "./db";
import { applyEvent } from "./orders";

// Only the webhook helpers are used, so no API key is needed.
const stripe = new Stripe("sk_test_signature_checks_only");

/**
 * Verifies the Stripe-Signature header with Stripe's own library.
 *
 * @param body - The raw request body.
 * @param signature - The Stripe-Signature header.
 * @returns The verified event, or null when the signature is missing or wrong.
 */
async function verifyStripe(body: string, signature: string | null): Promise<Stripe.Event | null> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "whsec_mockcard_demo_test_secret";
  try {
    return await stripe.webhooks.constructEventAsync(body, signature ?? "", secret);
  } catch {
    return null;
  }
}

/**
 * Handles a Stripe webhook request.
 *
 * @param req - The webhook request.
 * @param options.dedupe - Claim the event ID first (the fix). False reproduces the bug.
 * @returns 200 when processed (or skipped as a duplicate), 400 for an invalid signature.
 */
export async function handleStripeWebhook(req: Request, { dedupe }: { dedupe: boolean }): Promise<Response> {
  const event = await verifyStripe(await req.text(), req.headers.get("stripe-signature"));
  if (!event) return Response.json({ error: "invalid signature" }, { status: 400 });

  const db = getDb();
  const latencyMs = Number(process.env.DEMO_GATEWAY_LATENCY_MS ?? 50);
  if (!dedupe) {
    await applyEvent(db, event, latencyMs);
    return Response.json({ received: true });
  }

  const claimed = db.prepare("INSERT OR IGNORE INTO processed_webhook_events (event_id) VALUES (?)").run(event.id);
  if (Number(claimed.changes) === 0) return Response.json({ received: true, duplicate: true }); // another copy claimed it
  try {
    await applyEvent(db, event, latencyMs);
  } catch (error) {
    db.prepare("DELETE FROM processed_webhook_events WHERE event_id = ?").run(event.id); // let the retry through
    throw error;
  }
  return Response.json({ received: true, duplicate: false });
}
