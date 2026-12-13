// A legal page's shell: its head, the sections with their index (and the
// steps a section may carry), the FAQ when the copy carries one, and one
// quiet link back to the converter under the document.

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { PageShell } from "./PageShell";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { FaqList, LegalBody, PageHead, type CSection } from "./parts";

export type LegalContent = {
  h1?: string;
  heroText?: string;
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
  ctas?: { label?: string; href?: string }[];
};

export function LegalPage({
  content,
  config,
  route,
  toolLink = true,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
  toolLink?: boolean;
}) {
  const c = content as unknown as LegalContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const sections = c.sections ?? [];
  const faq = c.faq ?? [];
  const cta = c.ctas?.[0];

  return (
    <PageShell path={route.path}>
      <PageHead
        title={c.h1 ?? label(t, "legalTitle", "Policy")}
        lead={c.heroText}
        lastModified={route.lastModified}
      />
      <LegalBody sections={sections} indexLabel={label(t, "onThisPage", "On this page")} />
      {faq.length ? (
        <Section id="questions" title={label(t, "faqTitle", "Questions")} band>
          <FaqList entries={faq} />
        </Section>
      ) : null}
      {cta?.href || toolLink ? (
        <Section id="next-step" className="ss-closing">
          <div className="ss-closing-action">
            {cta?.href ? (
              <a className="ss-secondary" href={cta.href}>
                {cta.label}
              </a>
            ) : null}
            {toolLink ? (
              <a className="ss-secondary" href="/#converter">
                {label(t, "ctaAgain", "Read a score now")}
              </a>
            ) : null}
          </div>
        </Section>
      ) : null}
    </PageShell>
  );
}
