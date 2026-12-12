// Pricing: the page states what the converter actually does and what it
// actually costs — which is nothing — with the site's own record of the last
// seven days' readings beside it, then the approved sections in order: a group
// of cards for what a visitor gets, a group for how the job is sold elsewhere,
// a group for billing, and the FAQ.
//
// No card carries a checkout control and no price appears: the pricing
// contract has no paid tier, so a price on this page would be one the site
// does not charge.

import { Cards, Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { CopyTable, FaqList, PageHead, type CSection } from "./parts";
import { RichText } from "../../lib/rich-text";
import { ResultsCount } from "./ResultsCount";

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

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? label(t, "pricingTitle", "Pricing")}
        lead={c.heroText}
        lastModified={route.lastModified}
        aside={
          <div className="ss-plans-aside">
            {/* The site's own count of the last seven days' completed readings:
                nothing on this page is written by hand. */}
            <ResultsCount t={t} days={7} />
            <p className="ss-plans-note">
              There is no subscription here, so there is nothing to renew and
              nothing to cancel. The <a href="/refund/">refund policy</a> covers
              anything you paid for elsewhere.
            </p>
          </div>
        }
      />

      {sections.map((section) => (
        <Section
          key={section.id}
          id={section.id}
          title={section.title}
          lead={section.body}
          className="ss-section--cards"
        >
          {section.table ? <CopyTable table={section.table} /> : null}
          {section.items?.length ? (
            <Cards>
              {section.items.map((item, index) => (
                <InfoCard key={item.title ?? index} title={item.title} body={item.body} />
              ))}
            </Cards>
          ) : null}
        </Section>
      ))}

      {faq.length ? (
        <Section id="questions" title={label(t, "faqTitle", "Questions about the tool")} band>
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
