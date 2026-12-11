// Pricing: the page states plainly that the converter is free and that paid
// plans are not on sale yet, then the approved sections in the owner's order,
// then the FAQ, and a closing that comes back to the tool. No card carries a
// checkout control: sales are paused, so each plan states its status instead.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ContentSections, FaqList, PageHead, type CSection } from "./parts";
import { RichText } from "../../lib/rich-text";

type PricingContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
  ctas?: { label?: string; href?: string }[];
};

/** The one price each plan states, with its period. Nothing is invented: the
 *  amount and the period are read out of the approved copy. */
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
  const faq = c.faq ?? [];

  // The plan list is the section whose items each name a plan. It keeps its own
  // id and its own title: the cards are composed inside that section, not
  // instead of it.
  const plansSection = sections.find(
    (section) => section.id === "plans" || section.items?.some((item) => !!planPrice(item.body)),
  );
  const planItems = plansSection?.items ?? [];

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

      {plansSection ? (
        <Section id={plansSection.id} title={plansSection.title}>
          {planItems.length ? (
            <div className="ss-plans">
              {planItems.map((plan, index) => {
                const price = planPrice(plan.body);
                return (
                  <article
                    key={plan.title ?? index}
                    className={index === 0 ? "ss-plan ss-plan--lead" : "ss-plan"}
                  >
                    <h3 className="ss-plan-name">{plan.title}</h3>
                    {price ? (
                      <p className="ss-plan-price">
                        {price.headline}
                        <span className="ss-plan-period">
                          {price.period === "one-off"
                            ? " one-off"
                            : `/ ${price.period === "a month" ? "month" : "year"}`}
                        </span>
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
          ) : plansSection.body ? (
            <RichText text={plansSection.body} />
          ) : null}
        </Section>
      ) : null}

      <ContentSections
        sections={sections}
        skip={plansSection ? [plansSection.id] : []}
        bandFrom={1}
      />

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
