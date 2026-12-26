// Shared renderers for the approved copy: a section's body, its points, its
// steps and its table. Every page composes these inside the kit's Section, so a
// fact reads the same way wherever the owner moves it.

import type { ReactNode } from "react";
import { Section, pointColumns } from "../Layout";
import { RichText } from "../../lib/rich-text";

export type Item = { title?: string; body?: string; label?: string; href?: string };
export type Step = { title?: string; body?: string | string[] };
export type CopyTable = {
  caption?: string;
  columns?: string[];
  rows?: { cells: string[]; label?: string }[];
  lastCheckedAt?: string;
};
export type CSection = {
  id: string;
  /** Extra in-page anchors this section answers (e.g. a frozen section id the
   *  live page carries inside a wider section of approved copy). */
  anchorIds?: string[];
  title?: string;
  body?: string;
  items?: Item[];
  steps?: Step[];
  table?: CopyTable;
  /** A short table drawn beside the prose, so a long section never leaves an
   *  empty half of the page. Rendered by the layout kit's own aside slot. */
  aside?: CopyTable;
  /** This section joins the page's one composition: its children sit in the
   *  flow block at the shared container edge and measure, instead of the
   *  kit's Section laying it out as its own centered reading column (which
   *  gave the page two competing left edges). Backgrounds and spacing stay
   *  the section's own. */
  wide?: boolean;
};

/**
 * A set of points in the columns their own width allows (the kit's rule: two
 * for two or four points, three for three or more), so a long list reads as
 * rows of short entries instead of one tall column.
 */
export function ItemGrid({
  items,
  className,
  splitLead = false,
}: {
  items: Item[];
  className?: string;
  /** Splits each body after its first sentence: the lead is the line a reader
   *  scans, the rest sits quieter under it. For sections whose items run long. */
  splitLead?: boolean;
}) {
  // Sentence-length point bodies set three across run about 38 characters a
  // line; cap those grids at two columns so prose keeps a readable measure.
  const columns = pointColumns(items.length);
  const longBodies = items.some((item) => (item.body ?? "").length > 140);
  const capped = columns === 3 && longBodies;
  const data = String(capped ? 2 : columns);
  // An odd count in the capped two-column grid would leave the last point
  // alone under a full row of two: let it span the row instead (the same
  // rule the kit's ss-cards[data-odd] already applies).
  const odd = capped && items.length % 2 === 1;
  return (
    <div className="ss-set">
      <ul className={className ? `ss-points ${className}` : "ss-points"} data-columns={data} {...(odd ? { "data-odd-span": "" } : {})}>
        {items.map((item, i) => (
          <li
            key={item.title ?? i}
            className="ss-point"
            style={odd && i === items.length - 1 ? { gridColumn: "1 / -1" } : undefined}
          >
            {item.title ? <h3 className="ss-point-title">{item.title}</h3> : null}
            {item.body ? (
              splitLead ? (
                <div className="ss-point-body">
                  <SplitLead text={item.body} />
                </div>
              ) : (
                <p className="ss-point-body">
                  <RichText text={item.body} />
                </p>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One point body split after its first sentence into a lead line and the
 *  quieter detail under it. Every word of the body is kept. */
function SplitLead({ text }: { text: string }) {
  const split = text.match(/^(.{25,}?[.!?])\s+(?=[A-Z\[])(.+)$/);
  if (!split) return <RichText text={text} />;
  return (
    <>
      <p className="ss-point-lead">
        <RichText text={split[1]} />
      </p>
      <p className="ss-point-more">
        <RichText text={split[2]} />
      </p>
    </>
  );
}

export function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="ss-steps">
      {steps.map((step, i) => (
        <li key={step.title ?? i} className="ss-step">
          <h3 className="ss-step-title">
            <span className="ss-step-no" aria-hidden="true">
              {i + 1}
            </span>
            <span className="ss-step-text">{step.title}</span>
          </h3>
          {step.body ? (
            Array.isArray(step.body) ? (
              /* Several facts in one step read as a short list, not as one
                 dense paragraph: the words stay exactly as they were. */
              <ul className="ss-step-points">
                {step.body.map((line, l) => (
                  <li key={l}>
                    <RichText text={line} />
                  </li>
                ))}
              </ul>
            ) : (
              /* One dense paragraph is the wall a scan cannot enter: the first
                 sentence is the line a reader takes in, the rest sits quieter
                 under it. Every word of the body is kept (the same structure
                 the points lists use). */
              <div className="ss-step-body">
                <SplitLead text={step.body} />
              </div>
            )
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * A cell that is nothing but a link address becomes a real link: a source the
 * page names must be followable, not a row of plain text.
 */
function CellText({ text }: { text: string }) {
  const url = /^(?:https?:\/\/|www\.)[^\s]+$/i.test(text.trim()) ? text.trim() : null;
  if (!url) return <RichText text={text} />;
  const href = url.startsWith("www.") ? `https://${url}` : url;
  const shown = url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  return (
    <a className="ss-table-source" href={href} rel="noopener noreferrer" target="_blank">
      {shown}
    </a>
  );
}

/** The approved comparison table. A phone reads it as labelled rows. */
export function CopyTable({ table }: { table: CopyTable }) {
  const columns = table.columns ?? [];
  const rows = table.rows ?? [];
  if (!columns.length || !rows.length) return null;
  return (
    <figure className="ss-table-figure">
      {/* The kit's own scroll box (frame.css): it keeps the table's real
          layout on a phone and scrolls it, instead of the block fallback. */}
      <div className="ss-scroll">
        <table className="ss-table">
          {table.caption ? <caption className="ss-table-caption">{table.caption}</caption> : null}
          <thead>
            <tr>
              {/* Rows carry their label in a leading th, so the header row
                  needs a matching (empty) first cell for every column to line up. */}
              {rows.some((row) => row.label) ? <th scope="col" /> : null}
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => {
              // A row's label may be carried beside its cells (`label`) or sit
              // in the first cell (the older shape). Either way it is the row's
              // heading cell and every remaining cell a value, so the columns
              // stay lined up under their headers.
              const rowLabel = row.label ?? row.cells[0];
              const cells = row.label ? row.cells : row.cells.slice(1);
              // The label column exists only in the older shape; there the
              // header names it and every data label shifts one over. When a
              // row carries its label, the label cell is the row's own heading
              // (no column name above it) and the data labels line up from the
              // first column on.
              const offset = row.label ? 0 : 1;
              return (
                <tr key={rowLabel ?? r}>
                  <th scope="row" data-label={row.label ? undefined : columns[0]}>
                    {rowLabel}
                  </th>
                  {cells.map((cell, c) => (
                    <td key={c} data-label={columns[c + offset]}>
                      <CellText text={cell} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <figcaption className="ss-table-note">
          Checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function FaqList({ entries }: { entries: { id?: string; question: string; answer: string }[] }) {
  return (
    <div className="ss-faq">
      {entries.map((entry) => (
        <details id={entry.id} key={entry.question} className="ss-faq-item">
          <summary className="ss-faq-q">{entry.question}</summary>
          <p className="ss-faq-a">
            <RichText text={entry.answer} />
          </p>
        </details>
      ))}
    </div>
  );
}

/** The approved sections of a page, in the order the owner keeps them. */
export function ContentSections({
  sections,
  skip,
  bandFrom = 0,
}: {
  sections: CSection[];
  skip?: string[];
  bandFrom?: number;
}) {
  const shown = sections.filter((section) => !(skip ?? []).includes(section.id));
  return (
    <>
      {shown.map((section, index) => {
        const body = (
          <>
            {(section.anchorIds ?? []).map((anchorId) => (
              // Anchors the site's own links target when the section that carries
              // the content goes by a different id (e.g. #limits inside what-you-get).
              <span key={anchorId} id={anchorId} className="ss-anchor" />
            ))}
            {section.body && (section.id === "exported-midi-contents" || section.id === "sixty-page-limit" ? section.body.split("\n\n") : [section.body]).map((paragraph, i) => (
              <p className="ss-lead" key={i}>
                <RichText text={paragraph} />
              </p>
            ))}
            {section.table ? <CopyTable table={section.table} /> : null}
            {section.items?.length ? (
              <ItemGrid
                items={section.items}
                /* Sections whose items run long ("who-uses-it", the home
                   page's "what-you-get") lead each item with its first
                   sentence, so a stack of long points stays scannable. */
                splitLead={section.id === "who-uses-it" || section.id === "what-you-get"}
              />
            ) : null}
            {/* Called, not used as a component, so the kit's own Section sees the
                native <ol> of steps and can lay this section out as a reading
                column: a lead of its own width no longer sits beside an empty
                half of the page. */}
            {section.steps?.length ? StepList({ steps: section.steps }) : null}
          </>
        );
        return (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            band={(bandFrom + index) % 2 === 1}
            className={`ss-section--${section.id}`}
            aside={section.aside ? <CopyTable table={section.aside} /> : undefined}
          >
            {/* A wide section keeps the page's one left edge: the flow block is
                the only child, so the kit's Section no longer reads it as a
                prose-only section and centers its container. */}
            {section.wide ? <div className="ss-flow">{body}</div> : body}
          </Section>
        );
      })}
    </>
  );
}

/** A page head for the inner pages: the page's name once, then one lead. */
/** The date a page's own copy last changed, shown so a reader can tell how
 *  fresh the words under it are. Rendered only when the route records one. */
export function LastUpdated({ date }: { date?: string }) {
  if (!date) return null;
  const shown = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <p className="ss-last-updated">
      Last updated: <time dateTime={date}>{shown}</time>
    </p>
  );
}

export function PageHead({
  title,
  lead,
  aside,
  lastModified,
  children,
}: {
  title: string;
  lead?: string;
  aside?: ReactNode;
  lastModified?: string;
  children?: ReactNode;
}) {
  return (
    <div className="ss-page-head">
      <div className="ss-page-head-inner">
        <div className="ss-page-head-main">
          <h1 className="ss-page-title">{title}</h1>
          {lead ? (
            <p className="ss-page-lead">
              <RichText text={lead} />
            </p>
          ) : null}
          <LastUpdated date={lastModified} />
          {children}
        </div>
        {aside ? <div className="ss-page-head-aside">{aside}</div> : null}
      </div>
    </div>
  );
}

/** Legal and reference pages: the sections with an index beside them. */
export function LegalBody({ sections, indexLabel }: { sections: CSection[]; indexLabel: string }) {
  return (
    <div className="ss-legal">
      <nav className="ss-legal-index" aria-label={indexLabel}>
        <h2 className="ss-legal-index-title">{indexLabel}</h2>
        <ol>
          {sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{section.title}</a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="ss-legal-body">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="ss-legal-section" aria-labelledby={`${section.id}-h`}>
            <h2 id={`${section.id}-h`} className="ss-legal-title">
              {section.title}
            </h2>
            {section.body ? (
              <p className="ss-legal-text">
                <RichText text={section.body} />
              </p>
            ) : null}
            {(section.id === "nothing-is-on-sale-today" || section.id === "when-a-plan-is-on-sale") && section.items?.length ? (
              <div className="ss-scroll">
                <table className="ss-table" aria-labelledby={`${section.id}-h`}>
                  <tbody>
                    {section.items.map((item) => (
                      <tr key={item.title}>
                        <th scope="row">{item.title}</th>
                        <td><RichText text={item.body ?? ""} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : section.items?.length ? (
              <ul className="ss-legal-points">
                {section.items.map((item, i) => (
                  <li key={item.title ?? i}>
                    {item.title ? <strong className="ss-legal-point-title">{item.title}</strong> : null}
                    {item.body ? (
                      <span className="ss-legal-point-body">
                        <RichText text={item.body} />
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {section.steps?.length ? <StepList steps={section.steps} /> : null}
            {section.table ? <CopyTable table={section.table} /> : null}
          </section>
        ))}
      </div>
    </div>
  );
}
