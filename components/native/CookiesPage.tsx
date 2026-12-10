import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { LegalPage } from "./LegalPage";

export function CookiesPage(props: { content: PageContent; config: SiteConfig; route: Route }) {
  return <LegalPage {...props} />;
}
