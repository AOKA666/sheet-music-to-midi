// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
//
// The system: warm paper ground, ink type, one marker-yellow field (the band
// behind the headline, a flagged bar in the reader, the plan a buyer should
// pick), navy for anything the visitor presses or follows. Spectral sets the
// headings, IBM Plex Sans everything a visitor reads in passing.
export const recipeStyles: string = `:root{
--background:#F7F7F2;--surface:#FFFFFF;--surface-alt:#EDEEE6;--surface-deep:#E3E5D8;
--text:#16170F;--muted:#54574B;--line:#C9CBBC;--line-soft:#DCDDCF;
--accent:#F2B705;--accent-deep:#D9A400;--accent-soft:#FDEFBD;--on-accent:#16170F;
--secondary:#22304A;--secondary-soft:#E4E8F0;
--bad:#8C2F1E;--bad-soft:#F8E6E1;
--radius:16px;--radius-control:10px;--shadow-float:0 16px 34px rgba(22,23,15,.16);
--ease:cubic-bezier(.2,.7,.3,1)
}
html{background:var(--background);color:var(--text);-webkit-text-size-adjust:100%}
body{font-family:'IBM Plex Sans',-apple-system,'Segoe UI',sans-serif;font-size:17px;line-height:1.62;margin:0}
h1,h2,h3,h4{font-family:'Spectral',Georgia,'Times New Roman',serif;font-weight:600;letter-spacing:-.015em;text-wrap:balance;margin:0}
p{margin:0;text-wrap:pretty}
a{color:var(--text);text-decoration-line:underline;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:3px}
a:hover{text-decoration-color:var(--secondary)}
img{max-width:100%;height:auto}
:focus-visible{outline:3px solid var(--secondary);outline-offset:2px}
.ss-skip{position:absolute;left:12px;top:-60px;z-index:60;background:var(--text);color:#fff;padding:12px 18px;border-radius:var(--radius-control);text-decoration:none;font-weight:600}
.ss-skip:focus{top:12px}
.ss-wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 24px;box-sizing:border-box}
.ss-narrow{max-width:820px}
.ss-prose{max-width:68ch}
.ss-prose p+p{margin-top:.85em}
.ss-prose ul,.ss-prose ol{margin:.8em 0 0;padding-left:1.25em}
.ss-prose li+li{margin-top:.45em}
.ss-prose h3{font-size:1.24rem;margin:2em 0 .5em}
.ss-eyebrow{display:none}

/* ---------- chrome ---------- */
.ss-header{background:var(--surface);border-bottom:1px solid var(--line-soft);position:relative;z-index:40}
.ss-header-inner{display:flex;align-items:center;gap:22px;min-height:72px}
.ss-brand{display:inline-flex;align-items:center;gap:11px;text-decoration:none;flex:0 0 auto}
.ss-brand-mark{width:38px;height:38px;flex:0 0 auto;display:block}
.ss-brand-name{font-family:'Spectral',Georgia,serif;font-weight:600;font-size:1.14rem;letter-spacing:-.01em;line-height:1.1}
.ss-nav{display:flex;align-items:center;gap:6px;margin-left:12px}
.ss-nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 13px;border-radius:var(--radius-control);text-decoration:none;font-weight:500;color:var(--text)}
.ss-nav a:hover{background:var(--surface-alt);text-decoration:none}
.ss-nav a[aria-current="page"]{background:var(--accent-soft);text-decoration:none;font-weight:600}
.ss-header-end{margin-left:auto;display:flex;align-items:center;gap:10px}
.ss-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border-radius:var(--radius-control);font:inherit;font-weight:600;text-decoration:none;border:2px solid var(--secondary);background:var(--secondary);color:#fff;cursor:pointer;transition:background .12s var(--ease),border-color .12s var(--ease),transform .12s var(--ease)}
.ss-btn:hover{background:#16213A;border-color:#16213A;color:#fff}
.ss-btn:active{background:#0E1626;border-color:#0E1626;transform:translateY(1px)}
.ss-btn--ghost{background:transparent;color:var(--text);border-color:var(--line)}
.ss-btn--ghost:hover{background:var(--surface-alt);border-color:var(--text);color:var(--text)}
.ss-btn--accent{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.ss-btn--accent:hover{background:var(--accent-deep);border-color:var(--accent-deep);color:var(--on-accent)}
.ss-btn--block{width:100%}
.ss-menu-btn{display:none;align-items:center;justify-content:center;gap:8px;min-height:44px;min-width:44px;padding:0 14px;border-radius:var(--radius-control);border:1px solid var(--line);background:var(--surface);color:var(--text);font:inherit;font-weight:600;cursor:pointer}
.ss-menu-btn:hover{background:var(--surface-alt)}
.ss-drawer{position:absolute;left:0;right:0;top:100%;background:var(--surface);border-bottom:1px solid var(--line);box-shadow:var(--shadow-float);padding:8px 24px 18px}
.ss-drawer ul{list-style:none;margin:0;padding:0}
.ss-drawer a{display:flex;align-items:center;min-height:48px;text-decoration:none;font-weight:500;border-bottom:1px solid var(--line-soft)}
.ss-drawer a[aria-current="page"]{font-weight:700;color:var(--secondary)}
.ss-footer{background:var(--surface-alt);margin-top:64px;padding:44px 0 30px}
.ss-footer-grid{display:grid;grid-template-columns:1.4fr repeat(3,minmax(0,1fr));gap:32px 28px}
.ss-footer-brand{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.ss-footer-brand .ss-brand-name{font-size:1.05rem}
.ss-footer-note{color:var(--muted);font-size:.9rem;line-height:1.55;max-width:34ch}
.ss-footer h2{font-size:.95rem;font-family:'IBM Plex Sans',sans-serif;font-weight:700;letter-spacing:0;margin-bottom:10px}
.ss-footer ul{list-style:none;margin:0;padding:0}
.ss-footer li+li{margin-top:2px}
.ss-footer li a{display:inline-flex;align-items:center;min-height:36px;text-decoration:none;font-size:.95rem;color:var(--text)}
.ss-footer li a:hover{text-decoration:underline;text-decoration-color:var(--accent)}
.ss-footer-small{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;justify-content:space-between;margin-top:34px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:.86rem}
.ss-footer-small a{color:var(--muted)}

/* ---------- home hero: the marker band ---------- */
.ss-hero{background:var(--accent);color:var(--on-accent);padding:34px 0 30px}
.ss-hero-inner{display:block;max-width:980px}
.ss-hero h1{font-size:clamp(2rem,4.4vw,3.35rem);line-height:1.06;max-width:19ch}
.ss-hero-lead{margin-top:14px;font-size:clamp(1rem,1.35vw,1.16rem);line-height:1.5;max-width:62ch;color:#2A2B1B}
.ss-hero .ss-staff{display:block;width:100%;height:26px;margin-top:18px;opacity:.92}

/* ---------- the reader ---------- */
.ss-reader{margin-top:-1px;padding:26px 0 8px}
.ss-tool{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:22px;position:relative}
.ss-tool-head{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-bottom:16px}
.ss-tool-title{font-size:1.1rem;font-family:'IBM Plex Sans',sans-serif;font-weight:700;letter-spacing:0}
.ss-what{color:var(--muted);font-size:.9rem}
.ss-tool-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:20px;align-items:start}
.ss-inputs{display:flex;flex-direction:column;gap:16px;min-width:0}
.ss-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;min-height:168px;padding:20px;border:2px dashed #8A8C7A;border-radius:14px;background:#FFFDF6;cursor:pointer;transition:border-color .14s var(--ease),background .14s var(--ease)}
.ss-drop:hover,.ss-drop:focus-visible{border-color:var(--text);background:#FFF7DA}
.ss-drop.is-over{border-color:var(--text);background:var(--accent-soft);border-style:solid}
.ss-drop-icon{width:38px;height:38px;color:var(--secondary)}
.ss-drop-title{font-weight:600;font-size:1.02rem}
.ss-drop-hint{color:var(--muted);font-size:.86rem;max-width:38ch}
.ss-choose{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:8px;padding:0 18px;border-radius:var(--radius-control);border:2px solid var(--secondary);background:var(--surface);color:var(--secondary);font:inherit;font-weight:600;cursor:pointer}
.ss-choose:hover{background:var(--secondary-soft)}
.ss-file{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:.9rem;color:var(--text);background:var(--surface-alt);border-radius:var(--radius-control);padding:9px 12px}
.ss-file-name{font-weight:600;overflow-wrap:anywhere;min-width:0}
.ss-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.ss-field-label{font-weight:600;font-size:.92rem}
.ss-tempo-field{max-width:230px}
.ss-field-control{display:flex;align-items:center;gap:8px;border:2px solid #8A8C7A;border-radius:var(--radius-control);background:var(--surface);padding:0 12px;min-height:46px;box-sizing:border-box}
.ss-field-control:hover{border-color:var(--text)}
.ss-field-control:focus-within{border-color:var(--secondary)}
.ss-field-control input{flex:1 1 auto;width:100%;min-width:0;border:0;background:transparent;font:inherit;font-weight:600;padding:10px 0;color:var(--text)}
.ss-field-control input:focus{outline:none}
.ss-field-unit{color:var(--muted);font-size:.86rem}
.ss-start{min-height:52px;font-size:1.02rem}
.ss-primary{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;padding:0 20px;font:inherit;font-weight:600;background:var(--text);color:#fff;border:2px solid var(--text);border-radius:var(--radius-control);cursor:pointer;transition:background .12s var(--ease),border-color .12s var(--ease),transform .12s var(--ease)}
.ss-primary:hover{background:#000;border-color:#000}
.ss-primary:active{background:#31331F;border-color:#31331F;transform:translateY(1px)}
.ss-primary[aria-disabled="true"]{background:#6B6D5C;border-color:#6B6D5C;color:#fff}
.ss-primary[aria-disabled="true"]:hover{background:#5D5F50;border-color:#5D5F50}
.ss-demo{align-self:flex-start;min-height:44px;display:inline-flex;align-items:center;background:none;border:0;padding:0 2px;font:inherit;font-size:.9rem;color:var(--secondary);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px;cursor:pointer}
.ss-demo:hover{text-decoration-thickness:2px}
.ss-progress{display:flex;flex-direction:column;gap:7px;margin-top:4px}
.ss-progress-label{font-size:.9rem;font-weight:600;color:var(--secondary)}
.ss-bar{height:10px;border-radius:99px;background:var(--surface-deep);overflow:hidden}
.ss-bar-fill{height:100%;width:0;background:var(--accent);transition:width .2s linear}
.ss-progress-hint{font-size:.82rem;color:var(--muted)}
.ss-empty{background:var(--surface-alt);border-radius:var(--radius);padding:20px;color:var(--muted);font-size:.92rem;line-height:1.5}
.ss-error{background:var(--bad-soft);color:var(--bad);border:2px solid #D9A99B;border-radius:var(--radius-control);padding:11px 14px;font-size:.92rem;font-weight:600}
.ss-error-line{display:block}

/* ---------- result ---------- */
.ss-result{display:flex;flex-direction:column;gap:14px;min-width:0}
.ss-output-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ss-summary{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:.9rem;color:var(--muted)}
.ss-chip{display:inline-flex;align-items:center;gap:6px;background:var(--surface-alt);border-radius:99px;padding:4px 11px;font-size:.83rem;color:var(--text);font-weight:600}
.ss-chip--wide{background:var(--accent-soft);color:#3B3208}
.ss-transport{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.ss-transport [data-play]{width:auto;min-width:118px;flex:0 0 auto}
.ss-time{font-variant-numeric:tabular-nums;font-size:.9rem;color:var(--muted);white-space:nowrap}
.ss-seek{flex:1 1 180px;min-width:0;accent-color:var(--secondary);height:28px;margin:0}
.ss-roll{background:#FBFAF3;border:1px solid var(--line-soft);border-radius:12px;padding:10px;overflow:hidden}
.ss-roll-line{display:block;width:100%}
.ss-roll-bars{display:flex;justify-content:space-between;font-size:.74rem;color:var(--muted)}
.ss-roll-caption{font-size:.8rem;color:var(--muted);margin-top:6px;display:flex;gap:14px;flex-wrap:wrap}
.ss-bar--flagged{background:var(--accent)}
.ss-note{fill:var(--text);background:var(--text);border-radius:3px}
.ss-playhead{fill:var(--secondary);background:var(--secondary)}
.ss-editor{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--surface-alt);border-radius:var(--radius-control);padding:8px 10px;font-size:.86rem}
.ss-editor-value{font-weight:700;font-variant-numeric:tabular-nums}
.ss-again{display:inline-flex;align-items:center;min-height:44px;padding:0;background:none;border:0;font:inherit;font-weight:600;font-size:.9rem;color:var(--secondary);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.ss-export{min-height:48px}
.ss-flagged{font-size:.84rem;color:var(--muted)}

/* ---------- page body ---------- */
.ss-section{padding:44px 0}
.ss-section--tint{background:var(--surface-alt)}
.ss-section h2{font-size:clamp(1.5rem,2.5vw,2rem);line-height:1.15;margin-bottom:14px;max-width:24ch}
.ss-lede{font-size:1.04rem;color:var(--muted);max-width:66ch}
.ss-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px 40px;align-items:start}
.ss-points{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:12px}
.ss-points li{display:flex;gap:10px;align-items:flex-start;font-size:.97rem}
.ss-points li>div{flex:1 1 auto;min-width:0}
.ss-points .ss-num{font-family:'Spectral',Georgia,serif;font-weight:700;font-size:1.05rem;color:var(--secondary)}
.ss-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:22px}
.ss-card{background:var(--surface);border-radius:var(--radius);padding:20px;border:1px solid var(--line-soft)}
.ss-card h3{font-size:1.05rem;font-family:'IBM Plex Sans',sans-serif;font-weight:700;letter-spacing:0;margin-bottom:6px}
.ss-card p{font-size:.92rem;color:var(--muted)}
.ss-flag::before{content:'';display:inline-block;width:3px;height:1.1em;background:var(--accent);margin-right:10px;vertical-align:-.15em}
.ss-table{width:100%;border-collapse:collapse;font-size:.95rem;margin-top:18px;background:var(--surface);border-radius:12px;overflow:hidden}
.ss-table thead th{background:var(--text);color:#fff;text-align:left;font-weight:600;padding:11px 14px}
.ss-table td{padding:11px 14px;border-top:1px solid var(--line-soft);vertical-align:top}
.ss-table tbody tr:nth-child(even){background:var(--surface-alt)}
.ss-table caption{text-align:left;font-weight:600;padding-bottom:8px}
.ss-checked{font-size:.8rem;color:var(--muted);margin-top:8px}
.ss-faq{margin-top:8px;display:grid;gap:10px;max-width:840px}
.ss-faq details{background:var(--surface);border-radius:var(--radius-control);padding:2px 16px}
.ss-faq summary{cursor:pointer;min-height:48px;display:flex;align-items:center;font-weight:600;font-size:.98rem;list-style:none}
.ss-faq summary::-webkit-details-marker{display:none}
.ss-faq summary::after{content:"+";margin-left:auto;font-size:1.2rem;color:var(--muted)}
.ss-faq details[open] summary::after{content:"–"}
.ss-faq p{padding:0 0 14px;font-size:.94rem;color:var(--muted);max-width:70ch}
.ss-closing{background:var(--secondary);color:#fff;border-radius:var(--radius);padding:30px;display:flex;align-items:center;justify-content:space-between;gap:22px;flex-wrap:wrap}
.ss-closing h2{color:#fff;margin:0;font-size:1.5rem;max-width:26ch}
.ss-closing .ss-btn--accent{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.ss-closing .ss-btn--accent:hover{background:#FFD34D;border-color:#FFD34D}
.ss-contact-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:34px;align-items:start}
.ss-form{display:grid;gap:14px;background:var(--surface);border-radius:var(--radius);padding:22px;border:1px solid var(--line-soft)}
.ss-form .ss-field-control{padding:0 12px}
.ss-form textarea{width:100%;min-height:150px;border:2px solid #8A8C7A;border-radius:var(--radius-control);background:var(--surface);font:inherit;padding:11px 12px;box-sizing:border-box;resize:vertical}
.ss-form textarea:hover{border-color:var(--text)}
.ss-form textarea:focus-visible{border-color:var(--secondary)}
.ss-status{font-size:.9rem;font-weight:600;min-height:0}
.ss-status[data-tone="ok"]{color:#1F5130}
.ss-status[data-tone="bad"]{color:var(--bad)}
.ss-aside{background:var(--accent-soft);border-radius:var(--radius);padding:22px}
.ss-aside h2{font-size:1.2rem;margin-bottom:8px}
.ss-aside p,.ss-aside li{font-size:.94rem}
.ss-aside ul{margin:10px 0 0;padding-left:1.15em}
.ss-aside li+li{margin-top:6px}

/* ---------- pricing ---------- */
.ss-plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:26px;align-items:start}
.ss-plan{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:22px;display:flex;flex-direction:column;gap:12px}
.ss-plan--pick{border:2px solid var(--secondary);background:var(--surface)}
.ss-plan-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ss-plan-name{font-size:1.05rem;font-family:'IBM Plex Sans',sans-serif;font-weight:700;letter-spacing:0}
.ss-pick{background:var(--accent);color:var(--on-accent);border-radius:99px;padding:3px 10px;font-size:.76rem;font-weight:700}
.ss-price{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.ss-price-big{font-family:'Spectral',Georgia,serif;font-size:2.35rem;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.ss-price-per{color:var(--muted);font-size:.9rem}
.ss-price-note{font-size:.84rem;color:var(--muted)}
.ss-plan ul{list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:.92rem}
.ss-plan li{display:flex;gap:8px;align-items:flex-start}
.ss-plan li::before{content:"";width:9px;height:9px;margin-top:.5em;border-radius:2px;background:var(--accent)}
.ss-plan .ss-btn{margin-top:auto}
.ss-compare{overflow-x:auto;margin-top:20px}
.ss-terms-line{font-size:.84rem;color:var(--muted);margin-top:8px}

/* ---------- home hero carrying the tool ---------- */
.ss-hero-copy{max-width:58ch}
.ss-hero .ss-tool{margin-top:22px;border:0}
.ss-hero-note{margin-top:16px;font-size:.95rem;line-height:1.55;color:#2A2B1B;max-width:76ch}
.ss-section-body{min-width:0}
.ss-section h2{max-width:30ch}
.ss-section h2+.ss-lede{margin-top:4px}
.ss-steps{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:18px;max-width:940px}
.ss-steps li{display:flex;gap:14px;align-items:flex-start}
.ss-steps li>div{flex:1 1 auto;min-width:0}
.ss-step-num{flex:0 0 38px;font-family:'Spectral',Georgia,serif;font-size:1.55rem;line-height:1.1;font-weight:700;color:var(--secondary);font-variant-numeric:tabular-nums}
.ss-steps h3,.ss-points h3{font-family:'IBM Plex Sans',sans-serif;font-size:1rem;font-weight:700;letter-spacing:0;margin:0 0 4px}
.ss-steps p,.ss-points p{color:var(--muted);font-size:.96rem;max-width:64ch}
.ss-note-mark{display:block;flex:0 0 13px;width:13px;height:13px;margin-top:.4em;border-radius:3px;background:var(--accent)}
.ss-table-wrap{overflow-x:auto;margin-top:18px}
.ss-source{font-size:.85rem;white-space:nowrap}
.ss-end-wrap{padding-top:6px;padding-bottom:56px}
.ss-end-action{width:auto;min-width:240px}
.ss-legal h2{max-width:34ch}
.ss-legal .ss-section-body{max-width:74ch}
.ss-legal .ss-section-body p,.ss-legal .ss-section-body li{font-size:1rem}

@media (max-width:1080px){
.ss-footer-grid{grid-template-columns:1fr 1fr}
.ss-cards,.ss-plans{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:900px){
.ss-nav{display:none}
.ss-menu-btn{display:inline-flex}
.ss-header-end .ss-btn{display:none}
.ss-tool-grid{grid-template-columns:minmax(0,1fr)}
.ss-cols,.ss-contact-grid{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:620px){
.ss-header-inner{min-height:62px;gap:12px}
.ss-brand-mark{width:32px;height:32px}
.ss-brand-name{font-size:1rem}
.ss-wrap{padding:0 16px}
.ss-hero{padding:24px 0 22px}
.ss-hero h1{max-width:100%}
.ss-hero-lead{font-size:1rem}
.ss-reader{padding:14px 0 0}
.ss-tool{padding:15px;border-radius:12px}
.ss-drop{min-height:142px;padding:16px 12px}
.ss-tempo-field{max-width:100%}
.ss-section{padding:32px 0}
.ss-cards,.ss-plans{grid-template-columns:minmax(0,1fr)}
.ss-closing{padding:22px}
.ss-footer-grid{grid-template-columns:1fr 1fr}
.ss-footer-note{max-width:100%}
.ss-footer{margin-top:44px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}


/* ---------------------------------------------------------------------------
   Inner-page surfaces: pricing plans, policy documents, the contact form and
   the few parts of the reader the first block did not dress.
   --------------------------------------------------------------------------- */

/* Pricing ---------------------------------------------------------------- */
.ss-pricing { display: block; padding-top: 34px; padding-bottom: 8px; }
.ss-plans { display: block; margin: 0; }
.ss-plans-toggle {
  display: inline-flex;
  gap: 2px;
  padding: 4px;
  margin: 0 0 26px;
  border-radius: 999px;
  background: var(--surface, #fff);
  box-shadow: inset 0 0 0 1px var(--line, #dcdcd0);
}
.ss-toggle-option {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ink, #16170f);
  font: inherit;
  font-weight: 600;
  font-size: 15px;
  min-height: 44px;
  padding: 8px 20px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.ss-toggle-option:hover { background: var(--paper, #f7f7f2); }
.ss-toggle-option[aria-pressed="true"] { background: var(--ink, #16170f); color: #fff; }
.ss-toggle-option[aria-pressed="true"]:hover { background: var(--ink, #16170f); }
.ss-toggle-option:focus-visible { outline: 3px solid var(--navy, #22304a); outline-offset: 2px; }

.ss-plan-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  list-style: none;
  margin: 0;
  padding: 0;
  align-items: stretch;
}
.ss-plan {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 20px;
  border-radius: var(--radius, 14px);
  background: var(--surface, #fff);
  color: var(--ink, #16170f);
}
.ss-plan-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ss-plan-name { margin: 0; font-size: 19px; line-height: 1.2; }
.ss-plan-tag {
  margin: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--mark, #f2b705);
  color: var(--ink, #16170f);
  font-size: 12.5px;
  font-weight: 700;
}
.ss-plan-price { display: flex; align-items: baseline; gap: 4px; margin: 2px 0 0; }
.ss-plan-amount {
  font-size: 36px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.ss-plan-unit { font-size: 15px; color: var(--muted, #4b4c43); }
.ss-plan-terms { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--muted, #4b4c43); }
.ss-plan-blurb { margin: 2px 0 0; font-size: 15px; line-height: 1.5; }
.ss-plan-features { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 8px; font-size: 15px; line-height: 1.45; }
.ss-plan-features li { display: flex; gap: 9px; align-items: flex-start; }
.ss-plan-features li::before {
  content: "";
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  margin-top: 0.45em;
  border-radius: 2px;
  background: var(--ink, #16170f);
}
.ss-plan-buy {
  margin-top: auto;
  width: 100%;
  min-height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-weight: 600;
  text-decoration: none;
}
.ss-plan-soon {
  margin: auto 0 0;
  padding: 11px 14px;
  border-radius: var(--radius-control, 10px);
  background: var(--paper, #f7f7f2);
  color: var(--muted, #4b4c43);
  font-size: 14px;
  line-height: 1.3;
  font-weight: 600;
  text-align: center;
  box-shadow: inset 0 0 0 1px var(--line, #dcdcd0);
}
.ss-plans-note {
  margin: 18px 0 0;
  max-width: 64ch;
  font-size: 15px;
  line-height: 1.5;
  color: var(--muted, #4b4c43);
}
.ss-plan.is-recommended .ss-plan-soon {
  background: rgba(255, 255, 255, 0.1);
  color: #e7ecf4;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.3);
}
.ss-plan.is-recommended { background: var(--navy, #22304a); color: #fff; }
.ss-plan.is-recommended .ss-plan-unit,
.ss-plan.is-recommended .ss-plan-terms,
.ss-plan.is-recommended .ss-plan-blurb,
.ss-plan.is-recommended .ss-plan-soon,
.ss-plan.is-recommended .ss-plan-tag { color: #e7ecf4; }
.ss-plan.is-recommended .ss-plan-features li::before { background: var(--mark, #f2b705); }

/* Policy documents ------------------------------------------------------- */
.ss-doc { display: block; }
.ss-doc-band {
  background: var(--paper, #f7f7f2);
  padding: 44px 0 36px;
}
.ss-doc-title {
  margin: 0;
  max-width: 24ch;
  font-size: clamp(30px, 3.2vw, 42px);
  line-height: 1.08;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.ss-doc-lead {
  margin: 14px 0 0;
  max-width: 62ch;
  font-size: 17.5px;
  line-height: 1.55;
  color: var(--muted, #4b4c43);
  text-wrap: pretty;
}
.ss-doc-grid {
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
  gap: 56px;
  align-items: start;
  padding-top: 40px;
  padding-bottom: 64px;
}
.ss-doc-index { position: sticky; top: 86px; align-self: start; }
.ss-doc-index h2 {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: var(--muted, #4b4c43);
}
.ss-doc-index ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.ss-doc-index a {
  display: inline-block;
  padding: 6px 0;
  font-size: 15px;
  line-height: 1.35;
  color: var(--ink, #16170f);
  text-decoration: none;
}
.ss-doc-index a:hover { text-decoration: underline; text-underline-offset: 3px; }
.ss-doc-body { max-width: 68ch; }
.ss-doc-section { margin: 0 0 32px; scroll-margin-top: 96px; }
.ss-doc-section h2 { margin: 0 0 10px; font-size: 22px; line-height: 1.25; }
.ss-doc-section h3 { margin: 16px 0 4px; font-size: 16.5px; line-height: 1.35; }
.ss-doc-section p { margin: 0 0 12px; line-height: 1.65; }
.ss-doc-section p:last-child { margin-bottom: 0; }
.ss-doc-list, .ss-doc-steps { margin: 0 0 12px; padding-left: 20px; display: grid; gap: 12px; }
.ss-doc-list li::marker, .ss-doc-steps li::marker { color: var(--muted, #4b4c43); }
.ss-doc-back { margin: 30px 0 0; }
.ss-doc-back a { color: var(--ink, #16170f); font-weight: 600; text-underline-offset: 3px; }

/* Contact ---------------------------------------------------------------- */
.ss-contact-wrap { padding-top: 40px; padding-bottom: 4px; }
.ss-contact-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.65fr);
  gap: 56px;
  align-items: start;
}
.ss-form-title { margin: 0 0 16px; font-size: 22px; line-height: 1.25; }
.ss-field-hint { margin: 6px 0 0; font-size: 14px; line-height: 1.45; color: var(--muted, #4b4c43); }
.ss-form-send { min-height: 48px; margin-top: 6px; }
.ss-form-note { margin: 14px 0 0; font-size: 14px; line-height: 1.5; color: var(--muted, #4b4c43); }
.ss-form textarea { min-height: 168px; resize: vertical; }

/* The reader's bar number in the margin of the roll ---------------------- */
.ss-bar-flag {
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  fill: var(--muted, #4b4c43);
}

@media (max-width: 1000px) {
  .ss-plan-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ss-doc-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; padding-top: 28px; padding-bottom: 48px; }
  .ss-doc-index { position: static; }
  .ss-doc-index ol { display: flex; flex-wrap: wrap; gap: 4px 16px; }
  .ss-contact-grid { grid-template-columns: minmax(0, 1fr); gap: 36px; }
}

@media (max-width: 620px) {
  .ss-plan-grid { grid-template-columns: minmax(0, 1fr); }
  .ss-doc-band { padding: 30px 0 26px; }
  .ss-doc-title { font-size: 30px; }
  .ss-doc-lead { font-size: 16.5px; }
  .ss-plan { padding: 20px 18px; }
}

/* --- One-screen fit: the reader's whole loop on a 1440x900 desktop ----- */
.ss-hero { padding: 12px 0 20px; }
.ss-hero h1 { font-size: clamp(1.8rem, 3.2vw, 2.42rem); line-height: 1.15; max-width: 27ch; }
.ss-hero-lead { font-size: 1rem; line-height: 1.5; margin: 6px 0 0; max-width: 66ch; }
.ss-tool { padding: 16px 18px 18px; }
.ss-tool-grid { gap: 22px; }
.ss-tool-head { margin-bottom: 8px; }
.ss-tool-title { font-size: 1.02rem; }
.ss-field-label { margin: 0 0 6px; font-size: 0.86rem; }
.ss-drop { min-height: 148px; padding: 12px 14px; gap: 4px; }
.ss-drop-icon { width: 22px; height: 22px; margin-bottom: 2px; }
.ss-drop-title { font-size: 0.95rem; }
.ss-drop-hint { font-size: 0.8rem; }
.ss-choose { min-height: 34px; padding: 5px 14px; font-size: 0.88rem; }
.ss-inputs .ss-source { margin: 8px 0 0; padding: 0; max-height: 104px; display: flex; align-items: center; justify-content: center; }
.ss-inputs .ss-source img { max-height: 96px; width: auto; max-width: 100%; border-radius: 4px; }
.ss-inputs .ss-field { margin: 10px 0 0; display: flex; align-items: center; gap: 10px; }
.ss-inputs .ss-field > label { margin: 0; font-size: 0.86rem; }
.ss-tempo-field { display: flex; align-items: center; gap: 6px; }
.ss-field-control { min-height: 38px; padding: 4px 10px; }
.ss-primary.ss-start { margin-top: 12px; min-height: 50px; }
.ss-demo { margin: 8px 0 0; padding: 2px 0; min-height: 24px; background: none; border: 0; color: var(--ink, #1c1d18); font: inherit; font-size: 0.86rem; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; align-self: flex-start; }
.ss-demo:hover { color: var(--accent-ink, #6b2f0e); }
.ss-result { gap: 10px; }
.ss-output { gap: 10px; }
@media (max-width: 860px) {
  .ss-hero { padding: 10px 0 12px; }
  .ss-hero h1 { font-size: clamp(1.58rem, 6.6vw, 1.95rem); line-height: 1.18; }
  .ss-hero-lead { margin-top: 4px; font-size: 0.95rem; }
  .ss-drop { min-height: 150px; }
  .ss-inputs .ss-source { margin-top: 6px; max-height: 62px; }
  .ss-inputs .ss-source img { max-height: 56px; }
  .ss-tempo-field { width: 100%; }
  .ss-primary.ss-start { margin-top: 10px; min-height: 52px; }
  .ss-demo { margin-top: 4px; }
}


/* --- Brand image, paused sales --- */
.brand-logo{display:block;width:38px;height:38px;border-radius:10px;flex:0 0 38px}
.ss-plan-soon{display:flex;align-items:center;min-height:48px;margin:0;font-size:.98rem;font-weight:600;color:#4a4b42}

/* --- Empty read, example credit --- */
.ss-demo-credit{margin:6px 0 0;font-size:.82rem;line-height:1.4;color:var(--muted);max-width:52ch}
.ss-empty-state{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.ss-empty-state .ss-empty{margin:0}
.ss-empty-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.ss-empty-actions .ss-demo{margin:0;min-height:40px;padding:8px 14px}
.ss-empty-hint{margin:0;font-size:.82rem;line-height:1.4;color:var(--muted);max-width:56ch}
.ss-file-input{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}

/* --- Free page limit note under a cut result --- */
.ss-limit{margin-top:14px;padding:14px 16px;border-radius:var(--radius-control);background:var(--surface-alt);display:flex;flex-direction:column;gap:6px;max-width:52ch}
.ss-limit-line{font-size:15px;line-height:1.5;color:var(--text);margin:0}
.ss-limit-link{align-self:flex-start;display:inline-flex;align-items:center;min-height:24px;font-weight:600;color:var(--secondary);text-decoration-line:underline;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:3px}
.ss-limit-link:hover{text-decoration-color:var(--secondary)}
`;
