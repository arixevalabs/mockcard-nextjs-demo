/**
 * The demo's only page: what the two routes are and how to run the tests.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */

/**
 * The home page.
 *
 * @returns The page.
 */
export default function Home() {
  return (
    <main>
      <h1>MockCard Next.js demo</h1>
      <p>Two Stripe webhook routes that differ only in how they handle duplicate deliveries:</p>
      <ul>
        <li>
          <code>POST /api/webhooks/stripe/broken</code>: two concurrent copies of one event create two orders.
        </li>
        <li>
          <code>POST /api/webhooks/stripe/fixed</code>: one order per payment, every time.
        </li>
      </ul>
      <p>
        Run <code>npm test</code> to see the bug and the fix. See the README, or{" "}
        <a href="https://www.mockcard.io/payment-failure-testing">mockcard.io</a>.
      </p>
    </main>
  );
}
