// Service availability: a short official notice, not a pricing page — the
// pricing contract has no paid tier, so no price table, plan card, index or
// checkout control belongs here. The hero, then the two sections as one prose
// flow in the reading measure, links out set as underlined text.

import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { PageHead, type CSection } from "./parts";
import { RichText } from "../../lib/rich-text";

type PricingContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
};

export function PricingPage({
  content,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as PricingContent;
  const sections = c.sections ?? [];
  const first = sections[0]?.id;

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? "Service Availability"}
        lead={c.heroText}
        lastModified={route.lastModified}
      />
      <div className="ss-avail">
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            aria-labelledby={`${section.id}-h`}
            className="ss-avail-section"
          >
            <h2 className="ss-avail-h2" id={`${section.id}-h`}>
              {section.title}
            </h2>
            {section.body ? (
              <p
                className={
                  section.id === first
                    ? "ss-avail-text ss-avail-text--lead"
                    : "ss-avail-text"
                }
              >
                <RichText text={section.body} />
              </p>
            ) : null}
          </section>
        ))}
      </div>
    </PageShell>
  );
}
