import type { PageSection } from "../../lib/content";
import { InlineText } from "./InlineText";

// Renders a page's approved sections in the order content/<page>.json holds
// them. The owner reorders sections from the Studio, so nothing here may key
// off a section id to move it: ids are only hooks for anchors and dress.
function tone(id: string): string {
  return id === "limits" || id === "stronger-reading" || id === "file-limits" ? " ss-section--tint" : "";
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function PageSections({
  sections,
  checkedLabel = "Checked",
}: {
  sections: PageSection[];
  checkedLabel?: string;
}) {
  return (
    <>
      {sections.map((s) => (
        <section key={s.id} id={s.id} className={`ss-section${tone(s.id)}`}>
          <div className="ss-wrap">
            <div className="ss-section-body">
              <h2>{s.title}</h2>
              {s.body ? (
                <p className="ss-lede">
                  <InlineText text={s.body} />
                </p>
              ) : null}

              {s.steps?.length ? (
                <ol className="ss-steps">
                  {s.steps.map((step, i) => (
                    <li key={step.title}>
                      <span className="ss-step-num" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div>
                        <h3>{step.title}</h3>
                        <p>
                          <InlineText text={step.body} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}

              {s.items?.length ? (
                <ul className="ss-points">
                  {s.items.map((item) => (
                    <li key={item.title}>
                      <span className="ss-note-mark" aria-hidden="true" />
                      <div>
                        <h3>{item.title}</h3>
                        <p>
                          <InlineText text={item.body} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}

              {s.table ? (
                <div className="ss-table-wrap">
                  <table className="ss-table">
                    {s.table.caption ? <caption>{s.table.caption}</caption> : null}
                    <thead>
                      <tr>
                        {s.table.columns.map((c) => (
                          <th key={c} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.table.rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.cells.map((cell, ci) => (
                            <td key={ci}>
                              <InlineText text={cell} />
                              {ci === row.cells.length - 1 && row.sourceUrl ? (
                                <>
                                  {" "}
                                  <a
                                    className="ss-source"
                                    href={row.sourceUrl}
                                    rel="nofollow noopener"
                                    target="_blank"
                                  >
                                    {hostOf(row.sourceUrl)}
                                  </a>
                                </>
                              ) : null}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {s.table.lastCheckedAt ? (
                    <p className="ss-checked">
                      {checkedLabel}{" "}
                      <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ))}
    </>
  );
}
