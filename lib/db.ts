/**
 * The demo's database: Node's built-in SQLite, so there is nothing to install or run. One connection
 * per server process (kept on globalThis so dev-mode hot reloads reuse it).
 *
 * `orders` holds one row per order. `processed_webhook_events` is what the fixed route uses to claim an
 * event exactly once (its primary key is the Stripe event ID).
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as { mockcardDemoDb?: DatabaseSync };

/**
 * The shared database, created on first use.
 *
 * @returns The open database (DEMO_DB_PATH, default .data/demo.sqlite; ":memory:" in tests).
 */
export function getDb(): DatabaseSync {
  if (globalForDb.mockcardDemoDb) return globalForDb.mockcardDemoDb;
  const path = process.env.DEMO_DB_PATH || ".data/demo.sqlite";
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_intent_id TEXT NOT NULL, -- deliberately not UNIQUE, so the bug can show
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS processed_webhook_events (
      event_id TEXT PRIMARY KEY
    );
  `);
  globalForDb.mockcardDemoDb = db;
  return db;
}

/**
 * Counts the orders for a payment.
 *
 * @param paymentIntentId - The Stripe payment intent ID.
 * @returns How many orders exist for it.
 */
export function countOrders(paymentIntentId: string): number {
  const row = getDb().prepare("SELECT count(*) AS n FROM orders WHERE payment_intent_id = ?").get(paymentIntentId) as { n: number };
  return Number(row.n);
}
