import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { PdfToMidiPage } from "./PdfToMidiPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { TermsPage } from "./TermsPage";
import { SheetMusicMakerPage } from "./SheetMusicMakerPage";
import { BestConvertersPage } from "./BestConvertersPage";
import { ScanSheetMusicToMidiPage } from "./ScanSheetMusicToMidiPage";
import { HowToConvertSheetMusicToMidiPage } from "./HowToConvertSheetMusicToMidiPage";
import { MuseScorePdfToMidiPage } from "./MuseScorePdfToMidiPage";
import { RefundPage } from "./RefundPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/pdf-to-midi-converter/": PdfToMidiPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/refund/": RefundPage,
  "/sheet-music-maker/": SheetMusicMakerPage,
  "/best-sheet-music-to-midi-converters/": BestConvertersPage,
  "/how-to-convert-sheet-music-to-midi/": HowToConvertSheetMusicToMidiPage,
  "/scan-sheet-music-to-midi/": ScanSheetMusicToMidiPage,
  "/musescore-pdf-to-midi/": MuseScorePdfToMidiPage,
};

