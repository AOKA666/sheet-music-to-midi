// Every page renders the site's chrome around its own composition: the header
// (with the skip link it carries), the page's main landmark, and the footer.

import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";

export function PageShell({ path, children }: { path: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader currentPath={path} />
      <main id="content">{children}</main>
      <SiteFooter currentPath={path} />
    </>
  );
}
