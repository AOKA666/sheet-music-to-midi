"use client";

// The site's shared header and footer: the brand, one row of links, the plan
// link, and on a phone one drawer. Every page renders both.
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Route, SiteConfig } from "../../lib/site-config";

type Link = { label: string; href: string };

function normalise(path: string): string {
  if (!path) return "/";
  const withSlash = path.startsWith("/") ? path : `/${path}`;
  return withSlash.length > 1 && withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
}



export function BrandMark({ className = "ss-brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect x="0.5" y="0.5" width="39" height="39" rx="9" fill="#F2B705" stroke="#16170F" strokeWidth="1" />
      <g stroke="#16170F" strokeWidth="1.4" strokeLinecap="round">
        <path d="M7 13h26M7 17.5h26M7 22h26M7 26.5h26" />
      </g>
      <g fill="#16170F">
        <ellipse cx="15" cy="27" rx="4" ry="3.1" transform="rotate(-18 15 27)" />
        <ellipse cx="27" cy="23.5" rx="4" ry="3.1" transform="rotate(-18 27 23.5)" />
      </g>
      <path d="M18.2 26.4V14.2l12.4-2.6v11.4" stroke="#16170F" strokeWidth="1.9" fill="none" strokeLinejoin="round" />
    </svg>
  );
}

export function SiteHeader({
  config,
  route,
  currentPath,
}: {
  config: SiteConfig;
  route?: Route;
  /** The page's own path. A caller that already knows it passes it; it wins
   * over the router's pathname, so a header rendered outside a route (a
   * frozen copy, a static export) still marks the right link. */
  currentPath?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const here = normalise(currentPath || pathname || route?.path || "/");
  const logo = config.brandLogo;
  const nav = (config.nav ?? []) as Link[];
  const footerLinks = ((config.footerGroups ?? []) as { title: string; links: Link[] }[])
    .flatMap((group) => group.links ?? [])
    .filter((link, index, all) => all.findIndex((other) => other.href === link.href) === index);
  const drawerLinks = [...nav, ...footerLinks.filter((link) => !nav.some((item) => item.href === link.href))];

  return (
    <header className="ss-header" data-site-header>
      <div className="ss-wrap ss-header-inner">
        <a className="ss-brand" href="/" aria-label={`${config.brandName} home`}>
          {logo ? (
            <img className="brand-logo" src={logo} alt="" width={38} height={38} />
          ) : (
            <BrandMark />
          )}
          <span className="ss-brand-name">{config.brandName}</span>
        </a>
        <nav className="ss-nav" aria-label="Main">
          {nav.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={normalise(link.href) === here ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
          <a href="/contact/" aria-current={here === "/contact" ? "page" : undefined}>
            Contact
          </a>
        </nav>
        <div className="ss-header-end">
          <a className="ss-btn" href="/pricing/">
            Plans and pricing
          </a>
          <button
            type="button"
            className="ss-menu-btn"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {open ? (
        <div className="ss-drawer" id="site-menu">
          <ul>
            {drawerLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  aria-current={normalise(link.href) === here ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = (config.footerGroups ?? []) as { title: string; links: Link[] }[];
  return (
    <footer className="ss-footer" data-site-footer>
      <div className="ss-wrap">
        <div className="ss-footer-grid">
          <div>
            <div className="ss-footer-brand">
              <BrandMark />
              <span className="ss-brand-name">Sheet music to MIDI</span>
            </div>
            <p className="ss-footer-note">{config.footerNote}</p>
          </div>
          {groups.map((group) => (
            <div key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {(group.links ?? []).map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="ss-footer-small">
          <span>
            © {new Date().getFullYear()} {config.brandName}
          </span>
          <span>Your score is read on your own device.</span>
        </div>
      </div>
    </footer>
  );
}
