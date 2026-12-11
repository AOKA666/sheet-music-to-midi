import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { InlineText } from "./InlineText";
import { PageSections } from "./PageSections";
import { PlanCards } from "./PlanCards";
import { ResultsCount } from "./ResultsCount";

// Pricing: the plans are the object of the page and sit under the headline, the
// detail the copy carries follows in its own order, and the FAQ closes it.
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
  const h1 = (content as PageContent & { h1?: string }).h1 ?? content.title;

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipLink}
      </a>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <section className="ss-doc-band">
          <div className="ss-wrap">
            <h1 className="ss-doc-title">{h1}</h1>
            {content.heroText ? (
              <p className="ss-doc-lead">
                <InlineText text={content.heroText} />
              </p>
            ) : null}
          </div>
        </section>

        <div className="ss-wrap ss-pricing">
          <PlanCards t={t} />
          <ResultsCount t={t} />
        </div>

        <PageSections sections={content.sections} checkedLabel={t.checkedLabel} />

        {content.faq?.length ? (
          <section className="ss-section" id="faq">
            <div className="ss-wrap">
              <div className="ss-section-body">
                <h2>{t.faqTitle}</h2>
                <div className="ss-faq">
                  {content.faq.map((item) => (
                    <details key={item.question}>
                      <summary>{item.question}</summary>
                      <p>
                        <InlineText text={item.answer} />
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <div className="ss-wrap ss-end-wrap">
          <a className="ss-btn ss-btn--accent ss-end-action" href="/#score-tool">
            {t.readFree}
          </a>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
