"use client";

import { useState } from "react";
import { annualMonthlyEquivalent, annualSavingPct, money, priceOf, TIERS, type Tier } from "../../lib/pricing";
import type { UiStrings } from "../../lib/ui-strings";

function PriceLines({
  tier,
  period,
  t,
}: {
  tier: Tier;
  period: "monthly" | "annual";
  t: UiStrings;
}) {
  if (tier.free) {
    return (
      <>
        <p className="ss-plan-price">
          <span className="ss-plan-amount">{money(0)}</span>
        </p>
        <p className="ss-plan-terms">{t.perForever}</p>
      </>
    );
  }
  if (tier.oncePrice !== undefined) {
    return (
      <>
        <p className="ss-plan-price">
          <span className="ss-plan-amount">{money(tier.oncePrice)}</span>
          <span className="ss-plan-unit"> {t.perOnce}</span>
        </p>
        <p className="ss-plan-terms">{t.perOnceNote}</p>
      </>
    );
  }
  if (period === "annual" && tier.annual !== null) {
    const equivalent = annualMonthlyEquivalent(tier) ?? tier.monthly;
    const saving = annualSavingPct(tier);
    return (
      <>
        <p className="ss-plan-price">
          <span className="ss-plan-amount">{money(equivalent)}</span>
          <span className="ss-plan-unit"> {t.perMonthShort}</span>
        </p>
        <p className="ss-plan-terms">
          {money(tier.annual)} {t.perYearBilled}
          {saving ? ` · ${t.savePct.replace("{pct}", String(saving))}` : ""}
        </p>
      </>
    );
  }
  return (
    <>
      <p className="ss-plan-price">
        <span className="ss-plan-amount">{money(tier.monthly)}</span>
        <span className="ss-plan-unit"> {t.perMonthShort}</span>
      </p>
      <p className="ss-plan-terms">{t.perMonthNote}</p>
    </>
  );
}

// The four plans of the pricing contract, the monthly/yearly twin switching in
// place. Sales are paused while the site launches free first: a paid plan shows
// its price and reads "Not on sale yet", with nothing to buy today.
export function PlanCards({ t }: { t: UiStrings }) {
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");

  return (
    <div className="ss-plans" data-period={period}>
      <div className="ss-plans-toggle" role="group" aria-label={t.billingToggle}>
        <button
          type="button"
          className="ss-toggle-option"
          aria-pressed={period === "monthly"}
          onClick={() => setPeriod("monthly")}
        >
          {t.billingMonthly}
        </button>
        <button
          type="button"
          className="ss-toggle-option"
          aria-pressed={period === "annual"}
          onClick={() => setPeriod("annual")}
        >
          {t.billingAnnual}
        </button>
      </div>

      <ul className="ss-plan-grid">
        {TIERS.map((tier) => (
          <li
            key={tier.id}
            className={`ss-plan${tier.recommended ? " is-recommended" : ""}`}
            data-plan={tier.id}
          >
            <div className="ss-plan-head">
              <h2 className="ss-plan-name">{tier.name}</h2>
              {tier.recommended ? (
                <p className="ss-plan-tag">{t.recommended}</p>
              ) : null}
            </div>
            <PriceLines tier={tier} period={period} t={t} />
            <p className="ss-plan-blurb">{tier.blurb}</p>
            <ul className="ss-plan-features">
              {tier.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            {tier.free ? (
              <a className="ss-btn ss-plan-buy" href="/#score-tool">
                {t.readFree}
              </a>
            ) : (
              <>
                <a
                  className="ss-btn ss-plan-buy"
                  data-when="monthly"
                  style={period === "annual" ? { display: "none" } : undefined}
                  href={`/api/pay/checkout?plan=${tier.monthlyId}`}
                  data-shipsite-checkout
                  data-product={tier.monthlyId}
                >
                  {t.buyTier
                    .replace("{plan}", tier.name)
                    .replace(
                      "{price}",
                      `${money(priceOf(tier, "monthly"))} ${tier.oncePrice !== undefined ? t.perOnce : t.perMonthShort}`,
                    )}
                </a>
                {tier.annualId ? (
                  <a
                    className="ss-btn ss-plan-buy"
                    data-when="annual"
                    style={period === "annual" ? undefined : { display: "none" }}
                    href={`/api/pay/checkout?plan=${tier.annualId}`}
                    data-shipsite-checkout
                    data-product={tier.annualId}
                  >
                    {t.buyTier
                      .replace("{plan}", tier.name)
                      .replace("{price}", `${money(priceOf(tier, "annual"))} ${t.perYearShort}`)}
                  </a>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
