// Contact: the message form is the page's subject. It opens the page, states
// what to include in three short lines, and the sections beside it name the
// reply route and the two things the owner cannot do.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ContactForm } from "./ContactForm";
import { ItemGrid, PageHead, StepList, type CSection } from "./parts";
import { PageShell } from "./PageShell";
import { RichText } from "../../lib/rich-text";

type ContactContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
};

export function ContactPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as ContactContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const sections = c.sections ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? label(t, "contactTitle", "Contact")}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <div className="ss-contact-layout">
        <div className="ss-contact-form-wrap" id="message-form">
          <div className="ss-contact-card">
            <ContactForm t={t} />
          </div>
        </div>

        <div className="ss-contact-aside">
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-h`}>
              <h2 className="ss-contact-aside-title" id={`${section.id}-h`}>
                {section.title}
              </h2>
              {section.body ? (
                <p className="ss-lead">
                  <RichText text={section.body} />
                </p>
              ) : null}
              {section.items?.length ? <ItemGrid items={section.items} /> : null}
              {section.steps?.length ? <StepList steps={section.steps} /> : null}
            </section>
          ))}
        </div>
      </div>

      <Section id="back-to-converter" className="ss-closing">
        <div className="ss-closing-action">
          <a className="ss-secondary" href="/#converter">
            {label(t, "ctaAgain", "Read a score now")}
          </a>
        </div>
      </Section>
    </PageShell>
  );
}
