// The Sheet Music Maker guide: a content page in the same family as the
// converter page — the same header, footer, type, palette and Section kit, no
// tool of its own, no sign-in, no upload. The approved words render as they
// are; the converter stays the page's primary action, because the reader this
// guide serves already holds a printed score to convert.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { label } from "../../lib/labels";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, PageHead, type CSection } from "./parts";

type SheetMusicMakerContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
};

export function SheetMusicMakerPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as SheetMusicMakerContent;
  const faq = c.faq ?? [];
  const ctas = c.ctas ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? "Sheet Music Maker"}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <ContentSections sections={c.sections ?? []} />

      {faq.length ? (
        <Section
          id="sheet-music-maker-faq"
          title={label(config, "faqTitle", "Questions about sheet music makers")}
          band
          className="ss-section--sheet-music-maker-faq"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="sheet-music-maker-close" className="ss-closing">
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
