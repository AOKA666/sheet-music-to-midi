// Cookies: the legal shell, with the site's own storage policy.
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { LegalPage } from "./LegalPages";

export function CookiesPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  return <LegalPage content={content} config={config} route={route} />;
}
