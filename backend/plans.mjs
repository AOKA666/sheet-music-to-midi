// The pricing contract as the Worker serves it at GET /api/pay/plan.
// The same numbers are written once for the pages in lib/pricing.ts; this copy
// exists because the Worker bundle cannot import TypeScript. Change both
// together, never one.
export const PLANS = [
  {
    id: "free",
    name: "Free",
    price: { amount_usd: 0, period: "none" },
    limits: { cloud_pages_per_month: 0, pages_per_score: 12, batch: 1 },
    entitlements: [
      "12 pages per score, read on your device",
      "Play the draft and export a MIDI file",
      "No sign-in, no limit on how many scores a day",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: { amount_usd: 9.99, period: "month", annual_usd: 99 },
    limits: { cloud_pages_per_month: 120, pages_per_score: 120, batch: 10 },
    entitlements: [
      "120 cloud pages a month",
      "The cloud lane runs both reading engines and keeps the better one",
      "MusicXML beside the MIDI file",
      "Batch up to 10 scores at a time",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    price: { amount_usd: 19.99, period: "month", annual_usd: 199 },
    limits: { cloud_pages_per_month: 260, pages_per_score: 260, batch: 40 },
    entitlements: [
      "260 cloud pages a month",
      "The cloud lane runs both reading engines and keeps the better one",
      "MusicXML beside the MIDI file",
      "Batch up to 40 scores at a time",
    ],
  },
  {
    id: "pass",
    name: "48-Hour Pass",
    price: { amount_usd: 4.99, period: "once" },
    limits: { cloud_pages_per_month: 60, pages_per_score: 60, batch: 1, hours: 48 },
    entitlements: [
      "60 cloud pages inside 48 hours",
      "Paid once, no renewal",
      "Ends by itself after 48 hours",
    ],
  },
];

/** What GET /api/pay/plan answers: every tier's allowance, the free one included. */
export function planPayload(env) {
  return {
    plan: "free",
    currency: "usd",
    // The owner has paused sales (public_sales: false in the pricing contract):
    // no checkout is opened and no buy control is shown anywhere on the site.
    sales: "paused",
    project: env.SHIPSITE_PROJECT_ID ?? "",
    plans: PLANS,
  };
}
