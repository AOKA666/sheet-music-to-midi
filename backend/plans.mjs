// The pricing contract as the Worker serves it at GET /api/pay/plan.
//
// The contract (monetization/1.3) has no paid tier: monetization_model is
// ad_supported, tiers is empty and public_sales is paused. So there is no
// price, no allowance and no entitlement list to publish here — the Worker
// answers with the shape a client expects and says plainly that nothing is
// for sale. lib/pricing.ts holds the same facts for the pages; change both
// together, never one.
export const PLANS = [];

/** What GET /api/pay/plan answers: the site's real offer, with no tier to buy. */
export function planPayload(env) {
  return {
    plan: "free",
    currency: "usd",
    // The owner has paused sales (public_sales: false in the pricing contract):
    // no checkout is opened and no buy control is shown anywhere on the site.
    sales: "paused",
    project: env.SHIPSITE_PROJECT_ID ?? "",
    // The one plan that exists: everything runs on the visitor's own device,
    // with no page limit, no export cap and no account.
    plans: [
      {
        id: "free",
        name: "Free",
        price: { amount_usd: 0, period: "none" },
        limits: { cloud_pages_per_month: 0, pages_per_score: null, batch: 1 },
        entitlements: [
          "Every page of the score, read on your own device",
          "Play the draft and export a MIDI file",
          "No sign-in, and no card to read a score",
        ],
      },
    ],
  };
}
