/**
 * RLS integration tests (SPEC §9.1 — the most important test).
 * Runs against a real Postgres that has the Supabase `auth` schema
 * (Supabase CLI `supabase start`, or any Supabase project you can reset).
 *   TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres npm run test:db
 * Every test runs inside a transaction that is rolled back -> no leftovers.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

let db: Client;
const A = randomUUID(); // owner A
const B = randomUUID(); // owner B
let restA = "";
let restB = "";

/** run fn as an authenticated user (like a browser request with that JWT) */
async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.query("savepoint s");
  await db.query("set local role authenticated");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
  try {
    return await fn();
  } finally {
    await db.query("rollback to savepoint s");
    await db.query("reset role");
  }
}

d("RLS multi-tenant isolation", () => {
  beforeAll(async () => {
    db = new Client({ connectionString: url });
    await db.connect();
    await db.query("begin");
    for (const [id, mail] of [[A, "a@test.de"], [B, "b@test.de"]]) {
      await db.query(
        "insert into auth.users (id, email, aud, role, instance_id) values ($1, $2, 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000')",
        [id, mail],
      );
    }
    restA = (await db.query("insert into restaurants (owner_id, name) values ($1, 'Pizzeria A') returning id", [A])).rows[0].id;
    restB = (await db.query("insert into restaurants (owner_id, name) values ($1, 'Döner B') returning id", [B])).rows[0].id;
    await db.query("insert into menus (restaurant_id, name, price_cents) values ($1, 'Pizza', 900), ($2, 'Döner', 700)", [restA, restB]);
    const call = await db.query(
      "insert into calls (restaurant_id, vapi_call_id, caller_phone) values ($1, 'call-b', '+4915111111111') returning id",
      [restB],
    );
    await db.query(
      `insert into orders (restaurant_id, order_number, customer_name, customer_phone, type, items, subtotal_cents, total_cents, call_id)
       values ($1, 'A-101', 'Ali', '+4915111111111', 'pickup', '[]', 700, 700, $2)`,
      [restB, call.rows[0].id],
    );
  });

  afterAll(async () => {
    if (!db) return;
    await db.query("rollback");
    await db.end();
  });

  it("profile row is created by trigger", async () => {
    const r = await db.query("select id from users where id = $1", [A]);
    expect(r.rowCount).toBe(1);
  });

  it("settings row is created by trigger with GDPR-safe defaults", async () => {
    const r = await db.query("select recording_enabled, voice_id from restaurant_settings where restaurant_id = $1", [restA]);
    expect(r.rows[0].recording_enabled).toBe(false);
  });

  it("owner A sees only own restaurant", async () => {
    const rows = await asUser(A, async () => (await db.query("select id from restaurants")).rows);
    expect(rows.map((r) => r.id)).toEqual([restA]);
  });

  it("owner A cannot read B's menu, orders, calls", async () => {
    await asUser(A, async () => {
      expect((await db.query("select * from menus where restaurant_id = $1", [restB])).rowCount).toBe(0);
      expect((await db.query("select * from orders")).rowCount).toBe(0);
      expect((await db.query("select * from calls")).rowCount).toBe(0);
    });
  });

  it("owner B sees own order", async () => {
    const n = await asUser(B, async () => (await db.query("select * from orders")).rowCount);
    expect(n).toBe(1);
  });

  it("owner A cannot insert a menu item into B's restaurant", async () => {
    await expect(
      asUser(A, () => db.query("insert into menus (restaurant_id, name, price_cents) values ($1, 'Hack', 1)", [restB])),
    ).rejects.toThrow(/row-level security/);
  });

  it("owner A cannot update B's order (0 rows affected)", async () => {
    const n = await asUser(A, async () => (await db.query("update orders set status = 'cancelled' where restaurant_id = $1", [restB])).rowCount);
    expect(n).toBe(0);
  });

  it("owner cannot change order price (column not granted)", async () => {
    await expect(asUser(B, () => db.query("update orders set total_cents = 1"))).rejects.toThrow(/permission denied/);
  });

  it("owner can change order status", async () => {
    const n = await asUser(B, async () => (await db.query("update orders set status = 'accepted'")).rowCount);
    expect(n).toBe(1);
  });

  it("owner cannot insert orders directly (only the voice agent/server can)", async () => {
    await expect(
      asUser(B, () =>
        db.query(
          "insert into orders (restaurant_id, order_number, customer_name, type, items, subtotal_cents, total_cents) values ($1,'X','x','pickup','[]',0,0)",
          [restB],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("owner cannot make himself admin", async () => {
    await expect(asUser(A, () => db.query("update users set role = 'admin' where id = $1", [A]))).rejects.toThrow(/permission denied/);
  });

  it("owner cannot activate own restaurant (status is server-managed)", async () => {
    await expect(asUser(A, () => db.query("update restaurants set status = 'active'"))).rejects.toThrow(/permission denied/);
  });

  it("owner cannot create a second restaurant", async () => {
    await expect(asUser(A, () => db.query("insert into restaurants (owner_id, name) values ($1, 'Zweites')", [A]))).rejects.toThrow(/duplicate key/);
  });

  it("owner cannot create a restaurant for someone else", async () => {
    await expect(
      asUser(A, () => db.query("insert into restaurants (owner_id, name) values ($1, 'Fake')", [randomUUID()])),
    ).rejects.toThrow(/row-level security|foreign key/);
  });

  it("subscriptions are read-only for owners", async () => {
    await db.query("insert into subscriptions (restaurant_id, status) values ($1, 'trialing')", [restA]);
    await expect(asUser(A, () => db.query("update subscriptions set status = 'active'"))).rejects.toThrow(/permission denied/);
  });

  it("outbox and webhook tables are invisible to clients", async () => {
    await expect(asUser(A, () => db.query("select * from outbox_events"))).rejects.toThrow(/permission denied/);
    await expect(asUser(A, () => db.query("select * from webhook_events"))).rejects.toThrow(/permission denied/);
  });

  it("order number is short and sequential per restaurant per day", async () => {
    const a = (await db.query("select next_order_number($1) n", [restA])).rows[0].n as string;
    expect(a).toMatch(/^[A-G]-101$/);
  });

  it("finished call adds minutes to the subscription", async () => {
    await db.query(
      "insert into calls (restaurant_id, vapi_call_id, status, duration_sec) values ($1, 'call-a', 'ended', 90)",
      [restA],
    );
    const r = await db.query("select used_minutes_period from subscriptions where restaurant_id = $1", [restA]);
    expect(Number(r.rows[0].used_minutes_period)).toBe(1.5);
  });

  it("setting order to ready queues a customer notification", async () => {
    await db.query("update orders set status = 'ready' where restaurant_id = $1", [restB]);
    const r = await db.query("select type from outbox_events where restaurant_id = $1", [restB]);
    expect(r.rows.map((x) => x.type)).toContain("order.ready");
  });

  it("anon role cannot read anything", async () => {
    await db.query("savepoint an");
    await db.query("set local role anon");
    await expect(db.query("select * from voices")).rejects.toThrow(/permission denied/);
    await db.query("rollback to savepoint an");
  });
});
