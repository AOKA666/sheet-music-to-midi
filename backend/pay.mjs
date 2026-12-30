// The contract's pay routes (backend-contract.md, monetization/1.3): five
// routes only — GET /api/pay/checkout, GET /api/pay/return, POST /api/pay/webhook,
// GET /api/pay/portal (+ GET /api/pay/plan, GET /api/pay/status which read the
// contract), plus the grant helpers they share. The rules this file keeps:
//   - checkout and portal need no sign-in: an opaque buyer cookie binds the
//     order to the buyer or guest session; the order row is persisted BEFORE
//     the redirect, with a unique merchant_reference, the tier, period,
//     approved amount and currency.
//   - nothing is granted from a success URL: /api/pay/return reads the exact
//     original checkout session back server-side with this project's own keys
//     and matches amount, currency and merchant reference before granting.
//   - the webhook verifies with the SDK's bundled per-environment keys (P34);
//     a bad signature is always 400 invalid_signature. Grants are atomic and
//     idempotent: one UPDATE moves pending -> granted, so a retried event is a
//     no-op; unrelated notifications are acknowledged without side effects.
//   - entitlements: kind 'pack' (Boost Pack) accumulates and never expires;
//     kind 'subscription' holds one active period per tier, replaced on a new
//     grant, extended on renewal, ended on expiry or refund.
import { makeClient, paymentMode, paymentKeysBound, productForTier, catalogForMode, retrieveOrder, retrieveAnyOrder, orderFacts, verifyWebhook, WaffoPancakeError, STORE_ID } from "./waffo.mjs";
import { TIERS, PAID_TIER_IDS, SUBSCRIPTION_TIER_IDS, CONTRACT_VERSION } from "./plans.mjs";
import { getSession } from "./auth.mjs";

const BUYER_COOKIE = "shipsite_buyer";
const BUYER_DAYS = 90;
const SETTLED = new Set(["paid", "completed", "settled", "succeeded", "complete", "success", "active", "trialing"]);

const nowIso = () => new Date().toISOString();
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return hex(new Uint8Array(digest));
}

// The tier rows tolerate the contract's field names either way they are stated.
function tierPages(tier) {
  return Number(tier?.monthly_cloud_pages ?? tier?.limits?.usage_per_month ?? tier?.pages ?? tier?.pages_total ?? tier?.total_pages ?? 0) || 0;
}
function tierPrice(tier) {
  return Number(tier?.price_usd ?? tier?.price?.amount ?? tier?.amount_usd ?? 0) || 0;
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}
function wantsHtml(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html") || request.headers.get("sec-fetch-mode") === "navigate" || request.headers.get("sec-fetch-dest") === "document";
}
function redirect(location, extraHeaders = {}) {
  return new Response(null, { status: 303, headers: { location, "cache-control": "no-store", ...extraHeaders } });
}
function readCookie(request, name) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}
function buyerCookieHeader(token) {
  return `${BUYER_COOKIE}=${token}; Path=/; Max-Age=${BUYER_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

// The holder an order or allowance belongs to: the signed-in account, else the
// buyer cookie's guest id (stable across checkout, return and later visits).
async function holderFor(env, request) {
  const session = await getSession(env, request);
  if (session) return { id: `u:${session.sub}`, session, setCookie: null };
  let token = readCookie(request, BUYER_COOKIE);
  let setCookie = null;
  if (!token || token.length < 16) { token = `bt_${randomHex(24)}`; setCookie = buyerCookieHeader(token); }
  const id = `g:${await sha256Hex(token)}`;
  return { id, session: null, setCookie };
}

// The first-party marker for rows the Worker's own code writes, from the
// contract's two trusted sources only: the deployment's event version when
// bound, else the trusted immutable 40-hex lowercase deployment commit as
// site_commit_sha. Never a browser claim, never inferred from the time or a
// branch; omitted when the deployment provides neither, so a payment is never
// blocked for a missing binding.
function eventVersionProps(env) {
  const version = String(env.SHIPSITE_EVENT_VERSION ?? "").trim();
  if (/^ver_[A-Za-z0-9_.-]{1,124}$/.test(version)) return { site_version_id: version };
  const commit = String(env.SHIPSITE_COMMIT_SHA ?? "").trim().toLowerCase();
  if (/^[0-9a-f]{40}$/.test(commit)) return { site_commit_sha: commit };
  return {};
}

// Server-only funnels (checkout_started, purchase, refund, checkout_error):
// rows are written straight into shipsite_events with evs_ + 16 lowercase hex
// ids — never evt_ — so Shipsite counts them from evs_ rows only. A request
// carrying x-shipsite-probe: 1 (Shipsite's own live check, an agent's browser
// pressing buy) marks its row probe: 1; test-mode payments carry test: true.
// Nothing the page sent is copied into props, and stored rows are never
// retagged.
async function recordEvent(env, name, props, request = null) {
  try {
    const test = paymentMode(env) === "prod" ? {} : { test: true };
    const probe = request && (request.headers.get("x-shipsite-probe") ?? "").trim() === "1" ? { probe: 1 } : {};
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)").bind(
      `evs_${randomHex(8)}`, name, "/api/pay/", JSON.stringify({ ...eventVersionProps(env), ...props, ...test, ...probe }), nowIso(), null,
    ).run();
  } catch (error) { console.warn(`pay-event-failed: ${error?.message ?? error}`); }
}

// The active allowances for a holder: pack pages accumulate and never expire,
// one active subscription per tier carries its own period.
export async function holderSummary(env, holderId) {
  const now = nowIso();
  const { results } = await env.DB.prepare(
    "SELECT tier_id, kind, period_start, period_end, pages_total, pages_used, expires_at FROM entitlements WHERE account_id = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > ?)",
  ).bind(holderId, now).all();
  let pack = 0;
  let subscription = null;
  for (const row of results ?? []) {
    const remaining = Math.max(0, Number(row.pages_total ?? 0) - Number(row.pages_used ?? 0));
    if (row.kind === "pack") pack += remaining;
    else if (row.kind === "subscription" && (!subscription || String(row.period_end ?? "") > String(subscription.period_end ?? ""))) subscription = { tier: row.tier_id, remaining, period_end: row.period_end ?? null };
  }
  const plan = subscription?.tier ?? (pack > 0 ? "boost-pack" : "free");
  return { plan, remaining: (subscription?.remaining ?? 0) + pack, pack_remaining: pack, subscription, period_end: subscription?.period_end ?? null };
}

// The month this caller's free/cloud allowance resets on.
const monthEnd = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
};

// The plan payload for a holder: the signed-in account (u:<sub>) or the buyer
// cookie's guest id (g:<hash>) — the same id orders and grants are written
// under, so a guest who just paid reads their own pack. Limits carry the
// numbers the Worker enforces for this caller; plans lists every tier's
// limits from the contract so a page or check can compare them with free.
export async function planForHolder(env, session, holderId) {
  const id = holderId ?? (session ? `u:${session.sub}` : null);
  let summary = null;
  if (id) {
    try {
      summary = await holderSummary(env, id);
    } catch {
      summary = null;
    }
  }
  const plans = {};
  for (const [tid, t] of Object.entries(TIERS)) {
    plans[tid] = {
      name: t.name,
      price_usd: t.price_usd,
      billing_period: t.billing_period,
      checkout_enabled: t.checkout === "enabled",
      limits: { ...t.limits },
      entitlements: t.entitlements,
    };
  }
  if (!summary || summary.plan === "free") {
    const free = TIERS.free;
    return {
      paid: false,
      plan: "free",
      limits: { ...free.limits },
      used: { cloud_pages_used: 0 },
      monthly_cloud_pages: 0,
      pages_remaining: 0,
      single_file_max_pages: free.limits.max_pages_per_score,
      reset_at: monthEnd(),
      local_pages_per_month: free.limits.usage_per_month,
      plans,
      source: "contract",
    };
  }
  const sub = summary.subscription;
  const tier = TIERS[summary.plan] ?? TIERS.free;
  const monthly = sub ? tier.limits.metered_units_per_month : 0;
  const usedPages = sub ? Math.max(0, monthly - sub.remaining) : Math.max(0, tierPages(tier) - summary.pack_remaining);
  return {
    paid: true,
    plan: summary.plan,
    limits: { ...tier.limits, cloud_pages_per_month: monthly, pack_pages: sub ? 0 : summary.pack_remaining },
    used: { cloud_pages_used: usedPages },
    monthly_cloud_pages: monthly,
    pack_pages_remaining: summary.pack_remaining,
    pages_remaining: summary.remaining,
    single_file_max_pages: tier.limits.max_pages_per_score,
    reset_at: sub ? sub.period_end : null,
    plans,
    source: "contract",
  };
}

// GET /api/pay/plan[?session_id=<provider checkout session id>] — with a
// session id it answers only the purchase status the buyer's receipt carries:
// whether that checkout was ever granted, refunded or ended. No holder or
// account detail.
export async function handlePlan(env, request, url) {
  const sessionId = url.searchParams.get("session_id");
  if (sessionId) {
    const row = await env.DB.prepare(
      "SELECT plan, status FROM orders WHERE provider_order_id = ? OR merchant_reference = ? ORDER BY created_at DESC LIMIT 1",
    ).bind(sessionId, sessionId).first();
    const map = { granted: "active", refunded: "refunded", ended: "canceled", canceled: "canceled", failed: "canceled" };
    const status = row ? (map[row.status] ?? "pending") : "pending";
    return json({ status, plan: status === "pending" ? null : row?.plan ?? null, paid: status === "active" });
  }
  const { id, session, setCookie } = await holderFor(env, request);
  return json(await planForHolder(env, session, id), 200, setCookie ? { "set-cookie": setCookie } : {});
}

async function markOrderFailed(env, orderId, message) {
  try { await env.DB.prepare("UPDATE orders SET status = 'failed', ended_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(nowIso(), nowIso(), orderId).run(); }
  catch { /* keep the pending row; a retry may still grant it */ }
  console.warn(`checkout-create-failed: ${message}`);
}

async function grantOrder(env, row, providerOrderId) {
  // Atomic and idempotent: only a pending (or already-paid-but-ungranted)
  // order moves to granted, so webhook retries and return+webhook double
  // deliveries grant exactly once.
  const moved = await env.DB.prepare(
    // The confirmed provider order id replaces the checkout session id the
    // creation step stored, so refunds and renewals can resolve this order.
    "UPDATE orders SET status = 'granted', provider_order_id = COALESCE(?, provider_order_id), granted_at = ?, updated_at = ? WHERE id = ? AND status IN ('pending', 'paid')",
  ).bind(providerOrderId ?? null, nowIso(), nowIso(), row.id).run();
  if (!moved.meta?.changes) return { already: true };
  const tier = TIERS[row.plan] ?? null;
  const pages = tierPages(tier) || 20;
  if (SUBSCRIPTION_TIER_IDS.includes(row.plan)) {
    const months = row.period === "year" ? 12 : 1;
    const start = new Date();
    const end = new Date(start);
    end.setMonth(end.getMonth() + months);
    await env.DB.prepare(
      "UPDATE entitlements SET status = 'replaced', updated_at = ? WHERE account_id = ? AND kind = 'subscription' AND status = 'active'",
    ).bind(nowIso(), row.account_id).run();
    await env.DB.prepare(
      `INSERT INTO entitlements (account_id, tier_id, kind, period_start, period_end, pages_total, pages_used, status, expires_at, provider_order_id, updated_at)
       VALUES (?, ?, 'subscription', ?, ?, ?, 0, 'active', ?, ?, ?)
       ON CONFLICT (account_id, tier_id, kind) DO UPDATE SET period_start = excluded.period_start, period_end = excluded.period_end,
         pages_total = excluded.pages_total, pages_used = 0, status = 'active', expires_at = excluded.expires_at,
         provider_order_id = excluded.provider_order_id, updated_at = excluded.updated_at`,
    ).bind(row.account_id, row.plan, start.toISOString(), end.toISOString(), pages, end.toISOString(), providerOrderId ?? null, nowIso()).run();
  } else {
    await env.DB.prepare(
      `INSERT INTO entitlements (account_id, tier_id, kind, pages_total, pages_used, status, expires_at, provider_order_id, updated_at)
       VALUES (?, ?, 'pack', ?, 0, 'active', NULL, ?, ?)
       ON CONFLICT (account_id, tier_id, kind) DO UPDATE SET pages_total = pages_total + excluded.pages_total,
         provider_order_id = excluded.provider_order_id, updated_at = excluded.updated_at`,
    ).bind(row.account_id, row.plan, pages, providerOrderId ?? null, nowIso()).run();
  }
  const digest = (await sha256Hex(row.id)).slice(0, 16);
  await recordEvent(env, "purchase", {
    provider: "waffo", order_id: digest, tier: row.plan, period: row.period,
    amount_usd: row.amount_usd ?? tierPrice(tier), currency: "usd", mode: row.mode,
  });
  return { granted: true };
}

async function endSubscription(env, row, status, subtract) {
  const tier = TIERS[row.plan] ?? null;
  const pages = tierPages(tier) || 20;
  if (subtract) {
    await env.DB.prepare(
      "UPDATE entitlements SET pages_total = MAX(0, pages_total - ?), status = CASE WHEN pages_total - ? <= 0 THEN 'ended' ELSE status END, updated_at = ? WHERE account_id = ? AND status = 'active'",
    ).bind(pages, pages, nowIso(), row.account_id).run();
  } else {
    await env.DB.prepare(
      "UPDATE entitlements SET status = ?, updated_at = ? WHERE account_id = ? AND provider_order_id = ? AND status IN ('active', 'canceling')",
    ).bind(status, nowIso(), row.account_id, row.provider_order_id ?? null).run();
  }
}

// The return lands back on the page the buyer started from; never off-site.
const safeNextPath = (raw) => {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://") || raw.length > 200) return null;
  return raw;
};

// GET /api/pay/checkout?plan=<tier>&period=<month|year>
export async function handleCheckout(env, request, url) {
  const tierId = url.searchParams.get("plan") ?? "";
  if (!PAID_TIER_IDS.includes(tierId) || !TIERS[tierId]) {
    await recordEvent(env, "checkout_error", { reason: "invalid_plan" }, request);
    return json({ ok: false, error: "unknown_plan" }, 404);
  }
  const next = safeNextPath(url.searchParams.get("next"));
  const tier = TIERS[tierId];
  const product = productForTier(env, tierId);
  if (!product) return json({ ok: false, error: "plan_not_available" }, 503);
  const client = makeClient(env);
  const store = STORE_ID(env);
  if (!client || !store || !paymentKeysBound(env)) {
    await recordEvent(env, "checkout_error", { reason: "other" }, request);
    const body = { ok: false, error: "payment_not_connected" };
    return wantsHtml(request) ? redirect("/pricing/?payment=not_connected") : json(body, 503);
  }
  const { id: holderId, session, setCookie } = await holderFor(env, request);
  const period = product.period === "none" ? "none" : (url.searchParams.get("period") === "year" ? "year" : url.searchParams.get("period") === "month" ? "month" : product.period);
  if (period !== product.period) return json({ ok: false, error: "unknown_plan" }, 404);
  const orderId = `ord_${randomHex(12)}`;
  const merchantReference = `smm_${randomHex(16)}`;
  const amount = tierPrice(tier);
  const mode = paymentMode(env);
  await env.DB.prepare(
    `INSERT INTO orders (id, account_id, plan, period, status, amount_usd, currency, provider, merchant_reference, mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', ?, 'usd', 'waffo', ?, ?, ?, ?)`,
  ).bind(orderId, holderId, tierId, period, amount, merchantReference, mode, nowIso(), nowIso()).run();

  const params = {
    productId: product.id,
    currency: "USD",
    successUrl: `${url.origin}/api/pay/return?order=${encodeURIComponent(merchantReference)}${next ? `&next=${encodeURIComponent(next)}` : ""}`,
    cancelUrl: `${url.origin}/pricing/?payment=cancelled`,
    metadata: {
      shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "",
      shipsite_tier_id: tierId,
      order_id: orderId,
      contract_version: CONTRACT_VERSION,
    },
    orderMerchantExternalId: merchantReference,
    expiresInSeconds: 1800,
  };
  if (session?.email) params.buyerEmail = session.email;

  let created = null;
  try {
    if (session?.sub && typeof client.checkout?.authenticated?.create === "function") {
      created = await client.checkout.authenticated.create({ ...params, buyerIdentity: session.sub });
    } else {
      created = await client.checkout.createSession(params);
    }
  } catch (error) {
    await markOrderFailed(env, orderId, error?.message ?? "provider_error");
    // One checkout_error with a contract reason code instead of
    // checkout_started; the error's text is never stored.
    const text = String(error?.message ?? "").toLowerCase();
    const reason = /timeout|timed out|network|fetch failed|econn|socket|abort/.test(text) ? "timeout_or_network" : "other";
    await recordEvent(env, "checkout_error", { reason }, request);
    const body = { ok: false, error: "provider_error" };
    return wantsHtml(request) ? redirect("/pricing/?payment=error") : json(body, 502);
  }
  const checkoutUrl = created?.checkoutUrl ?? created?.url ?? null;
  // SDK 0.30: createSession / authenticated.create resolve to
  // { sessionId, checkoutUrl, tokenExpiresAt } — the field is sessionId.
  const checkoutSessionId = created?.sessionId ?? created?.checkoutSessionId ?? created?.id ?? null;
  if (!checkoutUrl) {
    await markOrderFailed(env, orderId, "no checkout url");
    await recordEvent(env, "checkout_error", { reason: "other" }, request);
    return wantsHtml(request) ? redirect("/pricing/?payment=error") : json({ ok: false, error: "provider_error" }, 502);
  }
  try {
    await env.DB.prepare("UPDATE orders SET provider_order_id = ?, updated_at = ? WHERE id = ?").bind(checkoutSessionId, nowIso(), orderId).run();
  } catch { /* the return can still resolve by merchant reference */ }
  const digest = (await sha256Hex(orderId)).slice(0, 16);
  await recordEvent(env, "checkout_started", {
    provider: "waffo", order_id: digest, tier: tierId, period, amount_usd: amount, mode,
  }, request);
  const headers = setCookie ? { "set-cookie": setCookie } : {};
  // Always a redirect: a plain link or form navigation follows it to the
  // provider's hosted checkout, and the kit's inline handoff (fetch with
  // X-Shipsite-Checkout: inline-v1) turns the 303 into {redirect} for the page.
  return redirect(checkoutUrl, headers);
}

// GET /api/pay/return?order=<merchant reference> — the provider redirects the
// buyer back here; the exact original checkout is verified server-side, then
// the grant happens once, and the buyer lands on /pricing/?payment=success.
export async function handleReturn(env, request, url) {
  const ref = url.searchParams.get("order") ?? url.searchParams.get("sessionId") ?? "";
  const next = safeNextPath(url.searchParams.get("next"));
  // Back to the page the buyer bought from (the checkout's ?next path);
  // /pricing/ when they started there.
  const land = (query) => redirect(`${next ?? "/pricing/"}?${query}`);
  if (!ref) return land("payment=error");
  const row = await env.DB.prepare(
    "SELECT * FROM orders WHERE merchant_reference = ? OR provider_order_id = ? ORDER BY created_at DESC LIMIT 1",
  ).bind(ref, ref).first();
  if (!row) return land("payment=error");
  const client = makeClient(env);
  if (!client) return land("payment=not_connected");
  const kind = SUBSCRIPTION_TIER_IDS.includes(row.plan) ? "subscription" : "onetime";
  let order = null;
  try {
    // The provider order is read back by this site's own merchant reference,
    // with this project's credentials; a fresh return can race the provider's
    // order creation, so a missing order is retried briefly before "pending".
    for (let attempt = 0; attempt < 3 && !order; attempt += 1) {
      order = await retrieveOrder(client, { reference: row.merchant_reference, storeId: STORE_ID(env), subscription: kind === "subscription" });
      if (!order && attempt < 2) await new Promise((resolve) => setTimeout(resolve, 800));
    }
  } catch (error) {
    console.warn(`pay-return-verify-failed: ${error?.message ?? error}`);
    return land(row.status === "granted" ? "payment=success" : "payment=pending");
  }
  if (!order) return land(row.status === "granted" ? "payment=success" : "payment=pending");
  const facts = orderFacts(order, kind === "subscription");
  const referenceOk = facts.reference === row.merchant_reference;
  // Waffo's order total arrives in minor units ("500" for USD 5.00, observed
  // on a test order); the stored approved amount is major units. The match is
  // exact under either convention — anything else stays ungranted.
  const wanted = Number(row.amount_usd ?? 0);
  const amountOk = Number.isFinite(facts.amount) &&
    (Math.abs(facts.amount - wanted) < 0.01 || Math.abs(facts.amount / 100 - wanted) < 0.01);
  const currencyOk = String(facts.currency ?? "USD").toLowerCase() === "usd";
  const settled = SETTLED.has(facts.status.toLowerCase());
  if (referenceOk && amountOk && currencyOk && settled) {
    await grantOrder(env, row, facts.id ?? row.provider_order_id);
    return land(`payment=success&plan=${encodeURIComponent(row.plan)}`);
  }
  if (row.status === "granted") return land("payment=success");
  return land("payment=pending");
}

// POST /api/pay/webhook — SDK-verified; grants once per order; acknowledges
// everything unrelated with 200.
export async function handleWebhook(env, request) {
  const raw = await request.text();
  const signature = request.headers.get("x-waffo-signature") ?? "";
  let event;
  try {
    event = verifyWebhook(raw, signature, { environment: paymentMode(env) });
  } catch (error) {
    console.warn(`webhook-signature-rejected: ${error?.message ?? error}`);
    return json({ ok: false, error: "invalid_signature" }, 400);
  }
  const type = String(event?.type ?? event?.eventType ?? "");
  const data = event?.data ?? {};
  // The reference resolves our row; when a signed event carries only the
  // provider order id, the order itself is read back server-side and its
  // merchant reference does the join — never "the last pending row".
  let ref = data.orderMerchantExternalId ?? null;
  let row = ref
    ? await env.DB.prepare("SELECT * FROM orders WHERE merchant_reference = ? ORDER BY created_at DESC LIMIT 1").bind(ref).first()
    : null;
  if (!row && data.orderId) {
    const client = makeClient(env);
    if (client) {
      try {
        const found = await retrieveAnyOrder(client, { orderId: data.orderId, storeId: STORE_ID(env) });
        const facts = orderFacts(found.order, found.subscription);
        if (facts.reference) {
          ref = facts.reference;
          row = await env.DB.prepare("SELECT * FROM orders WHERE merchant_reference = ? ORDER BY created_at DESC LIMIT 1").bind(ref).first();
        }
      } catch (error) {
        console.warn(`webhook-order-lookup-failed: ${error?.message ?? error}`);
      }
    }
  }
  const meta = data.orderMetadata ?? {};
  const projectId = env.SHIPSITE_PROJECT_ID ?? "";
  if (row && meta.shipsite_project_id && projectId && meta.shipsite_project_id !== projectId) {
    return json({ ok: true, ignored: "project_mismatch" });
  }
  const digest = row ? (await sha256Hex(row.id)).slice(0, 16) : null;
  const note = (name, props = {}) => recordEvent(env, name, { provider: "waffo", order_id: digest, tier: row?.plan ?? meta.shipsite_tier_id ?? null, ...props });

  if (type === "order.completed" || type === "subscription.activated" || type === "subscription.payment_succeeded" || type === "subscription.renewed" || type === "subscription.recovered" || type === "subscription.plan_changed") {
    if (row && (row.status === "pending" || row.status === "paid")) {
      if (type !== "order.completed" && SUBSCRIPTION_TIER_IDS.includes(row.plan)) {
        // A renewal or plan change on an already-granted order extends the period.
        const months = row.period === "year" ? 12 : 1;
        const current = await env.DB.prepare(
          "SELECT period_end FROM entitlements WHERE account_id = ? AND tier_id = ? AND kind = 'subscription' AND status = 'active'",
        ).bind(row.account_id, row.plan).first();
        const base = current?.period_end && new Date(current.period_end) > new Date() ? new Date(current.period_end) : new Date();
        const end = new Date(base);
        end.setMonth(end.getMonth() + months);
        const result = await env.DB.prepare(
          "UPDATE entitlements SET period_end = ?, expires_at = ?, status = 'active', updated_at = ? WHERE account_id = ? AND tier_id = ? AND kind = 'subscription' AND status IN ('active', 'canceling')",
        ).bind(end.toISOString(), end.toISOString(), nowIso(), row.account_id, row.plan).run();
        if (result.meta?.changes) { await note("purchase", { amount_usd: Number(data.chargedAmount ?? data.amount ?? 0) || row.amount_usd, kind: "renewal" }); }
        else await grantOrder(env, row, data.orderId ?? row.provider_order_id);
      } else {
        await grantOrder(env, row, data.orderId ?? row.provider_order_id);
      }
    } else if (row) {
      await note("purchase_ignored", { reason: `order_status_${row.status}` });
    }
    return json({ ok: true });
  }
  if (type === "subscription.canceling") {
    if (row) await env.DB.prepare("UPDATE entitlements SET status = 'canceling', updated_at = ? WHERE account_id = ? AND kind = 'subscription' AND status = 'active' AND provider_order_id = ?")
      .bind(nowIso(), row.account_id, row.provider_order_id ?? null).run();
    return json({ ok: true });
  }
  if (type === "subscription.uncanceled") {
    if (row) await env.DB.prepare("UPDATE entitlements SET status = 'active', updated_at = ? WHERE account_id = ? AND kind = 'subscription' AND status = 'canceling' AND provider_order_id = ?")
      .bind(nowIso(), row.account_id, row.provider_order_id ?? null).run();
    return json({ ok: true });
  }
  if (type.startsWith("subscription.cancel") || type.startsWith("subscription.expire") || type === "subscription.ended") {
    if (row) await env.DB.prepare("UPDATE orders SET status = 'ended', ended_at = ?, updated_at = ? WHERE id = ? AND status = 'granted'").bind(nowIso(), nowIso(), row.id).run();
    if (row) await env.DB.prepare("UPDATE entitlements SET status = 'ended', updated_at = ? WHERE account_id = ? AND provider_order_id = ? AND status IN ('active', 'canceling')")
      .bind(nowIso(), row.account_id, row.provider_order_id ?? null).run();
    return json({ ok: true });
  }
  if (type.startsWith("refund")) {
    const target = row ?? (data.orderId
      ? await env.DB.prepare("SELECT * FROM orders WHERE provider_order_id = ? ORDER BY created_at DESC LIMIT 1").bind(data.orderId).first()
      : null);
    if (target) {
      await env.DB.prepare("UPDATE orders SET status = 'refunded', ended_at = ?, updated_at = ? WHERE id = ? AND status = 'granted'").bind(nowIso(), nowIso(), target.id).run();
      await endSubscription(env, target, "refunded", true);
      await note("refund", { amount_usd: Number(data.refundedAmount ?? data.amount ?? 0) || target.amount_usd });
    }
    return json({ ok: true });
  }
  return json({ ok: true });
}

// GET /api/pay/portal — the signed-in subscriber's provider billing portal.
export async function handlePortal(env, request) {
  const session = await getSession(env, request);
  if (!session) {
    const body = { ok: false, error: "not_signed_in" };
    return wantsHtml(request) ? redirect("/pricing/?payment=signin_required") : json(body, 401);
  }
  const client = makeClient(env);
  if (!client || !STORE_ID(env)) return json({ ok: false, error: "payment_not_connected" }, 503);
  const active = await env.DB.prepare(
    "SELECT tier_id FROM entitlements WHERE account_id = ? AND kind = 'subscription' AND status IN ('active', 'canceling') ORDER BY updated_at DESC LIMIT 1",
  ).bind(`u:${session.sub}`).first();
  if (!active) return json({ ok: false, error: "no_subscription" }, 404);
  try {
    const link = await client.auth.createCustomerPortalLink({ storeId: STORE_ID(env), buyerIdentity: session.sub });
    const portalUrl = link?.url ?? link?.portalUrl ?? null;
    if (!portalUrl) return json({ ok: false, error: "portal_unavailable" }, 503);
    return redirect(portalUrl);
  } catch (error) {
    console.warn(`portal-link-failed: ${error?.message ?? error}`);
    return json({ ok: false, error: "portal_unavailable" }, 503);
  }
}

// GET /api/pay/status — what Shipsite and QA read: the keys bound for the mode
// this Worker runs in, that mode, the project, and the product ids checkout
// charges with.
export function payStatus(env) {
  const bound = paymentKeysBound(env);
  const mode = paymentMode(env) === "prod" ? "live" : "test";
  const products = catalogForMode(env);
  return {
    ok: true,
    provider: "waffo",
    keysBound: bound,
    ready: bound,
    mode,
    project: env.SHIPSITE_PROJECT_ID ?? "",
    store: STORE_ID(env),
    products,
    sales: "open",
    sign_in: { google_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), email_ready: true },
    contract_version: CONTRACT_VERSION,
  };
}
