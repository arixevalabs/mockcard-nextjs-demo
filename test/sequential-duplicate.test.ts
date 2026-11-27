/**
 * The test most teams write: send the same webhook twice, one after the other. It passes against the
 * broken route, because the second copy finds the order the first one created. This is why the
 * double-order bug ships.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { expect, test } from "vitest";
import { POST } from "@/app/api/webhooks/stripe/broken/route";
import { countOrders } from "@/lib/db";
import { signature, succeeded } from "./support/stripe-events";

test("broken route looks fine when duplicates arrive one at a time", async () => {
  const body = succeeded("pi_mock_sequential");
  for (const _copy of [1, 2]) {
    const req = new Request("http://localhost/api/webhooks/stripe/broken", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Stripe-Signature": signature(body) },
      body,
    });
    expect((await POST(req)).status).toBe(200);
  }
  expect(countOrders("pi_mock_sequential")).toBe(1);
});
