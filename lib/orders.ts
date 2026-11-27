/**
 * Applies a Stripe payment event to the orders table. Shared by both webhook handlers: the only
 * difference between broken and fixed is whether duplicate deliveries are filtered out first.
 *
 * markPaid() reads, then awaits a "gateway call", then writes. One delivery at a time it is correct (a
 * second delivery finds the order and just updates it), which is why ordinary tests pass. Two copies
 * arriving at the same moment both read "no order" during the await, and both create one.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import type { DatabaseSync } from "node:sqlite";
import type Stripe from "stripe";

/**
 * Waits.
 *
 * @param ms - Milliseconds.
 * @returns Resolves after the wait.
 */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Applies the event.
 *
 * @param db - The database.
 * @param event - A verified Stripe event.
 * @param latencyMs - How long the simulated gateway call takes (the race window).
 * @returns Resolves once the order is updated.
 */
export async function applyEvent(db: DatabaseSync, event: Stripe.Event, latencyMs: number): Promise<void> {
  const statuses: Partial<Record<Stripe.Event["type"], string>> = {
    "payment_intent.payment_failed": "failed",
    "payment_intent.requires_action": "pending",
    "payment_intent.canceled": "cancelled",
  };
  if (event.type === "payment_intent.succeeded") return markPaid(db, event.data.object, latencyMs);
  const status = statuses[event.type];
  if (status) setStatus(db, event.data.object as Stripe.PaymentIntent, status);
  // acknowledge event types we don't use
}

/**
 * Marks the order paid, creating it if this is the first event for the payment.
 *
 * @param db - The database.
 * @param intent - The payment intent from the event.
 * @param latencyMs - The simulated gateway call.
 * @returns Resolves once written.
 */
async function markPaid(db: DatabaseSync, intent: Stripe.PaymentIntent, latencyMs: number): Promise<void> {
  const order = db.prepare("SELECT id FROM orders WHERE payment_intent_id = ?").get(intent.id);

  // Real handlers often call out here (receipt details, customer lookup, stock reservation).
  // The pause is the window in which a concurrent duplicate also finds no order.
  await sleep(latencyMs);

  if (order) {
    db.prepare("UPDATE orders SET status = 'paid' WHERE payment_intent_id = ?").run(intent.id);
    return;
  }
  db.prepare("INSERT INTO orders (payment_intent_id, amount, currency, status) VALUES (?, ?, ?, 'paid')").run(intent.id, intent.amount, intent.currency);
}

/**
 * Sets the status of the payment's order, creating it when needed.
 *
 * @param db - The database.
 * @param intent - The payment intent from the event.
 * @param status - The new status.
 * @returns Nothing.
 */
function setStatus(db: DatabaseSync, intent: Stripe.PaymentIntent, status: string): void {
  const updated = db.prepare("UPDATE orders SET status = ? WHERE payment_intent_id = ?").run(status, intent.id);
  if (Number(updated.changes) === 0) {
    db.prepare("INSERT INTO orders (payment_intent_id, amount, currency, status) VALUES (?, ?, ?, ?)").run(intent.id, intent.amount, intent.currency, status);
  }
}
