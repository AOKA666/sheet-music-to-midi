// The free plan's own limits, in one place.
//
// The pricing contract states the whole site is free: the recognition runs on
// the visitor's own device, so the free tier sets no page limit and no export
// cap (free_tier_limit: 免费层不限制页数、不设导出上限). There is therefore no
// paid ceiling to reach and no upgrade to sell, and no price on any page.
//
// MAX_FREE_PAGES is not a free-tier quota: it is the browser's own render
// ceiling for a PDF (the same ceiling the recognition engine already applies),
// so a long file is read page by page in the visitor's browser instead of
// being cut short by a plan.
export const MAX_FREE_PAGES = 60;

// How many pages the tool reads by default from a multi-page PDF.
export const DEFAULT_PAGE_COUNT = 6;

// The free tier costs the owner nothing: every page is recognised on the
// visitor's device, so there is no paid margin to protect and no quota.
export const FREE_TIER_COST_USD = 0;
