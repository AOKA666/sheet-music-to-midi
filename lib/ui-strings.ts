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
  busyNote: "Still reading the score you gave it — one read at a time. It will finish on its own.",
  stageOpen: "Opening your file…",
  stepOpen: "Open the file",
  stepRender: "Render the pages",
  stepRead: "Read the staves",
  stepBuild: "Write the draft",
  workingElapsed: "{seconds}s — keep this tab open; nothing is uploaded.",
  keptResult: "Your previous draft is still here — download it below.",
  fileClear: "Clear",
  loadDemo: "Load demo page",
  demoCredit: "Example: an original exercise, released under CC0 1.0 (public domain).",
  startIdle: "Add a score first",
  startReady: "Read the score",
  startWorking: "Reading page {page}…",
  startDone: "Read it again",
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
  summary: "{bars} bars, {notes} notes, {tempo} BPM",
  readInBrowser: "Read in your browser — the file never left this device.",
  summaryNoBars: "0 bars, {tempo} BPM, {pages} pages read",
  summaryNoBarsCut: "0 bars, {tempo} BPM, read {read} of {total} pages",
  limitPages:
    "This {total}-page file was read up to page {read}.",
  noStaves: "No printed staff notation turned up on these {pages} pages. It reads as text and figures rather than a score — try a page of music instead.",
  play: "Play",
  pause: "Pause",
  stop: "Stop",
  seek: "Playback position",
  transportReady: "Ready to play — press Play to hear it",
  transportPlaying: "Playing the draft",
  exportMidi: "Download MIDI",
  exportMidiShort: "Download MIDI",
  trustLine: "If a conversion ever fails to do what our terms promise, the unused part is refunded — see our ",
  trustLink: "14-day policy",
  feedbackInvite: "Did the draft sound right?",
  feedbackInviteCta: "Tell us which bar was off",
  feedbackDismiss: "Dismiss",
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
  optionsSummary: "Playback rate and draft notes",
  playbackRate: "Playback rate",
  playbackRateHint: "How fast the draft plays. The file itself keeps the score's tempo.",
  draftNotes: "Draft notes",
  draftNotesHint: "Kept on this page only, never uploaded.",
  draftNotesPlaceholder: "Bar numbers to double-check, fingerings, anything to keep with the draft…",
  pagesHint: "How many pages of the score to read.",
  barsHint: "How many bars of the draft to keep.",
  voicesHint: "How many staves the score has.",
  sigHint: "The time signature of the score.",
  clef: "Staff",
  clefAuto: "Detected",
  clefTreble: "Treble",
  clefBass: "Bass",
  audition: "Listen to",
  auditionBoth: "Melody and bass",
  auditionMelody: "Melody only",
  auditionBass: "Bass only",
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
  errUnsupported: "This file type is not supported. Upload a PDF, PNG, JPG or WebP of the score. An iPhone photo in HEIC form is accepted, but only where this browser can open it.",
  errTooLarge:
    "This file is larger than 40 MB, which is more than this reader opens in the browser. Split the score into smaller files, or export fewer pages, and try again.",
  errDecode:
    "This PDF could not be opened in your browser. Open it once on your own computer to check it, then save it again and try that copy.",
  errPassword:
    "This PDF is password-protected, so it cannot be read here. Open it on your own computer, remove the password, save it again, and upload that copy.",
  errDamaged:
    "This PDF is damaged or incomplete, so it cannot be read here. Open it once on your own computer, save it again, and upload that copy.",
  errUnreadable:
    "Your browser could not read this file. It may be damaged or incomplete, or in a form this browser cannot open — save a fresh PDF export of the score, or a standard PNG or JPG copy, and choose that one.",
  errEmpty: "No staff lines came out of this file — it may not be printed music, or the photo is too soft to read. Try a sharper photo of a score page.",
  errNoStaves: "We found no staff lines on this page. This usually means the photo was blurry or taken at an angle, part of the staff was cut off, or the score is handwritten. Try a straight-on photo of a clearly printed page with all five staff lines visible, or use a PDF export instead.",
  noStavesGuide:
    "This reader turns printed music into MIDI. What reads well: a PDF export of the score, or a sharp, straight-on photo or scan of a clearly printed page with all five staff lines visible. Handwritten music, text pages, and tilted or blurry photos will not read. Choose a different file of printed music and this reader will read that one.",
  errGeneric:
    "This score could not be read. The most likely causes are a blurry or tilted photo, staves cut off at the page's edge, handwritten or non-printed music, or very low resolution. Retake the photo flat and straight on in good light, or try a cleaner scan or a PDF export of the page.",
  retryHint:
    "Trying the same file once more often works — and a better copy, such as a sharper photo or a clean PDF, usually reads through.",
  retry: "Try again",
  skippedPagesLine:
    "Some pages of this PDF could not be drawn and were skipped — the MIDI was written from every page that did render.",
  skippedPageReason: "Page {page}: {reason}",

  // contact form
  contactEmail: "Your email",
  contactEmailHint: "So a reply can reach you.",
  contactMessage: "Your message",
  contactMessageHint: "The score page, what came out wrong, and the browser you used.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Thank you — your message is stored and will be read.",
  contactFailed: "The message did not reach the site. Try again in a moment.",

  // pricing page
  billingMonthly: "Monthly",
  billingYearly: "Yearly — save 17%",
  billingLabel: "Billing period",
  recommendedBadge: "Recommended",
  buyBoost: "Buy the Boost Pack — $5",
  buyPro: "Get Pro — $9/mo",
  buyProYear: "Get Pro yearly — $90 a year",
  buyStudio: "Get Studio — $29/mo",
  buyStudioYear: "Get Studio yearly — $290 a year",
  planFreeLine: "Current plan: Free — reading on your own device, nothing is uploaded.",
  planPackLine: "Current plan: Boost Pack — {pages} cloud pages left, and they never expire.",
  planSubLine: "Current plan: {plan} — {pages} cloud pages left this month.",
  payOkTitle: "Payment received — your {plan} is active",
  payOkBody: "Your cloud pages are on your account. Start a conversion and the boosted reading uses them.",
  payOkCta: "Convert a score now",
  payErrTitle: "Checkout didn't finish",
  payErrBody: "Nothing was charged. You can start the checkout again whenever you're ready.",
  payErrCta: "Try the checkout again",
  notOnSaleYet: "Not on sale yet — plans arrive with payment later.",
  notOnSaleShort: "Not on sale yet",
  checkoutNote:
    "Checkout opens on Waffo's secure payment page. Subscriptions renew at the same rate until you cancel; a Boost Pack is one payment.",
  pricingFaqTitle: "Billing questions",

  // pricing
  resultsWeekOne: "{count} score read on this site in the last 7 days",
  resultsWeekMany: "{count} scores read on this site in the last 7 days",
  resultsWeekNone:
    "No completed reading in the last 7 days yet. This count is added up from the site's own records, and nothing on it is made up.",
  resultsWeekLoading: "Counting the readings of the last 7 days…",

  // page furniture
  closingAction: "Read another score",
  legalIndex: "On this page",
  legalPrint: "A copy you can keep",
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
