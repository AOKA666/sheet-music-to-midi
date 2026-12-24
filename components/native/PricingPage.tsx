// The pricing page: the contract's plans as cards with a billing toggle, the
// approved comparison table (the recommended column tinted), the checkout
// note, and the billing FAQ. Prices and tier facts come from lib/pricing.ts —
// the mirror of the pricing contract — so a card can never drift from what
// checkout charges; the words come from content/pricing.json.

import type { ReactNode } from "react";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { PageHead } from "./parts";
import { RichText } from "../../lib/rich-text";
import { Plans, PlanCard, Faq } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";
import { PlanState, type PlanStateCopy } from "./PricingPlanState";
import {
  FREE_TIER,
  BOOST_PACK,
  PRO_MONTH,
  PRO_YEAR,
  STUDIO_MONTH,
  STUDIO_YEAR,
  type PlanTier,
} from "../../lib/pricing";

type CompareTable = {
  caption?: string;
  columns: string[];
  rows: { label: string; cells: string[] }[];
  observedAt?: string;
};

type PricingSection = {
  id: string;
  title: string;
  body?: string;
  items?: { title: string; body: string }[];
  table?: CompareTable;
};

type PricingContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string }[];
  sections?: PricingSection[];
  faq?: { question: string; answer: string }[];
};

export function PricingPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const t = uiStringsFor(config.language);
  const c = content as unknown as PricingContent;
  const sections = c.sections ?? [];
  const plans = sections.find((s) => s.id === "plans");
  const compare = sections.find((s) => s.id === "compare");
  const checkout = sections.find((s) => s.id === "checkout");
  const items = plans?.items ?? [];
  const freeCta = c.ctas?.[0] ?? { label: "Convert free on my device", href: "/" };
  const itemBody = (index: number): ReactNode =>
    items[index]?.body ? (
      <p className="ss-plan-copy">
        <RichText text={items[index].body as string} />
      </p>
    ) : null;

  const checkoutAction = (tier: PlanTier, label: string, filled: boolean): ReactNode => (
    <a
      className={filled ? "ss-primary" : "ss-secondary"}
      href={tier.checkout}
      data-shipsite-checkout
      data-product={tier.id}
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer={tier.id}
    >
      {label}
    </a>
  );

  const planCopy: PlanStateCopy = {
    freeLine: t.planFreeLine,
    paidPackLine: t.planPackLine,
    paidSubLine: t.planSubLine,
    payOkTitle: t.payOkTitle,
    payOkBody: t.payOkBody,
    payOkCta: t.payOkCta,
    payErrTitle: t.payErrTitle,
    payErrBody: t.payErrBody,
    payErrCta: t.payErrCta,
  };

  // The refund FAQ answer names the refund policy page: that phrase is the link.
  const withRefundLink = (answer: string): ReactNode => {
    const marker = "refund policy page";
    const at = answer.indexOf(marker);
    if (at < 0) return <RichText text={answer} />;
    return (
      <>
        {answer.slice(0, at)}
        <a href="/refund/">refund policy page</a>
        {answer.slice(at + marker.length)}
      </>
    );
  };
  const faqItems = (c.faq ?? []).map((item, index) => ({
    question: item.question,
    answer: withRefundLink(item.answer),
    key: `faq-${index}`,
  }));

  return (
    <PageShell path={route.path}>
      <PageHead title={c.h1 ?? "Pricing"} lastModified={route.lastModified} />
      <div className="ss-pricing">
        <PlanState copy={planCopy} />

        <section id={plans?.id ?? "plans"} aria-labelledby="plans-h">
          <h2 className="ss-pricing-h2" id="plans-h">
            {plans?.title ?? "Plans"}
          </h2>
          {plans?.body ? (
            <p className="ss-pricing-lead">
              <RichText text={plans.body} />
            </p>
          ) : null}
          <Plans
            periods={{ month: t.billingMonthly, year: t.billingYearly, label: t.billingLabel }}
            defaultPeriod="month"
          >
            <PlanCard
              name={FREE_TIER.name}
              price={FREE_TIER.priceLabel}
              period={FREE_TIER.period}
              features={FREE_TIER.features}
              action={
                <a className="ss-secondary" href={freeCta.href}>
                  {freeCta.label}
                </a>
              }
            />
            <PlanCard
              name={BOOST_PACK.name}
              price={BOOST_PACK.priceLabel}
              period={BOOST_PACK.period}
              terms={BOOST_PACK.terms}
              features={BOOST_PACK.features}
              action={checkoutAction(BOOST_PACK, t.buyBoost, false)}
            >
              {itemBody(0)}
            </PlanCard>
            <PlanCard
              name={
                <>
                  {PRO_MONTH.name}
                  <span className="ss-plan-rec">{t.recommendedBadge}</span>
                </>
              }
              price={PRO_MONTH.priceLabel}
              period={PRO_MONTH.period}
              terms={PRO_MONTH.terms}
              features={PRO_MONTH.features}
              featured
              billing="month"
              action={checkoutAction(PRO_MONTH, t.buyPro, true)}
            >
              {itemBody(1)}
            </PlanCard>
            <PlanCard
              name={
                <>
                  {PRO_YEAR.name}
                  <span className="ss-plan-rec">{t.recommendedBadge}</span>
                </>
              }
              price={PRO_YEAR.priceLabel}
              period={PRO_YEAR.period}
              terms={PRO_YEAR.terms}
              features={PRO_YEAR.features}
              featured
              billing="year"
              action={checkoutAction(PRO_YEAR, t.buyProYear, true)}
            >
              {itemBody(2)}
            </PlanCard>
            <PlanCard
              name={STUDIO_MONTH.name}
              price={STUDIO_MONTH.priceLabel}
              period={STUDIO_MONTH.period}
              terms={STUDIO_MONTH.terms}
              features={STUDIO_MONTH.features}
              billing="month"
              action={checkoutAction(STUDIO_MONTH, t.buyStudio, false)}
            >
              {itemBody(3)}
            </PlanCard>
            <PlanCard
              name={STUDIO_YEAR.name}
              price={STUDIO_YEAR.priceLabel}
              period={STUDIO_YEAR.period}
              terms={STUDIO_YEAR.terms}
              features={STUDIO_YEAR.features}
              billing="year"
              action={checkoutAction(STUDIO_YEAR, t.buyStudioYear, false)}
            >
              {itemBody(4)}
            </PlanCard>
          </Plans>
          <p className="ss-plans-note">{t.checkoutNote}</p>
        </section>

        {c.heroText ? (
          <div className="ss-pricing-open">
            <p>
              <RichText text={c.heroText} />
            </p>
          </div>
        ) : null}

        {compare ? (
          <section id={compare.id} aria-labelledby={`${compare.id}-h`}>
            <h2 className="ss-pricing-h2" id={`${compare.id}-h`}>
              {compare.title}
            </h2>
            {compare.body ? (
              <p className="ss-pricing-lead">
                <RichText text={compare.body} />
              </p>
            ) : null}
            {compare.table ? (
              <>
                <div className="ss-scroll">
                  <table className="ss-compare">
                    {compare.table.caption ? <caption>{compare.table.caption}</caption> : null}
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="ss-visually-hidden">What you get</span>
                        </th>
                        {compare.table.columns.map((column) => (
                          <th scope="col" key={column}>
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {compare.table.rows.map((row) => (
                        <tr key={row.label}>
                          <th scope="row">{row.label}</th>
                          {row.cells.map((cell, index) => (
                            <td key={index} className={index === 1 ? "ss-compare-pro" : undefined}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {compare.table.observedAt ? (
                  <p className="ss-compare-note">
                    Checked <time dateTime={compare.table.observedAt}>{compare.table.observedAt}</time> against the
                    plans above.
                  </p>
                ) : null}
              </>
            ) : null}
          </section>
        ) : null}

        {checkout ? (
          <section id={checkout.id} aria-labelledby={`${checkout.id}-h`}>
            <h2 className="ss-pricing-h2" id={`${checkout.id}-h`}>
              {checkout.title}
            </h2>
            {checkout.body ? (
              <p className="ss-pricing-lead">
                <RichText text={checkout.body} />
              </p>
            ) : null}
            <div className="ss-pricing-buy">
              {checkoutAction(BOOST_PACK, t.buyBoost, false)}
              {checkoutAction(PRO_MONTH, t.buyPro, true)}
              {checkoutAction(STUDIO_MONTH, t.buyStudio, false)}
            </div>
          </section>
        ) : null}

        {faqItems.length ? (
          <section className="ss-pricing-faq" id="billing-questions" aria-labelledby="billing-questions-h">
            <h2 className="ss-pricing-h2" id="billing-questions-h">
              {t.pricingFaqTitle}
            </h2>
            <Faq items={faqItems} />
          </section>
        ) : null}
      </div>
    </PageShell>
  );
}
