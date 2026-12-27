import type { ReactNode } from "react";

const annotation = /([\p{Script=Han}々]+)《([^《》\r\n]+)》/gu;

export function plainQuote(text: string) {
  return text.replace(annotation, "$1");
}

function annotatedQuote(text: string) {
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(annotation)) {
    const [token, base, reading] = match;
    parts.push(text.slice(offset, match.index));
    parts.push(
      <ruby className="quote-ruby" key={match.index}>
        {base}
        <rt>{reading}</rt>
      </ruby>,
    );
    offset = match.index + token.length;
  }
  parts.push(text.slice(offset));
  return parts;
}

export function Introduction({
  bio,
  furigana,
}: {
  bio: string;
  furigana: boolean;
}) {
  if (!bio) return null;
  return (
    <p lang="ja" className="introduction">
      {furigana ? annotatedQuote(bio) : plainQuote(bio)}
    </p>
  );
}
