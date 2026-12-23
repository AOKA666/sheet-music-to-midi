// The "How to Convert Sheet Music to MIDI" guide: a content page in the same
// family as the sheet music maker guide — the same header, footer, type,
// palette and Section kit, no tool of its own, no sign-in, no upload. The
// approved words render as they are; the converter stays the page's primary
// action, because the reader this guide serves already holds a printed score
// to convert.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { label } from "../../lib/labels";
import { PageShell } from "./PageShell";
import { ContentSections, PageHead, type CSection } from "./parts";

type HowToConvertContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
};

export function HowToConvertSheetMusicToMidiPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as HowToConvertContent;
  const ctas = c.ctas ?? [];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? "How to Convert Sheet Music to MIDI"}
        lead={c.heroText}
        lastModified={route.lastModified}
      />

      <ContentSections sections={c.sections ?? []} />

      <Section id="how-to-convert-close" className="ss-closing">
        <div className="ss-closing-action">
          {ctas.map((cta, i) => (
            <a
              key={cta.href ?? i}
              className={cta.primary || i === 0 ? "ss-primary" : "ss-secondary"}
              href={cta.href ?? "/#converter"}
            >
              {cta.label}
            </a>
          ))}
        </div>
        <p>
          Holding paper rather than a file? The{" "}
          <a href="/scan-sheet-music-to-midi/">scan sheet music to MIDI</a> page covers
          photographing the page and converting the photo.
        </p>
      </Section>
    </PageShell>
  );
}
