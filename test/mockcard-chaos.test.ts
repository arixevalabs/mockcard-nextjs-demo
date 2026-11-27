/**
 * The real thing: a MockCard chaos run from the test suite, with no server. MockCard plans and signs
 * the events, the SDK delivers them straight into the route handler (inProcess), runs the outcome
 * assertion against this database, and reports back; the run is scored and stored in your MockCard
 * run history.
 *
 * Needs MOCKCARD_API_KEY (a CI key) and MOCKCARD_PROJECT_ID, and the project must store the same
 * test-mode secret as STRIPE_WEBHOOK_SECRET. Skipped otherwise. Targets the fixed route; set
 * MOCKCARD_DEMO_ROUTE=broken to watch MockCard fail the run.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { inProcess, MockCard, mockcardMatchers, runChaos } from "@mockcard/nextjs";
import { expect, test } from "vitest";
import { POST as brokenPOST } from "@/app/api/webhooks/stripe/broken/route";
import { POST as fixedPOST } from "@/app/api/webhooks/stripe/fixed/route";
import { countOrders } from "@/lib/db";

expect.extend(mockcardMatchers);

declare module "vitest" {
  interface Matchers<T = any> {
    /** Passes when the MockCard run passed (from mockcardMatchers). */
    toPassChaos(): T;
  }
}

const { MOCKCARD_API_KEY, MOCKCARD_PROJECT_ID, MOCKCARD_BASE_URL, MOCKCARD_DEMO_ROUTE = "fixed" } = process.env;

test.skipIf(!MOCKCARD_API_KEY || !MOCKCARD_PROJECT_ID)("webhook route survives MockCard chaos", async () => {
  const run = await runChaos(new MockCard({ baseUrl: MOCKCARD_BASE_URL || undefined }), {
    projectId: MOCKCARD_PROJECT_ID!,
    target: `http://in-process/api/webhooks/stripe/${MOCKCARD_DEMO_ROUTE}`,
    fetch: inProcess(MOCKCARD_DEMO_ROUTE === "broken" ? brokenPOST : fixedPOST),
    scenarios: ["success", "duplicate"],
    assertions: {
      duplicate: {
        "one order for one payment": ({ events }) => {
          const paymentIntentId = (events[0] as { data: { object: { id: string } } }).data.object.id;
          const orders = countOrders(paymentIntentId);
          return orders === 1 || `Found ${orders} orders for payment ${paymentIntentId}`;
        },
      },
    },
  });
  expect(run).toPassChaos();
});
