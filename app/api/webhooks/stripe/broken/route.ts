/**
 * POST /api/webhooks/stripe/broken: the broken Stripe webhook route. Concurrent duplicates of one event
 * create two orders. MockCard production probes are skipped before the handler runs.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { withProbeGuard } from "@mockcard/nextjs";
import { handleStripeWebhook } from "@/lib/stripe-webhook";

export const POST = withProbeGuard((req) => handleStripeWebhook(req, { dedupe: false }));
