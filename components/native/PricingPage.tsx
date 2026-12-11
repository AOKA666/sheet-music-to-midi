// Pricing: the three plans as cards with the price that is in the approved
// copy, the comparison table, then how a read is done, when an upgrade helps,
// billing terms and the FAQ. Sales are paused, so no card carries a checkout
// control: each one states its status instead.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ContentSections, CopyTable, FaqList, PageHead, type CSection, type Item } from "./parts";
import { RichText } from "../../lib/rich-text";

type PricingContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
  ctas?: { label?: string; href?: string }[];
};

const PRICE = /\$\s?\d+(?:\.\d{1,2})?/;

function planPrice(body?: string) {
  if (!body) return null;
  const found = body.match(new RegExp(PRICE.source, "g"));
  if (!found?.length) return null;
  const headline = found[0].replace(/\s+/g, "");
  const rest = found.slice(1);
  const period = /one[- ]off|\bonce\b|single/i.test(body)
    ? "one-off"
    : /year|annual/i.test(body)
      ? "a year"
      : "a month";
  return { headline, rest, period };
}

export function PricingPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as PricingContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const sections = c.sections ?? [];
  const plansSection = sections.find((section) => section.id === "plans" || section.items?.length);
  const faq = c.faq ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? label(t, "pricingTitle", "Pricing")}
        lead={c.heroText}
        aside={
          <p className="ss-small-note">
            {label(
              t,
              "pricingStatus",
              "Paid plans are not on sale yet. The converter on the home page works without an account and without a plan.",
            )}
          </p>
        }
      />

      {plansSection?.items?.length ? (
        <div className="ss-plans" id="plans">
          {plansSection.items.map((plan: Item, index) => {
            const price = planPrice(plan.body);
            return (
              <article key={plan.title ?? index} className={index === 0 ? "ss-plan ss-plan--lead" : "ss-plan"}>
                <h2 className="ss-plan-name">{plan.title}</h2>
                {price ? (
                  <p className="ss-plan-price">
                    {price.headline}
                    <span className="ss-plan-period">{price.period === "a month" || price.period === "a year" ? `/ ${price.period === "a month" ? "month" : "year"}` : "one-off"}</span>
                  </p>
                ) : null}
                {price?.rest.length ? (
                  <p className="ss-plan-note">
                    {price.rest.map((amount) => (
                      <span key={amount}>{amount} </span>
                    ))}
                  </p>
                ) : null}
                <p className="ss-plan-body">
                  <RichText text={plan.body ?? ""} />
                </p>
                <p className="ss-plan-status">
                  <span>{label(t, "notOnSale", "Not on sale yet")}</span>
                </p>
              </article>
            );
          })}
        </div>
      ) : null}

      <ContentSections sections={sections} skip={[plansSection?.id ?? "plans"]} bandFrom={1} />

      {faq.length ? (
        <Section id="questions" title={label(t, "faqTitle", "Questions about plans")} band>
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="back-to-converter" className="ss-closing">
        <div className="ss-closing-action">
          <a className="ss-primary" href="/#converter">
            {label(t, "ctaAgain", "Read a score now")}
          </a>
        </div>
      </Section>
    </PageShell>
  );
}
