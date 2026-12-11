// The selling funnel's one delegate (platform-owned: the build writes it from
// shared/selling-funnel.ts FUNNEL_RUNTIME_SOURCE every time). It reports
// paywall_shown and cta_click from the data-shipsite-paywall /
// data-shipsite-cta marks; the first install on a page wins.
const PAYWALL = "[data-shipsite-paywall]";
const CTA = "[data-shipsite-cta]";
const KEYS = ["data-moment", "data-offer", "data-tier", "data-variant", "data-experiment"];
function readMarks(el) {
  const props = {};
  for (const attr of KEYS) {
    const value = el.getAttribute(attr);
    if (value) props[attr.slice(5)] = value;
  }
  return props;
}
export function installShipsiteFunnel(track) {
  const w = window;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel;
  w.__shipsiteFunnel = true;
  const shown = new WeakSet();
  const report = (name, el) => { try { track(name, readMarks(el)); } catch { /* the page keeps working */ } };
  const scan = (root) => {
    const cards = [];
    if (root instanceof Element && root.matches(PAYWALL)) cards.push(root);
    root.querySelectorAll?.(PAYWALL).forEach((card) => cards.push(card));
    for (const card of cards) { if (shown.has(card)) continue; shown.add(card); report("paywall_shown", card); }
  };
  new MutationObserver((changes) => {
    for (const change of changes) change.addedNodes.forEach((node) => { if (node instanceof Element) scan(node); });
  }).observe(document.documentElement, { subtree: true, childList: true });
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest?.(CTA);
    if (control) report("cta_click", control);
  }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scan(document.body), { once: true });
  else scan(document.body);
  return true;
}
