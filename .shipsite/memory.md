# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-12 · orq_r136ihey1r is met by having no paid control at all: this site's frozen contract (.shipsite/plan/pricing.md) is ad_supported with tiers: [] and forbids site-owned prices, so never add "Get Pro — $2.99 first month, the — why: The owner's instruction to lead every paid control with an entry price presupposes paid controls; this site has none by contract (mon-impl-1, mon-impl-6, mon-accept-1), and the $2.99/$7.99 figures live only in retired git history (commit 6b6dcce) and as compet (from run_77e4a23f-c8a)
- 2026-12-10 · Site launches free first: no sign-in and no checkout control anywhere (paid tiers on /pricing show price + "Not on sale yet"); SiteHeader must accept optional currentPath. — why: build check's free_first_entry_points and site_chrome_contract fail otherwise; the free tool needs no account and the plan keeps the pricing page as "Coming soon". (from run_7ff5053d-ad6)
- 2026-12-10 · 本工作区没有画图通道：任何 ai-image-generated 的 section / hero 图都不会有图。图片只从免费图库、官方媒体或站长上传来，带记号的东西（产品输出、卷帘、表格、图标）一律用代码画。 — why: 设计输入里的 Asset generation capability 明确写着 Image drawing NOT available，按生成图规划会留下空图框。 (from run_b4bff294-db0-design)

## Product decisions
- 2026-12-11 · 本站的识别在访客自己的浏览器里跑，文件不上传；因此工具必须声明为 tool_specs（client 执行），而不是 capability_bindings 的 vision-analyze（那是上传到服务器的多模态通道，与隐私承诺冲突）。 — why: 站长规则 P33 与策略简报的「不上传」承诺；而 tool-specs 规范明确说：验收要求某个 operation family 时，一条覆盖该访客任务的 tool_specs 即可替代 family 绑定（read_design_input tool-specs 第 30 行）。 (from run_741b68a9-ae0-design)

## Open issues
- 2026-12-12 · record_fix cannot be used for findings that carry no A1-A30 checklist id (e.g. the "install the site's measurement" finding): the tool rejects anything outside A1..A30. Record the evidence in self_review and the finish s — why: Both recheck_item and record_fix returned "item is one of A1..A30" for the analytics finding, so the checklist tools cannot carry its proof; the browser run, quick_check full and the passing build check are the evidence that remains. (from run_257a38c6-850)
- 2026-12-12 · orq_r136ihey1r (owner asks every paid control to lead with the entry price "Get Pro — $2.99 first month, then $7.99/month") cannot be applied to this site: the Pro/Studio/3-Day Pass tier and its prices were deliberately  — why: The $2.99/$7.99 figures exist only in retired git history (commit 6b6dcce, "Pro :: A new customer's first month costs $2.99, then $7.99 a month") and, in the plan, only as competitors' prices (TuttiKit 24h pass €2.99). prd.md:280 records the removal as the int (from run_e6dfefda-6c1)
- 2026-12-11 · PricingPage.tsx used classes with no CSS at all (.ss-info-card, .ss-note-item, .ss-set--notes, .ss-section--market), so the /pricing/ cards rendered as unstyled bare text — now styled in app/globals.css, with .ss-section — why: grep found zero matches for those class names in app/globals.css while components/native/PricingPage.tsx emitted them; the pages built and the build check passed because unstyled markup is not a build error. (from run_dcc260e1-b25)
- 2026-12-10 · 工具首屏的播放键在播放态必须同时改文字、图标与 aria-label 为 Pause；手机页眉在 900px 以下要收成标记 + 词标 + 菜单抽屉，否则 390 宽必横向溢出（实测溢出 608px）。 — why: 本次首页首屏实测回报这两条：播放态 aria-label 仍是 Play、手机导航把页面撑出视口；已写入 design_system 的 play-control 与 navigationModel。 (from run_b4bff294-db0-design)

## Lessons
- 2026-12-12 · Analytics loads from one client component, components/native/AnalyticsTags.tsx, mounted in components/native/PageShell.tsx; it reads every id/src/domain from lib/site-config.json analyticsTags and appends vendor scripts  — why: QA's read of the production page found no analytics tags loaded; the owner's contract keeps the ids in lib/site-config.json so a later id change must not need a code edit, and a file that creates script elements may name only the sanctioned vendor addresses. (from run_257a38c6-850)
- 2026-12-11 · The pricing page's card and note classes are the site's own, not the kit's: components/Layout.tsx provides only .ss-cards and .ss-points base styles, so any new class a page emits needs its own rule in app/globals.css or — why: Turn 44 found .ss-info-card/.ss-note-item/.ss-set--notes absent from globals.css even though PricingPage.tsx emitted them for several rounds without a visual check catching it. (from run_dcc260e1-b25)
- 2026-12-11 · 本站的样式表有两条：components/native/recipe-styles.ts（设计配方，PageRenderer 以 &lt;link&gt; 注入）与 app/globals.css（import 自 app/layout.tsx，Next 提升到 head，因此在配方之后加载并覆盖同名 token）。改外观要改 globals.css，但 :root 里的 token 要和 recipe-styles.ts 里的同名 t — why: PageRenderer 的注释说「Next never injects app/globals.css」具有误导性：app/layout.tsx import 它，Next 16 会把样式表提升进渲染出的 head。2026-12-11 本轮据此确认 globals.css 确实生效，才把变量补全。 (from run_dcc260e1-b25)
- 2026-12-11 · 首页首屏实测后的五条硬约束：全站不要 1px 分割线（页眉靠底色、Options 靠 #221C17 填充分开）；主按钮 hover 不许加深填充（深红加深会让边缘掉到 3:1 以下，改 2px 纸白边 + 上浮 1px）；字段边 #8C7A63、纸面上次按钮边 #7A6450；工具必须有画出来的 error 态（data-state="error"）；字号只留 13/15/17/21/clamp 五级。 — why: run_b4bff294-db0-design 的渲染 measured_broken 逐条报出：design-tell:hairline 两处细线、controls:contrast 主按钮 hover 2.6:1/字段边 1.5:1/Stop 边 1.5:1、motion:arrival 结果无入场、tool-states:error 缺错误态、type_read 九种字号；这些已写入 design_system.components 与正文修正一节，下一轮不要再犯。 (from run_ccd95be3-930-design)
