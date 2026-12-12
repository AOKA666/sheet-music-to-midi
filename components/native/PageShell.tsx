// Every page renders the site's chrome around its own composition: the header
// (with the skip link it carries), the page's main landmark, and the footer.

import type { ReactNode } from "react";
import { siteConfig } from "../../lib/site-config";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { AnalyticsTags } from "./AnalyticsTags";

export function PageShell({ path, children }: { path: string; children: ReactNode }) {
  return (
    <>
      <AnalyticsTags />
      <SiteHeader config={siteConfig} currentPath={path} />
      <main id="content">{children}</main>
      <SiteFooter config={siteConfig} currentPath={path} />
    </>
  );
}
