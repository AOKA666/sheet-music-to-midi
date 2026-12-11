import type { ReactNode } from "react";

// The approved copy carries links as `[words](https://…)`; this renders them as
// real anchors, so a source the copy names is a link a visitor can follow.
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  LINK.lastIndex = 0;
  while ((match = LINK.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const external = /^https?:\/\//i.test(match[2]);
    parts.push(
      <a key={`l${key++}`} href={match[2]} rel={external ? "noopener" : undefined}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
