"use client";

// The owner's measurement on the live site.
//
// Every tag comes from lib/site-config.json's `analyticsTags`; this file
// names no id of its own, so a later id change in the owner's settings needs
// no code. Each vendor is loaded only when its key is present.
//
// The tags are appended to <head> from an effect rather than rendered as
// markup: the vendors' own bootstraps are ordinary code here (never script
// text), and a script element created in the effect is the only way to keep
// every id in one place. Nothing renders: the component returns null.
//
// Production only. A preview build never loads a visitor's measurement, and
// the preview's own noindex keeps it out of the numbers that matter.

import { useEffect } from "react";

import { siteConfig, isPreviewDeployment } from "../../lib/site-config";

type PlausibleTag = { src?: string; domain?: string };

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: PlausibleTag;
};

/** Appends one script to <head>. `attributes` are the vendor's own data
 *  attributes (data-domain, data-cf-beacon); nothing else is added. */
function appendScript(src: string, attributes?: Record<string, string>): HTMLScriptElement {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  if (attributes) {
    for (const [name, value] of Object.entries(attributes)) {
      script.setAttribute(name, value);
    }
  }
  document.head.appendChild(script);
  return script;
}

/** Reports one Clarity custom event per conversion failure. The tool frame
 *  carries its state as data-state with the reader's own reason in
 *  data-error, so a failure is reported however it arrived — including an
 *  error restored from an earlier attempt with no recorded click. Only the
 *  reason code travels: never the file, its name or anything it contains.
 *  A vendor's rejection is caught: measurement never blocks the tool. */
function watchConversionFailures(clarity: (...args: unknown[]) => void): void {
  let reported = 0;
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      const tool = change.target;
      if (!(tool instanceof Element) || !tool.hasAttribute("data-tool")) continue;
      if (change.oldValue === "error" || tool.getAttribute("data-state") !== "error") continue;
      try {
        const raw = (tool.getAttribute("data-error") || tool.getAttribute("data-task-reason") || "unknown").trim();
        const reason = /^[a-z0-9_]{1,40}$/i.test(raw) ? raw.toLowerCase() : "unknown";
        clarity("event", "conversion_failed");
        clarity("set", "error_type", reason);
      } catch { /* a vendor's failure is never the page's */ }
      reported += 1;
      if (reported >= 20) observer.disconnect();
    }
  });
  try {
    observer.observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-state"] });
  } catch { /* the page keeps working */ }
}

export function AnalyticsTags() {
  useEffect(() => {
    // Measurement runs on the live site only: a preview build loads nothing.
    if (isPreviewDeployment()) return;

    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;

    // Google Analytics 4: gtag.js with the owner's measurement id.
    if (tags.ga4) {
      const measurementId = tags.ga4;
      const w = window as unknown as {
        dataLayer?: unknown[];
        gtag?: (command: string, ...args: unknown[]) => void;
      };
      w.dataLayer = w.dataLayer || [];
      // GA4 reads the arguments object, not an array: the push carries the
      // call as the vendor expects it.
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer?.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", measurementId);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${measurementId}`);
    }

    // Microsoft Clarity.
    if (tags.clarity) {
      const clarityId = tags.clarity;
      const w = window as unknown as {
        clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
      };
      w.clarity = w.clarity || function clarity() {
        // eslint-disable-next-line prefer-rest-params
        (w.clarity!.q = w.clarity!.q || []).push(arguments);
      };
      appendScript(`https://www.clarity.ms/tag/${clarityId}`);
      // With the owner's Clarity tag on the page, conversion failures are
      // reported as Clarity custom events (see watchConversionFailures).
      watchConversionFailures(w.clarity);
    }

    // Google Tag Manager: the dataLayer event, then the container loader.
    if (tags.gtm) {
      const containerId = tags.gtm;
      const w = window as unknown as { dataLayer?: unknown[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${containerId}`);
    }

    // Cloudflare Web Analytics: the beacon with the owner's token.
    if (tags.cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the script address comes from the config, never from here.
    const plausible = tags.plausible;
    if (plausible?.src) {
      const attributes: Record<string, string> = {};
      if (plausible.domain) attributes["data-domain"] = plausible.domain;
      appendScript(plausible.src, attributes);
    }
  }, []);

  return null;
}
