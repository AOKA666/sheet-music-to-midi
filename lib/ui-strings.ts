// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // chrome
  skipLink: "Skip to content",
  navLabel: "Site",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  footerLabel: "Footer",
  homeLabel: "Sheet Music to MIDI home",
  faqTitle: "Questions players ask",
  checkedLabel: "Checked",
  backToTool: "Read another score",

  // the tool, before a score
  toolName: "Score to MIDI",
  fileLabel: "Score file",
  dropTitle: "Drop your score here",
  dropHint: "A PDF or a photo of the page, read on your device — never uploaded.",
  chooseFile: "Choose file",
  chooseAnother: "Choose another file",
  loadDemo: "Load demo page",
  demoCredit: "Example: an original exercise, released under CC0 1.0 (public domain).",
  startIdle: "Add a score first",
  startReady: "Read this score",
  whatComesBack: "What comes back",
  whatRoll: "A piano roll of every bar the reader found",
  whatFlag: "The bars it is unsure of, marked in crimson",
  whatFile: "A standard MIDI file you play here",

  // the tool, while it reads
  stageRender: "Rendering page {page} of {total}",
  stageRead: "Reading the staves, page {page} of {total}",
  stageBuild: "Writing the draft",
  workingHint: "The reading runs in your browser, so a long score takes a while. Your file does not leave this device.",

  // the tool, answered
  summary: "{bars} bars · {tempo} BPM · {parts} staves",
  readInBrowser: "Read in your browser — the file never left this device.",
  summaryNoBars: "0 bars · {tempo} BPM · {pages} pages read",
  summaryNoBarsCut: "0 bars · {tempo} BPM · read {read} of {total} pages",
  limitPages: "Free reads {free} pages per score, so this {total}-page file was read up to page {read}.",
  limitPlans: "Every plan is not on sale yet, so the free {free}-page read is the whole reader today.",
  limitSee: "See plans",
  limitCardTitle: "Free reads {free} pages of this {total}-page score. Longer scores are not on sale yet.",
  limitFreeLabel: "Free",
  limitPaidLabel: "Pro",
  limitWorkaround: "The first {free} pages still read free: start with the pages that have the music.",
  buyTier: "Get {plan} — {price}",
  perYearShort: "a year",
  noStaves: "No printed staff notation turned up on these {pages} pages. It reads as text and figures rather than a score — try a page of music instead.",
  play: "Play",
  pause: "Pause",
  seek: "Playback position",
  transportReady: "Ready to play — press Play to hear it",
  transportPlaying: "Playing the draft",
  exportMidi: "Download .mid",
  exportMidiShort: "Download MIDI",
  exportEmptyHint:
    "There is nothing to download yet, because no notes were found. A PDF with a text layer or a sharp photo of the printed page reads best — or open the demo score to see what a finished reading gives you.",
  exportEmptyMidi: "Download the empty MIDI",
  tryAnother: "Try another score",
  tempo: "Tempo",
  pageCount: "Pages to read",
  timeSignature: "Time signature",
  voiceCount: "Staves",
  barCount: "Bars to read",
  moreOptions: "More options",
  fewerOptions: "Fewer options",
  optionsSummary: "Tempo, clef, pages and time signature",
  pagesHint: "How many pages of the score to read.",
  barsHint: "How many bars of the draft to keep.",
  voicesHint: "How many staves the score has.",
  sigHint: "The time signature of the score.",
  clef: "Clef",
  clefAuto: "Detected",
  clefTreble: "Treble",
  clefBass: "Bass",
  bpm: "BPM",
  flaggedBars: "{count} bars need a look",
  flaggedNone: "Every bar came out sure on this read.",
  rollCaption: "The draft: {bars} bars, numbered along the top, the bars the reader is unsure of in crimson.",
  selected: "Bar {bar} · {pitch}",
  semitoneUp: "Up a semitone",
  semitoneDown: "Down a semitone",
  deleteNote: "Delete this note",
  clearSelection: "Close the note editor",
  sourceAlt: "The page you loaded, shown small beside the draft",
  sourceCaption: "The page you loaded, beside the draft the reader drew from it",
  audioBlocked: "Your browser blocked the audio. Press Play once more.",
  pagesRead: "{count} pages read",
  totalTime: "{time} long",

  // errors, each next to the control that caused it
  errTooSmall: "This image is too small to read. Use a photo at least 1000 pixels wide.",
  errUnsupported: "That is not a file this reader opens. Use a PDF, PNG, JPG or WebP.",
  errDecode: "The file could not be opened. It may be damaged or password-protected.",
  errEmpty: "The file could not be read: it came back empty. Try another copy.",
  errGeneric: "This score could not be read. Try another copy, or a sharper photo of the printed page.",
  retry: "Try again",

  // contact form
  contactEmail: "Your email",
  contactEmailHint: "So a reply can reach you.",
  contactMessage: "Your message",
  contactMessageHint: "The score page, what came out wrong, and the browser you used.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Thank you — your message is stored and will be read.",
  contactFailed: "The message did not reach the site. Try again in a moment.",

  // pricing
  plansReady: "Prices and limits",
  checkoutUnavailable: "Checkout is not open yet — write to us and we will tell you when it is.",
  perMonth: "a month",
  perYear: "a year",
  oneTime: "one time",
  choosePlan: "Choose {plan}",
  processing: "Opening checkout…",

  // page furniture
  closingAction: "Read another score",
  pricingLead: "Reading on your own device is free, with no account and no card. Paid plans are listed below, and they are not on sale yet.",
  billingMonthly: "Monthly",
  billingAnnual: "Annual",
  billingToggle: "Billing period",
  saveYearly: "save {percent}%",
  billedYearly: "billed {price} a year",
  billedMonthly: "billed {price} a month",
  perPlanColumn: "Plan",
  legalIndex: "On this page",
  legalPrint: "A copy you can keep",
  readFree: "Read a score free",
  recommended: "Picked most",
  freeOnDevice: "free on your device",
  perMonthShort: "a month",
  buyPlan: "Choose {plan}",
  billingMonthlyNote: "Monthly plans renew each month until you cancel.",
  billingAnnualNote: "A yearly plan is billed once for the year.",
  plansSoon: "Not on sale yet",
  plansSoonNote:
    "Checkout is not open yet. Reading a score on your own device is free, with no account and no card.",
  plansRefund:
    "Once plans open: cancel any time, a plan runs to the end of the period you paid for, and cancelling stops the next charge. Within 14 days of a charge you can ask for a refund on the pages you did not use; the [refund policy](/refund/) gives the steps and the terms.",
  resultsWeekOne: "{count} score read on this site in the last 7 days",
  resultsWeekMany: "{count} scores read on this site in the last 7 days",
  resultsWeekNone:
    "No completed reading in the last 7 days yet. This count is added up from the site's own records, and nothing on it is made up.",
  resultsWeekLoading: "Counting the readings of the last 7 days…",
  managePlan: "Manage or cancel your plan",
  perMonthNote: "Renews each month until you cancel.",
  perFree: "Free, with no account and no card.",
  perOnce: "once",
  perOnceNote: "No renewal. Ends 48 hours after purchase.",
  perYearBilled: "billed for the year",
  savePct: "save {pct}%",
  contactAsideTitle: "What makes a message useful",
  contactAsideLead:
    "One person reads this inbox. A message that names the score and the step that went wrong gets an answer the same or next working day.",
  contactAsideOne:
    "The file: what kind of score it is (PDF, a photo, a scan) and how many pages.",
  contactAsideTwo:
    "The step: what you pressed, what came back and what you expected instead. A screenshot helps.",
  contactAsideThree:
    "The browser and the device, because the reading runs on your own machine.",
  formTitle: "Send a message",
  formNote: "The message is stored on this site's own database and read by the person who runs it. Your score files are never part of it.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word. A key left out shows the
 * primary text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.errTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
