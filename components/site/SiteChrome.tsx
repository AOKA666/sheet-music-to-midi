"use client";

// The site's shared header and footer. The kit (components/Layout.tsx) draws the
// row, the phone drawer and the footer columns; this file gives them this site's
// brand, its links from lib/site-config.json and its own look (recipe-styles.ts).
//
// The chrome contract (checked by the build check) asks for a specific shape:
// SiteHeader takes the site's config, renders config.nav as the visible strip,
// paints config.brandLogo as <img className="brand-logo">, and reads the current
// path with usePathname so aria-current never depends on a page passing it.

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Footer, Header } from "../Layout";
import { siteConfig } from "../../lib/site-config";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

const normalize = (path: string) => {
  const trimmed = (path || "/").split("?")[0].split("#")[0].trim();
  const withLead = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const noTrail = withLead.replace(/\/+$/, "");
  return noTrail || "/";
};

function navLink(label: string, href: string, currentPath: string) {
  const active = normalize(href) === normalize(currentPath);
  return (
    <a
      key={href}
      href={href}
      className="ss-nav-link"
      aria-current={active ? "page" : undefined}
    >
      {label}
    </a>
  );
}

/** The site's header: the brand mark, the nav links grouped close together, the
 *  drawer on a phone. It carries the skip link every page needs. */
export function SiteHeader({
  config = siteConfig,
  currentPath,
}: {
  config?: SiteConfig;
  currentPath?: string;
}) {
  const t = uiStringsFor(config.language);
  const nav = config.nav ?? [];
  const firstNavGroup = (config.navGroups ?? [])[0];
  const pathname = usePathname();
  const here = pathname || currentPath || "/";
  const brand: ReactNode = (
    <a className="ss-brand" href="/" aria-label={t.homeLabel}>
      {config.brandLogo ? (
        <img className="brand-logo" src={config.brandLogo} alt="" width={34} height={34} />
      ) : null}
      <span className="ss-brand-word">{config.brandName}</span>
    </a>
  );
  return (
    <div className="ss-top">
      <a className="ss-skip skip-link" href="#main">
        {t.skipLink}
      </a>
      <Header
        brand={brand}
        links={nav.map((link) => navLink(link.label, link.href, here))}
        group={
          firstNavGroup
            ? {
                label: firstNavGroup.label,
                links: firstNavGroup.items.map((item) =>
                  navLink(item.label, item.href, here)
                ),
              }
            : undefined
        }
        menuLabel={t.openMenu}
      />
    </div>
  );
}

/** The site's footer: every page the site publishes, one column per group, then
 *  the small print (the owner's note and the platform credit). */
export function SiteFooter({
  config = siteConfig,
  currentPath,
}: {
  config?: SiteConfig;
  currentPath?: string;
}) {
  const groups = config.footerGroups ?? [];
  const pathname = usePathname();
  const here = pathname || currentPath || "/";
  const year = new Date().getFullYear();
  return (
    <div className="ss-bottom">
      <Footer
        smallprint={
          <>
            <span className="ss-small-copy">
              © {year} {config.brandName}
            </span>
            {config.footerNote ? (
              <span className="ss-small-note">{config.footerNote}</span>
            ) : null}
            <a className="ss-small-link" href="mailto:hello@sheetmusictomidi.online">
              hello@sheetmusictomidi.online
            </a>
            <a className="ss-small-link" href="https://shipsite.ai" rel="noopener">
              Built with Shipsite
            </a>
          </>
        }
      >
        {groups.map((group) => (
          <div className="ss-footer-col" key={group.title}>
            <h2 className="ss-footer-title">{group.title}</h2>
            <ul className="ss-footer-links">
              {group.links.map((link) => (
                <li key={link.href + link.label}>
                  <a
                    href={link.href}
                    aria-current={normalize(link.href) === normalize(here) ? "page" : undefined}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Footer>
    </div>
  );
}
