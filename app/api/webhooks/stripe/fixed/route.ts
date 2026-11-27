/**
 * POST /api/webhooks/stripe/fixed: the fixed Stripe webhook route. Each event is processed exactly once.
 * MockCard production probes are skipped before the handler runs.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { withProbeGuard } from "@mockcard/nextjs";
import { handleStripeWebhook } from "@/lib/stripe-webhook";

export const POST = withProbeGuard((req) => handleStripeWebhook(req, { dedupe: true }));
