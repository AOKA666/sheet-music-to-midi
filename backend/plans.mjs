// The pricing contract's tiers (plan/pricing.md, monetization/1.3): the one
// source for what the Worker sells, meters and grants. lib/pricing.ts mirrors
// it for the pages; content/pricing.json carries the approved display copy.
// Tier ids and prices never drift from the contract: checkout charges with
// Waffo products created from this same table.

export const CONTRACT_VERSION = "monetization/1.3";
export const PAYMENT_PROVIDER = "waffo";
export const CURRENCY = "usd";
export const CLOUD_UNIT_COST_USD = 0.03;

// The daily spending guardrail for the paid cloud lane (owner rule P30):
// an alert threshold and a hard cap that pauses only the cloud lane. The
// free local conversion never consults these.
export const SPEND_ALERT_USD_DEFAULT = 5;
export const SPEND_HARD_CAP_USD_DEFAULT = 10;

const RUNTIME_CLOUD = {
  kind: "metered_api",
  provider: "cloud OMR lane on owner key",
  unit_cost_usd: CLOUD_UNIT_COST_USD,
};

export const TIERS = {
  free: {
    id: "free",
    name: "Free",
    billing_period: "none",
    price_usd: 0,
    limits: { usage_per_month: 10, metered_units_per_month: 0, max_pages_per_score: 5, max_file_mb: 20, batch_scores: 1 },
    entitlements: [
      "Read sheet music photos and PDFs in your browser — your files never leave your device",
      "Listen to the result and download a standard .mid file",
      "10 pages per month, draft accuracy, scores up to 5 pages",
    ],
    checkout: "disabled",
    runtime: { kind: "on_device", provider: null, unit_cost_usd: 0 },
  },
  "boost-pack": {
    id: "boost-pack",
    name: "Boost Pack",
    billing_period: "none",
    price_usd: 5,
    credit_pack: true,
    limits: { usage_per_month: 20, metered_units_per_month: 20, max_pages_per_score: 30, max_file_mb: 50, batch_scores: 1 },
    entitlements: [
      "Boosted cloud reading: two engine passes, fewer wrong notes",
      "20 cloud pages, never expire",
      "Scores up to 30 pages",
    ],
    checkout: "enabled",
    runtime: RUNTIME_CLOUD,
  },
  pro: {
    id: "pro",
    name: "Pro",
    billing_period: "month",
    price_usd: 9,
    limits: { usage_per_month: 100, metered_units_per_month: 100, max_pages_per_score: 30, max_file_mb: 50, batch_scores: 1 },
    entitlements: [
      "Boosted cloud reading: two engine passes, fewer wrong notes",
      "100 cloud pages per month",
      "Scores up to 30 pages, priority processing",
      "Full .mid download of the whole score",
    ],
    checkout: "enabled",
    most_popular: true,
    runtime: RUNTIME_CLOUD,
  },
  "pro-annual": {
    id: "pro-annual",
    name: "Pro",
    billing_period: "year",
    annual_of: "pro",
    price_usd: 90,
    per_month_usd: 7.5,
    savings_pct: 17,
    limits: { usage_per_month: 100, metered_units_per_month: 100, max_pages_per_score: 30, max_file_mb: 50, batch_scores: 1 },
    entitlements: [
      "Boosted cloud reading: two engine passes, fewer wrong notes",
      "100 cloud pages per month",
      "Scores up to 30 pages, priority processing",
      "Full .mid download of the whole score",
    ],
    checkout: "enabled",
    runtime: RUNTIME_CLOUD,
  },
  studio: {
    id: "studio",
    name: "Studio",
    billing_period: "month",
    price_usd: 29,
    limits: { usage_per_month: 350, metered_units_per_month: 350, max_pages_per_score: 30, max_file_mb: 100, batch_scores: 10 },
    entitlements: [
      "Everything in Pro",
      "350 cloud pages per month",
      "Batch upload: up to 10 scores at once",
      "Licensed for commercial use in your arrangements",
    ],
    checkout: "enabled",
    runtime: RUNTIME_CLOUD,
  },
  "studio-annual": {
    id: "studio-annual",
    name: "Studio",
    billing_period: "year",
    annual_of: "studio",
    price_usd: 290,
    per_month_usd: 24.17,
    savings_pct: 17,
    limits: { usage_per_month: 350, metered_units_per_month: 350, max_pages_per_score: 30, max_file_mb: 100, batch_scores: 10 },
    entitlements: [
      "Everything in Pro",
      "350 cloud pages per month",
      "Batch upload: up to 10 scores at once",
      "Licensed for commercial use in your arrangements",
    ],
    checkout: "enabled",
    runtime: RUNTIME_CLOUD,
  },
};

export const PAID_TIER_IDS = ["boost-pack", "pro", "pro-annual", "studio", "studio-annual"];
export const SUBSCRIPTION_TIER_IDS = ["pro", "pro-annual", "studio", "studio-annual"];
// The lowest-friction paid way in the contract: a $5 one-time pack. Every
// paywall moment leads with this; Pro appears beside it as the comparison.
export const ENTRY_TIER_ID = "boost-pack";
export const HIGHLIGHTED_TIER_ID = "pro";
export const ANCHOR_TIER_ID = "studio";

// "pro" + period "month" → pro; "pro" + "year" → pro-annual; studio likewise.
export function tierForCheckout(tierId, period) {
  const tier = TIERS[tierId];
  if (!tier) return null;
  if (tier.billing_period === "year" || period === "none" || period === "month") return tier.id;
  if (period === "year") {
    const annualId = tier.annual_of ? `${tier.annual_of}-annual` : null;
    return annualId && TIERS[annualId] ? annualId : null;
  }
  return null;
}

const monthKey = (iso) => iso.slice(0, 7);
const nextMonthStart = (iso) => {
  const d = new Date(iso);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
};

function subscriptionEntitlement(accountId, tierId) {
  return { accountId, tierId, kind: "subscription" };
}

export function packEntitlement(accountId, tierId) {
  return { accountId, tierId, kind: "pack" };
}

// GET /api/pay/plan is answered by handlePlan / planForHolder in pay.mjs: the
// holder is the signed-in account (u:<sub>) or the buyer cookie's guest id
// (g:<hash>) — the same id orders and grants are written under. Reading the
// bare session sub (or nothing, for guests) returned free to every paying
// visitor; do not bring that query back here.

// Cloud allowance for POST /api/enhance: which tier reads, and how many pages
// the account may still spend. Returns null when the account has no cloud
// entitlement (403 page_allowance_exhausted / upgrade).
export async function cloudAllowance(env, accountId) {
  const now = new Date().toISOString();
  const rows = await env.DB.prepare(
    "SELECT tier_id, kind, pages_total, pages_used, status, period_end FROM entitlements WHERE account_id = ?1",
  )
    .bind(accountId)
    .all();
  let pack = null;
  let sub = null;
  for (const row of rows.results ?? []) {
    if (row.status === "refunded") continue;
    if (row.kind === "pack") pack = pack ?? row;
    if (row.kind === "subscription" && (row.status === "active" || row.status === "canceled")) {
      if (!row.period_end || row.period_end > now) sub = sub ?? row;
    }
  }
  const stillActive = (r) => r.status === "active" || r.status === "canceled" || r.status === "canceling";
  const remaining = (r) => Math.max(0, r.pages_total - r.pages_used);
  if (sub && remaining(sub) > 0) return { tier: sub.tier_id, pagesRemaining: remaining(sub), row: sub, source: "subscription" };
  if (pack && remaining(pack) > 0) return { tier: "boost-pack", pagesRemaining: remaining(pack), row: pack, source: "pack" };
  return null;
}

export { subscriptionEntitlement };
