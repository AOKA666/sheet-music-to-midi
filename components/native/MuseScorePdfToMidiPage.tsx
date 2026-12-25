// The "MuseScore PDF to MIDI" guide: a content page in the same family as the
// how-to guide — the same header, footer, type, palette and Section kit, no
// tool of its own, no sign-in, no upload, no price. The approved words render
// as they are; the converter stays the page's primary action, because the
// reader this guide serves either exports from MuseScore or arrives with a
// PDF to convert.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { label } from "../../lib/labels";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, PageHead, type CSection } from "./parts";

type MuseScoreContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
};

export function MuseScorePdfToMidiPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as MuseScoreContent;
  const ctas = c.ctas ?? [];
  const faq = c.faq ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? "MuseScore PDF to MIDI"}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <ContentSections sections={c.sections ?? []} />

      {faq.length ? (
        <Section
          id="questions"
          title={label(config, "faqTitle", "Questions about MuseScore PDF to MIDI")}
          className="ss-section--questions"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="musescore-close" className="ss-closing">
        <div className="ss-closing-action">
          {ctas.map((cta, i) => (
            <a
              key={cta.href ?? i}
              className={cta.primary || i === 0 ? "ss-primary" : "ss-secondary"}
              href={cta.href ?? "/pdf-to-midi-converter/"}
            >
              {cta.label}
            </a>
          ))}
        </div>
      </Section>
    </PageShell>
  );
}
