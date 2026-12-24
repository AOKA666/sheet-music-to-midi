// Contact: the message form is the page's action surface. On a desktop it
// sits beside the reading, and its column carries the "What to expect"
// section below the card, so the two columns finish together and neither is
// left half empty. On a phone the form leads, because most visitors arrive
// straight from a failed conversion.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ContactForm } from "./ContactForm";
import { ItemGrid, PageHead, type CSection } from "./parts";
import { PageShell } from "./PageShell";
import { RichText } from "../../lib/rich-text";

type ContactContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
};

const PLACED = [
  "conversion",
  "what-to-write",
  "corrections",
  "what-this-site-cannot-help-with",
  "reply",
  "privacy-requests",
];

function SectionBlock({
  section,
  lead = false,
  className,
}: {
  section?: CSection;
  lead?: boolean;
  className?: string;
}) {
  if (!section) return null;
  return (
    <section id={section.id} aria-labelledby={`${section.id}-h`} className={className}>
      <h2 className="ss-contact-h2" id={`${section.id}-h`}>
        {section.title}
      </h2>
      {section.body ? (
        <p className={lead ? "ss-contact-text ss-contact-text--lead" : "ss-contact-text"}>
          <RichText text={section.body} />
        </p>
      ) : null}
      {section.items?.length ? <ItemGrid items={section.items} /> : null}
    </section>
  );
}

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
  const byId = new Map(sections.map((section) => [section.id, section]));
  const rest = sections.filter((section) => !PLACED.includes(section.id));

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? label(t, "contactTitle", "Contact")}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <div className="ss-contact-layout">
        <div className="ss-contact-prose">
          {byId.has("conversion") ? <SectionBlock section={byId.get("conversion")} lead /> : null}
          {byId.has("what-to-write") ? <SectionBlock section={byId.get("what-to-write")} /> : null}
          {byId.has("corrections") ? <SectionBlock section={byId.get("corrections")} /> : null}
          {byId.has("what-this-site-cannot-help-with") ? (
            <SectionBlock section={byId.get("what-this-site-cannot-help-with")} />
          ) : null}
          {rest.map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}
          {byId.has("privacy-requests") ? (
            <SectionBlock section={byId.get("privacy-requests")} />
          ) : null}
        </div>

        <div className="ss-contact-form-col" id="message-form">
          <div className="ss-contact-card">
            <ContactForm t={t} />
          </div>
          {byId.has("reply") ? <SectionBlock section={byId.get("reply")} /> : null}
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
