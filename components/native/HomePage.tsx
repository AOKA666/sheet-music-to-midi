// The home page: the first-screen comp (the headline, one sentence, then the
// score reader as the subject), the approved sections in the owner's order, the
// FAQ, and a closing that comes back to the tool.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { ScoreToMidi } from "./ScoreToMidi";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, type CSection } from "./parts";

type HomeContent = {
  lastUpdated?: string;
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
};

/** The approved lead is several sentences long; the first one stays above the
 *  tool (so the headline and the tool share the first screen), the rest of the
 *  same paragraph continues directly under it. No word is changed or dropped. */
function splitLead(text: string) {
  const match = text.match(/^([^.]*\.)\s*([\s\S]*)$/);
  return match ? { first: match[1], rest: match[2].trim() } : { first: text, rest: "" };
}

export function HomePage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as HomeContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const sections = c.sections ?? [];
  // The record's answer-first sections: the rewritten how-to plus the worked
  // example, the two misreads, the demo walk-through and whole-book PDFs,
  // kept contiguous after the figure, in the owner's order.
  const afterFigure = ["how-to", "worked-example", "two-misreads", "check-demo", "whole-books"];
  const usage = sections.filter(section => afterFigure.includes(section.id));
  const closing = sections.find(section => section.id === "return");
  const faq = c.faq ?? [];
  const overview = sections.filter(section => !usage.includes(section) && section !== closing)
    .map(section => section.table && section.items ? {
      ...section, items: undefined,
      table: { ...section.table, rows: section.items.map(item => ({ cells: [item.title ?? "", item.body ?? ""] })) },
    } : section);
  const cta = c.ctas?.[0];
  const lead = splitLead(c.heroText ?? "");

  return (
    <PageShell path={route.path}>
      <section className="ss-hero ss-lines" aria-labelledby="converter-title">
        <div className="ss-hero-head">
          <h1 id="converter-title">{c.h1}</h1>
        </div>
        <div className="ss-hero-tool">
          <ScoreToMidi t={t} home />
        </div>
        {lead.rest ? (
          <p className="ss-hero-lead ss-hero-lead--after">
            {lead.first ? `${lead.first} ${lead.rest}` : lead.rest}
          </p>
        ) : null}
      </section>

      <ContentSections sections={overview} />

      <figure className="ss-page-figure">
        <img src="/images/score-on-the-stand.png" alt="Sheet music open on a stand beside a tablet running the draft player" width={868} height={1300} loading="lazy" />
        <figcaption>Check the draft the way you rehearse: with the printed page open in front of you.</figcaption>
      </figure>

      <ContentSections sections={usage} />

      {faq.length ? (
        <Section
          id="questions"
          title={label(t, "faqTitle", "Questions about reading a score")}
          band
          className="ss-section--questions"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="convert-again" className="ss-closing">
        {c.lastUpdated && <small>Last updated <time dateTime={c.lastUpdated}>{c.lastUpdated}</time></small>}
        {closing && <p id={closing.id}>{closing.body}</p>}
        <div className="ss-closing-action">
          <a className="ss-primary" href="#converter">
            {cta?.label ?? closing?.title ?? label(t, "ctaAgain", "Read another score")}
          </a>
        </div>
        <p>
          Starting from a sheet music PDF instead? The{" "}
          <a href="/pdf-to-midi-converter/">PDF to MIDI converter</a> is this same tool focused on PDF scores.
        </p>
      </Section>
    </PageShell>
  );
}
