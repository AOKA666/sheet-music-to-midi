// Bing Webmaster Tools verifies a site in two ways: the msvalidate.01 meta
// tag on the home page (rendered by components/PageRenderer.tsx) and a
// BingSiteAuth.xml file at the domain root. The file method survives a head
// that a crawler never parses, so the site answers both.
//
// The token lives once, in lib/site-config.json (bingSiteVerification), and is
// written here from that value: a hand-written copy in public/ could drift
// from the meta tag and the two would disagree about which site is verified.
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";

const configPath = path.join(process.cwd(), "lib", "site-config.json");
const config = JSON.parse(await readFile(configPath, "utf8"));
const token = typeof config.bingSiteVerification === "string" ? config.bingSiteVerification.trim() : "";
const target = path.join(process.cwd(), "public", "BingSiteAuth.xml");

if (!/^[A-Za-z0-9_-]{8,200}$/.test(token)) {
  // No usable token: leave no stale file behind, so the site never claims a
  // verification for a different site.
  await rm(target, { force: true });
  console.log("bing verification: no token in lib/site-config.json, no BingSiteAuth.xml written");
} else {
  await writeFile(target, `<?xml version="1.0"?>\n<users>\n  <user>${token}</user>\n</users>\n`, "utf8");
  console.log(`bing verification: wrote public/BingSiteAuth.xml (${token.length} char token)`);
}
