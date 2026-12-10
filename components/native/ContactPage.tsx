import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { InlineText } from "./InlineText";
import { PageSections } from "./PageSections";

// Contact: the form is what the visitor came for, so it holds the first screen
// beside the short list of what makes a message actionable.
export function ContactPage({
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

        <div className="ss-wrap ss-contact-wrap">
          <div className="ss-contact-grid">
            <ContactForm t={t} />
            <aside className="ss-aside">
              <h2>{t.contactAsideTitle}</h2>
              <p>{t.contactAsideLead}</p>
              <ul>
                <li>{t.contactAsideOne}</li>
                <li>{t.contactAsideTwo}</li>
                <li>{t.contactAsideThree}</li>
              </ul>
            </aside>
          </div>
        </div>

        <PageSections sections={content.sections} checkedLabel={t.checkedLabel} />

        <div className="ss-wrap ss-end-wrap">
          <a className="ss-btn ss-btn--accent ss-end-action" href="/#score-tool">
            {t.backToTool}
          </a>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
