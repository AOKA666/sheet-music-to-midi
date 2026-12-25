// The pages' mirror of the site's pricing contract (monetization/1.3).
// backend/plans.mjs is the source of truth — the Worker serves the same facts
// at /api/pay/plan and checkout charges with Waffo products created from the
// same table — so no page hardcodes a price or a tier id. Change a number
// here only together with backend/plans.mjs and the store's products.

export type PlanTier = {
  id: string;
  name: string;
  priceUsd: number;
  priceLabel: string;
  period: string;
  billing: "month" | "year" | null;
  terms: string;
  features: string[];
  checkout: string;
};

// The free tier: the conversion runs on the visitor's own device, and the
// contract's free limits are the ones /api/pay/plan serves anonymously.
export const FREE_TIER: PlanTier = {
  id: "free",
  name: "Free",
  priceUsd: 0,
  priceLabel: "$0",
  period: "always",
  billing: null,
  terms: "",
  features: [
    "Reads in your browser — your files never leave your device",
    "Listen to the result and download a standard .mid file",
    "10 pages per month, draft accuracy, scores up to 5 pages",
  ],
  checkout: "",
};

// The entry offer: the lowest-friction paid way in, a one-time pack.
export const BOOST_PACK: PlanTier = {
  id: "boost-pack",
  name: "Boost Pack",
  priceUsd: 5,
  priceLabel: "$5",
  period: "once",
  billing: null,
  terms: "One payment — the pages never expire.",
  features: [
    "Boosted cloud reading: two engine passes, fewer wrong notes",
    "20 cloud pages, never expire",
    "Scores up to 30 pages",
  ],
  checkout: "/api/pay/checkout?plan=boost-pack",
};

// The free draft reads at most the contract's free score length — 5 pages
// (backend/plans.mjs TIERS.free.limits.max_pages_per_score, the same number
// /api/pay/plan serves). The tool's reader stops there and points at the
// Boost Pack for longer scores.
export const MAX_FREE_PAGES = 5;

const PRO_FEATURES = [
  "100 cloud pages per month",
  "Scores up to 30 pages, priority processing",
  "Full .mid download of the whole score",
];

export const PRO_MONTH: PlanTier = {
  id: "pro",
  name: "Pro",
  priceUsd: 9,
  priceLabel: "$9",
  period: "per month",
  billing: "month",
  terms: "Billed monthly — cancel anytime.",
  features: PRO_FEATURES,
  checkout: "/api/pay/checkout?plan=pro",
};

// Yearly plans show their monthly equivalent as the big figure; the item copy
// (content/pricing.json) carries what is actually charged today ($90 once a
// year), so the card adds only what the yearly variant changes — the monthly
// features are not repeated here or on the page twice.
export const PRO_YEAR: PlanTier = {
  id: "pro-annual",
  name: "Pro",
  priceUsd: 90,
  priceLabel: "$7.50",
  period: "per month",
  billing: "year",
  terms: "Billed once a year — cancel anytime.",
  features: ["Everything in the monthly Pro plan"],
  checkout: "/api/pay/checkout?plan=pro-annual",
};

const STUDIO_FEATURES = [
  "Everything in the $9 plan",
  "350 cloud pages per month",
  "Batch upload: up to 10 scores at once",
  "Licensed for commercial use in your arrangements",
];

export const STUDIO_MONTH: PlanTier = {
  id: "studio",
  name: "Studio",
  priceUsd: 29,
  priceLabel: "$29",
  period: "per month",
  billing: "month",
  terms: "Billed monthly — cancel anytime.",
  features: STUDIO_FEATURES,
  checkout: "/api/pay/checkout?plan=studio",
};

export const STUDIO_YEAR: PlanTier = {
  id: "studio-annual",
  name: "Studio",
  priceUsd: 290,
  priceLabel: "$24.17",
  period: "per month",
  billing: "year",
  terms: "Save $58 a year versus paying monthly.",
  features: ["Everything in the monthly Studio plan"],
  checkout: "/api/pay/checkout?plan=studio-annual",
};

// The recommended plan the pricing page bands: the contract's most_popular.
export const RECOMMENDED_TIER_ID = "pro";

export function planDisplayName(tierId: string): string {
  const base = tierId.replace("-annual", "");
  if (base === "boost-pack") return "Boost Pack";
  if (base === "pro") return "Pro";
  if (base === "studio") return "Studio";
  return "Free";
}
