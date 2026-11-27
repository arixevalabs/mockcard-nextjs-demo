/**
 * Production monitoring: withProbeGuard acknowledges a MockCard probe signed with the project's probe
 * secret and skips it before the route runs, so monitoring never creates orders. A forged probe gets no
 * special treatment and fails Stripe's signature check like any other bad request.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { createHmac } from "node:crypto";
import { PROBE_ACK_HEADER } from "@mockcard/nextjs";
import { beforeAll, expect, test } from "vitest";
import { countOrders } from "@/lib/db";
import { succeeded } from "./support/stripe-events";

const PROBE_SECRET = "probe_demo_secret";
let POST: (req: Request) => Response | Promise<Response>;

beforeAll(async () => {
  // withProbeGuard reads MOCKCARD_PROBE_SECRET when the route module loads.
  process.env.MOCKCARD_PROBE_SECRET = PROBE_SECRET;
  ({ POST } = await import("@/app/api/webhooks/stripe/fixed/route"));
});

/**
 * Sends a probe to the fixed route.
 *
 * @param secret - The secret to sign it with.
 * @returns The response.
 */
async function sendProbe(secret: string): Promise<Response> {
  const body = succeeded("pi_mock_probe");
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return POST(
    new Request("http://localhost/api/webhooks/stripe/fixed", {
      method: "POST",
      headers: { "Content-Type": "application/json", "MockCard-Probe": "1", "MockCard-Signature": `t=${t},v1=${v1}` },
      body,
    }),
  );
}

test("a genuine probe is acknowledged and skipped", async () => {
  const res = await sendProbe(PROBE_SECRET);
  expect(res.status).toBe(200);
  expect(res.headers.get(PROBE_ACK_HEADER)).toBe("skipped");
  expect(countOrders("pi_mock_probe")).toBe(0);
});

test("a forged probe is treated as an ordinary bad request", async () => {
  const res = await sendProbe("not_the_secret");
  expect(res.status).toBe(400);
  expect(res.headers.get(PROBE_ACK_HEADER)).toBeNull();
});
