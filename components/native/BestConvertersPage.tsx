// The "best sheet music to MIDI converters" comparison page: the comparison
// table and the criteria, plus the site's own converter so the visitor can
// check a claim against a real score instead of a feature table. The approved
// words render as they are; the tool is the existing ScoreToMidi component —
// no new tool, no sign-in, no upload.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ScoreToMidi } from "./ScoreToMidi";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, type CSection } from "./parts";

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
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const faq = c.faq ?? [];
  const ctas = c.ctas ?? [];
  // The converter sits on this page, so a CTA that points back at the tool
  // lands on the tool itself instead of leaving the page.
  const toolHref = (href?: string) => (!href || href === route.path ? "#converter" : href);

  return (
    <PageShell path={route.path}>
      <section className="ss-hero ss-lines" aria-labelledby="best-converters-title">
        <div className="ss-hero-head">
          <h1 id="best-converters-title">{c.h1}</h1>
        </div>
        <p className="ss-hero-lead ss-hero-lead--after">
          {label(
            t,
            "bestConvertersHint",
            "Load your own score below, listen to the draft, check it against the printed page, then download the MIDI.",
          )}
        </p>
        <div className="ss-hero-tool">
          <ScoreToMidi t={t} />
        </div>
      </section>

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
        {route.lastModified && (
          <small>
            Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>
          </small>
        )}
        <div className="ss-closing-action">
          {ctas.map((cta, i) => (
            <a
              key={cta.href ?? i}
              className={cta.primary || i === 0 ? "ss-primary" : "ss-secondary"}
              href={toolHref(cta.href)}
            >
              {cta.label}
            </a>
          ))}
        </div>
        <p>
          Working from a photo of a printed page? The{" "}
          <a href="/scan-sheet-music-to-midi/">scan to MIDI</a> guide covers photographing
          the page so it converts well.
        </p>
      </Section>
    </PageShell>
  );
}
