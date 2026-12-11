/** Read a label from the site's string table, falling back when a key is not
 *  there yet. Keeps every visitor-facing word in one place (lib/ui-strings.ts)
 *  while a page is written against an older table. */
export function label(strings: unknown, key: string, fallback: string): string {
  const table = strings as Record<string, unknown> | null | undefined;
  const value = table?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}
