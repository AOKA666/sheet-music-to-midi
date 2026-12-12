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
