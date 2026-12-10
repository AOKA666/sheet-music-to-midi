"use client";

import { useState } from "react";
import { annualMonthlyEquivalent, annualSavingPct, money, TIERS, type Tier } from "../../lib/pricing";
import type { UiStrings } from "../../lib/ui-strings";

function CheckoutLink({
  tier,
  period,
  t,
}: {
  tier: Tier;
  period: "monthly" | "annual";
  t: UiStrings;
}) {
  const id = period === "annual" && tier.annualId ? tier.annualId : tier.monthlyId;
  const price =
    period === "annual" && tier.annual !== null ? tier.annual : tier.monthly;
  const label =
    tier.oncePrice !== undefined
      ? `${t.choosePlan} ${tier.name} — ${money(tier.oncePrice)} ${tier.unit}`
      : `${t.choosePlan} ${tier.name} — ${money(price)} ${period === "annual" ? t.perYearShort : t.perMonthShort}`;
  return (
    <a
      className={tier.recommended ? "ss-btn ss-btn--accent ss-plan-buy" : "ss-btn ss-plan-buy"}
      href={`/api/pay/checkout?plan=${encodeURIComponent(id)}`}
      data-shipsite-checkout
      data-product={id}
    >
      {label}
    </a>
  );
}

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
// place. Each paid plan's button is its own checkout, never a trip to this page.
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
              <CheckoutLink tier={tier} period={tier.oncePrice !== undefined ? "monthly" : period} t={t} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
