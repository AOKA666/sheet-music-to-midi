"use client";
// The site's own production loader for the third-party vendor the page was
// still missing: Google Tag Manager. Site-owned on purpose — the build
// rewrites the measurement kit (lib/shipsite-events.ts,
// components/SiteEvents.tsx, …) on every regeneration, so a loader placed
// there would not survive. This file is never regenerated.
//
// What it keeps, per the owner change 「统计装到正式站：gtm」:
//   - Production only. Preview and local builds load nothing. The canonical
//     production host is a fallback for builds that carry no build-env
//     marker; it never widens loading beyond production.
//   - Static ids, no settings dependency. The container id is read from the
//     site's own bundled config and falls back to the supplied public id, so
//     the tag loads even when every settings request or database call fails.
//     Nothing is fetched, no site_settings row is seeded and no existing
//     value is ever overwritten.
//   - Missing vendors only. GA4 and the other working tags keep their
//     existing loaders untouched: no second gtag script is created and an
//     existing dataLayer is reused, so GA4 still initializes exactly once.
//   - Privacy settings respected. "none" loads nothing; "session" waits for
//     the site's consent control (shipsite:analytics-consent); "aggregate" —
//     this site's mode — loads right away, except for browsers that send
//     Do Not Track or Global Privacy Control, which the privacy page
//     promises are not counted.
import { useEffect } from "react";
import siteConfig from "./site-config.json";
import measurementMode from "./shipsite-measure-mode";

// The container id supplied for this change (Shipsite's analyticsTags.gtm).
const SUPPLIED_GTM_ID = "GTM-WFZKMR3X";
const CANONICAL_PRODUCTION_HOST = "sheetmusictomidi.online";
const CONSENT_EVENT = "shipsite:analytics-consent";
const GTM_SCRIPT_PREFIX = "https://www.googletagmanager.com/gtm.js?id=";

// The same promise lib/shipsite-events.ts keeps for its own record: a browser
// that sends Do Not Track or Global Privacy Control is not counted.
function privacyOptedOut(): boolean {
  try {
    const nav = navigator as { doNotTrack?: string | null; globalPrivacyControl?: boolean } | null;
    const win = window as { doNotTrack?: string | null } | null;
    return nav?.doNotTrack === "1" || nav?.doNotTrack === "yes" || win?.doNotTrack === "1" ||
      nav?.globalPrivacyControl === true;
  } catch {
    return false;
  }
}

// Production only: the platform's build-time marker first, then the site's
// own canonical host for builds without a marker. A preview build never
// loads, whatever host serves it.
function onProduction(): boolean {
  const build = process.env.NEXT_PUBLIC_BUILD_ENV;
  if (build === "production") return true;
  if (build === "preview") return false;
  try {
    return window.location.hostname === CANONICAL_PRODUCTION_HOST;
  } catch {
    return false;
  }
}

// Read analyticsTags.gtm from the bundled site config; keep the supplied
// public id for when settings are unavailable or hold no container.
function gtmContainerId(): string {
  const tags = (siteConfig as { analyticsTags?: { gtm?: unknown } } | null)?.analyticsTags;
  const configured = typeof tags?.gtm === "string" ? tags.gtm.trim() : "";
  return /^GTM-[A-Za-z0-9_-]{3,24}$/.test(configured) ? configured : SUPPLIED_GTM_ID;
}

// The container loader itself, safe to call any number of times: one push,
// one script, and an existing loader always wins so the page never makes a
// duplicate request after a regeneration or a layout remount.
function loadGtmContainer(): void {
  const w = window as { dataLayer?: unknown[]; __shipsiteGtmLoaded?: boolean };
  if (!w || w.__shipsiteGtmLoaded) return;
  if (document.querySelector('script[src*="googletagmanager.com/gtm.js"]')) {
    w.__shipsiteGtmLoaded = true;
    return;
  }
  w.__shipsiteGtmLoaded = true;
  // Reuse a dataLayer an existing GA4 loader may have created — never
  // overwrite it, so the existing GA4 initialization keeps its queue.
  (w.dataLayer = w.dataLayer || []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.src = `${GTM_SCRIPT_PREFIX}${gtmContainerId()}`;
  document.head.appendChild(script);
}

// The site's loader entry point: production, privacy and consent gates, then
// the missing vendor. Runs once per page load (mounted once from
// app/layout.tsx) and guards itself against re-entry.
export function loadProductionAnalyticsTags(): void {
  const w = window as { __shipsiteProductionTags?: boolean; __shipsiteConsent?: boolean };
  if (!w || w.__shipsiteProductionTags) return;
  if (!onProduction() || measurementMode === "none" || privacyOptedOut()) return;
  w.__shipsiteProductionTags = true;
  if (measurementMode === "session" && w.__shipsiteConsent !== true) {
    // Nothing loads ahead of the visitor's agreement; the site's consent
    // control dispatches this event when the visitor agrees.
    window.addEventListener(CONSENT_EVENT, (event: Event) => {
      if ((event as CustomEvent).detail === true) loadGtmContainer();
    });
    return;
  }
  loadGtmContainer();
}

/** Mounted once from the root layout; renders nothing. */
export default function ProductionAnalyticsTags(): null {
  useEffect(() => { loadProductionAnalyticsTags(); }, []);
  return null;
}
