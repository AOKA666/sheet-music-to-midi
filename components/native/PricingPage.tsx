// Pricing: the page states plainly that the converter is free and that paid
// plans are not on sale yet, then the approved sections in the drawing's order:
// a group of cards for what a plan would add, the market's prices as a table,
// a group of cards for how a purchase would work, and the FAQ. No card carries
// a checkout control: sales are paused, so the page names what a plan would
// add instead of selling one.

import { Cards, Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { CopyTable, FaqList, PageHead, type CSection } from "./parts";
import { RichText } from "../../lib/rich-text";

type PricingContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
  ctas?: { label?: string; href?: string }[];
};

/** A card of the page's own groups: a title, its prose, and nothing else. */
function InfoCard({ title, body }: { title?: string; body?: string }) {
  return (
    <article className="ss-info-card">
      {title ? <h3 className="ss-info-card-title">{title}</h3> : null}
      <p className="ss-info-card-body">
        <RichText text={body ?? ""} />
      </p>
    </article>
  );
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
  const cta = c.ctas?.[0];

  // The market's prices are the one comparison the page carries, so they stay a
  // real table: the names, the amounts and the units in the approved copy.
  const marketSection = sections.find((section) => section.table);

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

      {sections.map((section) => {
        if (section.id === marketSection?.id) {
          return (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              lead={section.body}
              band
              className="ss-section--market"
            >
              <div className="ss-body">
                {section.table ? <CopyTable table={section.table} /> : null}
                {section.items?.length ? (
                  <div className="ss-set ss-set--notes">
                    {section.items.map((item, index) => (
                      <div className="ss-note-item" key={item.title ?? index}>
                        {item.title ? <h3 className="ss-note-title">{item.title}</h3> : null}
                        <p className="ss-note-body">
                          <RichText text={item.body ?? ""} />
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </Section>
          );
        }

        // The other approved sections are groups of cards: three entitlements,
        // then three notes on how a purchase would work.
        return (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            lead={section.body}
            className="ss-section--cards"
          >
            {section.items?.length ? (
              <Cards>
                {section.items.map((item, index) => (
                  <InfoCard key={item.title ?? index} title={item.title} body={item.body} />
                ))}
              </Cards>
            ) : null}
          </Section>
        );
      })}

      {faq.length ? (
        <Section id="questions" title={label(t, "faqTitle", "Questions about plans")} band>
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="back-to-converter" className="ss-closing">
        <div className="ss-closing-action">
          <a className="ss-primary" href="/#converter">
            {cta?.label ?? label(t, "ctaAgain", "Read a score now")}
          </a>
        </div>
      </Section>
    </PageShell>
  );
}
