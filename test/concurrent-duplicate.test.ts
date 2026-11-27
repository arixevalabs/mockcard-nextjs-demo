/**
 * Replays MockCard's `duplicate` scenario without an account and without a server: the same signed
 * event twice, sent concurrently by the SDK's runner (deliverAll, the code a real run uses) straight
 * into the route handler via inProcess(). Both copies get 200, so status codes look perfect, but the
 * broken route creates two orders for one payment. The fixed route creates exactly one, every time.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { deliverAll, inProcess } from "@mockcard/nextjs";
import { expect, test } from "vitest";
import { POST as brokenPOST } from "@/app/api/webhooks/stripe/broken/route";
import { POST as fixedPOST } from "@/app/api/webhooks/stripe/fixed/route";
import { countOrders } from "@/lib/db";
import { duplicateDeliveries, succeeded } from "./support/stripe-events";

const ATTEMPTS = 5;

/**
 * Delivers the duplicate scenario to a route handler several times, one new payment per attempt.
 *
 * @param name - "broken" or "fixed" (used in the payment IDs).
 * @param handler - The route's POST handler.
 * @returns One outcome per attempt: the status codes and how many orders the payment got.
 */
async function deliverDuplicates(name: string, handler: typeof brokenPOST): Promise<{ statuses: (number | null)[]; orders: number }[]> {
  const outcomes = [];
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const paymentIntentId = `pi_mock_duplicate_${name}_${attempt}`;
    const results = await deliverAll(duplicateDeliveries(succeeded(paymentIntentId)), `http://in-process/api/webhooks/stripe/${name}`, {
      fetch: inProcess(handler),
    });
    outcomes.push({ statuses: results.map((r) => r.status_code), orders: countOrders(paymentIntentId) });
  }
  return outcomes;
}

test("broken route creates two orders for one payment", async () => {
  const outcomes = await deliverDuplicates("broken", brokenPOST);
  for (const { statuses } of outcomes) expect(statuses, "Status codes alone say everything is fine.").toEqual([200, 200]);
  expect(outcomes.map((o) => o.orders), "Expected the broken route to create a duplicate order.").toContain(2);
});

test("fixed route creates one order", async () => {
  const outcomes = await deliverDuplicates("fixed", fixedPOST);
  for (const { statuses, orders } of outcomes) {
    expect(statuses).toEqual([200, 200]);
    expect(orders).toBe(1);
  }
});
