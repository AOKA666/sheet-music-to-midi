import type { PageContent, PageSection } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { InlineText } from "./InlineText";

// A policy page is read like a document: the visitor arrives with one clause in
// mind, so the sections sit in an index at the left and the text in one measured
// column beside it. The page ends by handing the reader back to the tool.
export function LegalPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const t = uiStringsFor(config.language);
  const h1 = (content as PageContent & { h1?: string }).h1 ?? content.title;
  const sections = content.sections ?? [];

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipLink}
      </a>
      <SiteHeader config={config} route={route} />
      <main id="main" className="ss-doc">
        <div className="ss-doc-band">
          <div className="ss-wrap">
            <h1 className="ss-doc-title">{h1}</h1>
            {content.heroText ? (
              <p className="ss-doc-lead">
                <InlineText text={content.heroText} />
              </p>
            ) : null}
          </div>
        </div>

        <div className="ss-wrap ss-doc-grid">
          <nav className="ss-doc-index" aria-label={t.legalIndex}>
            <h2>{t.legalIndex}</h2>
            <ol>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="ss-doc-body">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="ss-doc-section">
                <h2>{s.title}</h2>
                {s.body ? (
                  <p>
                    <InlineText text={s.body} />
                  </p>
                ) : null}
                {s.items?.length ? (
                  <ul className="ss-doc-list">
                    {s.items.map((item) => (
                      <li key={item.title}>
                        <h3>{item.title}</h3>
                        <p>
                          <InlineText text={item.body} />
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {s.steps?.length ? (
                  <ol className="ss-doc-steps">
                    {s.steps.map((step) => (
                      <li key={step.title}>
                        <h3>{step.title}</h3>
                        <p>
                          <InlineText text={step.body} />
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {s.table ? <DocTable section={s} checkedLabel={t.checkedLabel} /> : null}
              </section>
            ))}

            <p className="ss-doc-back">
              <a href="/#score-tool">{t.backToTool}</a>
            </p>
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function DocTable({ section, checkedLabel }: { section: PageSection; checkedLabel: string }) {
  const table = section.table;
  if (!table) return null;
  return (
    <div className="ss-table-wrap">
      <table className="ss-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri}>
              {row.cells.map((cell, ci) => (
                <td key={ci}>
                  <InlineText text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <p className="ss-checked">
          {checkedLabel} <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </p>
      ) : null}
    </div>
  );
}
