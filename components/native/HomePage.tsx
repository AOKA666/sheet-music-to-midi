import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { InlineText } from "./InlineText";
import { PageSections } from "./PageSections";
import { ScoreToMidi } from "./ScoreToMidi";

// The home page: the marker band carries the headline and the reader itself,
// the way the approved first-screen comp draws it. Everything else on the page
// answers the questions that come after a visitor has seen their own draft.
export function HomePage({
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
  const heroText = content.heroText ?? "";
  const sentences = heroText.split(/(?<=\.)\s+/);
  const lead = sentences[0] ?? heroText;
  const support = sentences.slice(1).join(" ").trim();

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipLink}
      </a>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <section className="ss-hero" id="score-tool">
          <div className="ss-wrap">
            <div className="ss-hero-copy">
              <h1>{h1}</h1>
              <p className="ss-hero-lead">{lead}</p>
            </div>
            <ScoreToMidi t={t} />
            {support ? <p className="ss-hero-note">{support}</p> : null}
          </div>
        </section>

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
          <a className="ss-btn ss-btn--accent ss-end-action" href="#score-tool">
            {t.backToTool}
          </a>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
