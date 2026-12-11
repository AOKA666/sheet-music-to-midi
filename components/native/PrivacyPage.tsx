// Privacy: the legal shell, with the policy stated on this page alone.
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { LegalPage } from "./LegalPages";

export function PrivacyPage({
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
