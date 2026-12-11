"use client";

// The site's shared header and footer. The kit (components/Layout.tsx) draws the
// row, the phone drawer and the footer columns; this file gives them this site's
// brand, its links from lib/site-config.json and its own look (recipe-styles.ts).

import type { ReactNode } from "react";
import { Footer, Header } from "../Layout";
import { siteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

const normalize = (path: string) => {
  const trimmed = (path || "/").split("?")[0].split("#")[0].trim();
  const withLead = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const noTrail = withLead.replace(/\/+$/, "");
  return noTrail || "/";
};

function navLink(label: string, href: string, currentPath: string | undefined) {
  const active = currentPath ? normalize(href) === normalize(currentPath) : false;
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
export function SiteHeader({ currentPath }: { currentPath?: string }) {
  const t = uiStringsFor(siteConfig.language);
  const nav = siteConfig.nav ?? [];
  const brand: ReactNode = (
    <a className="ss-brand" href="/" aria-label={t.homeLabel}>
      {siteConfig.brandLogo ? (
        <img className="ss-brand-mark brand-logo" src={siteConfig.brandLogo} alt="" width={34} height={34} />
      ) : null}
      <span className="ss-brand-word">{siteConfig.brandName}</span>
    </a>
  );
  return (
    <div className="ss-top">
      <a className="ss-skip" href="#content">
        {t.skipLink}
      </a>
      <Header
        brand={brand}
        links={nav.map((link) => navLink(link.label, link.href, currentPath))}
        menuLabel={t.openMenu}
      />
    </div>
  );
}

/** The site's footer: every page the site publishes, one column per group, then
 *  the small print (the owner's note and the platform credit). */
export function SiteFooter({ currentPath }: { currentPath?: string }) {
  const groups = siteConfig.footerGroups ?? [];
  const year = new Date().getFullYear();
  return (
    <div className="ss-bottom">
      <Footer
        smallprint={
          <>
            <span className="ss-small-copy">
              © {year} {siteConfig.brandName}
            </span>
            {siteConfig.footerNote ? (
              <span className="ss-small-note">{siteConfig.footerNote}</span>
            ) : null}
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
                    aria-current={
                      currentPath && normalize(link.href) === normalize(currentPath) ? "page" : undefined
                    }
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
