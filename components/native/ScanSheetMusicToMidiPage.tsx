// The "Scan Sheet Music to MIDI" page: the site's own converter, presented for
// the visitor who arrives holding a paper score rather than a PDF. The approved
// words render as they are; the tool on the page is the existing ScoreToMidi
// component — no new tool, no sign-in, no upload.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ScoreToMidi } from "./ScoreToMidi";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, type CSection } from "./parts";

type ScanContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
};

export function ScanSheetMusicToMidiPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as ScanContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const faq = c.faq ?? [];
  const primary = c.ctas?.find((cta) => cta.primary) ?? c.ctas?.[0];
  const secondary = c.ctas?.find((cta) => cta !== primary);
  // The primary CTA names this page because the tool lives on it; the same
  // target here is the tool itself, so the action lands where the copy says.
  const toolHref = (href?: string) =>
    !href || href === route.path
      ? "#converter"
      : href.startsWith(`${route.path}#`)
        ? `#${href.slice(route.path.length)}`
        : href;
  // The tool (ScoreToMidi) owns the #converter anchor in the hero; the content
  // section the copy calls "converter" keeps its title and body under a
  // distinct id, so the page has one element per id and the CTA still reaches
  // the tool.
  const sections = (c.sections ?? []).map((s) =>
    s.id === "converter" ? { ...s, id: "convert-your-scan-here" } : s,
  );

  return (
    <PageShell path={route.path}>
      <section className="ss-hero ss-lines" aria-labelledby="scan-midi-title">
        <div className="ss-hero-head">
          <h1 id="scan-midi-title">{c.h1}</h1>
        </div>
        <div className="ss-hero-tool">
          <ScoreToMidi t={t} />
        </div>
        {c.heroText ? <p className="ss-hero-lead ss-hero-lead--after">{c.heroText}</p> : null}
      </section>

      <ContentSections sections={sections} />

      {faq.length ? (
        <Section
          id="questions"
          title={label(t, "faqTitle", "Questions about scanning sheet music to MIDI")}
          band
          className="ss-section--questions"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="scan-your-score" className="ss-closing">
        {route.lastModified && (
          <small>
            Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>
          </small>
        )}
        <div className="ss-closing-action ss-label-row">
          {primary ? (
            <a className="ss-primary" href={toolHref(primary.href)}>
              {primary.label}
            </a>
          ) : null}
          {secondary ? (
            <a className="ss-secondary" href={secondary.href}>
              {secondary.label}
            </a>
          ) : null}
        </div>
      </Section>
    </PageShell>
  );
}
