/**
 * Builds Stripe-format payment events signed with the test webhook secret, the same bytes and headers
 * MockCard sends when the project stores that secret. Used by the tests that run without a MockCard
 * account.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { randomBytes } from "node:crypto";
import type { PlannedDelivery } from "@mockcard/nextjs";
import Stripe from "stripe";

export const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_mockcard_demo_test_secret";

const stripe = new Stripe("sk_test_signature_checks_only");

/**
 * A payment_intent.succeeded event body.
 *
 * @param paymentIntentId - The payment intent ID.
 * @param amount - Amount in the smallest currency unit.
 * @returns The JSON body.
 */
export function succeeded(paymentIntentId: string, amount = 4999): string {
  return JSON.stringify({
    id: `evt_mock_${randomBytes(8).toString("hex")}`,
    object: "event",
    type: "payment_intent.succeeded",
    created: Math.floor(Date.now() / 1000),
    data: { object: { id: paymentIntentId, object: "payment_intent", amount, currency: "usd", status: "succeeded" } },
  });
}

/**
 * The Stripe-Signature header for a body, made with Stripe's own test helper.
 *
 * @param body - The exact JSON body.
 * @param secret - The webhook secret.
 * @returns "t=<timestamp>,v1=<hmac>".
 */
export function signature(body: string, secret = WEBHOOK_SECRET): string {
  return stripe.webhooks.generateTestHeaderString({ payload: body, secret });
}

/**
 * What MockCard plans for the `duplicate` scenario: the same signed event twice, due at the same
 * moment, so the SDK's runner sends both copies concurrently.
 *
 * @param body - The event body.
 * @returns Two planned deliveries in the shape deliverAll() takes.
 */
export function duplicateDeliveries(body: string): PlannedDelivery[] {
  const delivery = (id: string): PlannedDelivery => ({
    id,
    scenario: "duplicate",
    at_ms: 0,
    group: "duplicate",
    event_type: "payment_intent.succeeded",
    probe: false,
    body,
    headers: { "Stripe-Signature": signature(body) },
  });
  return [delivery("dlv_1"), delivery("dlv_2")];
}
