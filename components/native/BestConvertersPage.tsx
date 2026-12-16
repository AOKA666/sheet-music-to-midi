// The "best sheet music to MIDI converters" comparison page: a content page in
// the same family as the other guides — the same header, footer, type, palette
// and Section kit, no tool of its own, no sign-in, no upload. The approved
// words render as they are; the converter stays the page's primary action.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { label } from "../../lib/labels";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, PageHead, type CSection } from "./parts";

type BestConvertersContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
};

export function BestConvertersPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as BestConvertersContent;
  const faq = c.faq ?? [];
  const ctas = c.ctas ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? "Best sheet music to MIDI converters"}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <ContentSections sections={c.sections ?? []} />

      {faq.length ? (
        <Section
          id="best-converters-faq"
          title={label(config, "faqTitle", "Questions about MIDI converters")}
          band
          className="ss-section--best-converters-faq"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="best-converters-close" className="ss-closing">
        <div className="ss-closing-action">
          {ctas.map((cta, i) => (
            <a
              key={cta.href ?? i}
              className={cta.primary || i === 0 ? "ss-primary" : "ss-secondary"}
              href={cta.href ?? "/"}
            >
              {cta.label}
            </a>
          ))}
        </div>
      </Section>
    </PageShell>
  );
}
