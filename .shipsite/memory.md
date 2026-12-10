# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-10 · Site launches free first: no sign-in and no checkout control anywhere (paid tiers on /pricing show price + "Not on sale yet"); SiteHeader must accept optional currentPath. — why: build check's free_first_entry_points and site_chrome_contract fail otherwise; the free tool needs no account and the plan keeps the pricing page as "Coming soon". (from run_7ff5053d-ad6)
- 2026-12-10 · 本工作区没有画图通道：任何 ai-image-generated 的 section / hero 图都不会有图。图片只从免费图库、官方媒体或站长上传来，带记号的东西（产品输出、卷帘、表格、图标）一律用代码画。 — why: 设计输入里的 Asset generation capability 明确写着 Image drawing NOT available，按生成图规划会留下空图框。 (from run_b4bff294-db0-design)

## Product decisions
_(none yet)_

## Open issues
- 2026-12-10 · 工具首屏的播放键在播放态必须同时改文字、图标与 aria-label 为 Pause；手机页眉在 900px 以下要收成标记 + 词标 + 菜单抽屉，否则 390 宽必横向溢出（实测溢出 608px）。 — why: 本次首页首屏实测回报这两条：播放态 aria-label 仍是 Play、手机导航把页面撑出视口；已写入 design_system 的 play-control 与 navigationModel。 (from run_b4bff294-db0-design)

## Lessons
_(none yet)_
