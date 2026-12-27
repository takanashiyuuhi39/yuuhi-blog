import type { Shelf } from "@prisma/client";
import { ArrowUpRight } from "lucide-react";

const sources: Record<string, string> = {
  manual: "手动",
  bangumi: "Bangumi",
  steam: "Steam",
  tmdb: "TMDB",
  bilibili: "哔哩哔哩",
  douban_import: "豆瓣",
  weread: "微信读书",
  dllibrary: "DLlibrary",
  kugou: "酷狗",
};
export function ShelfSource({
  s,
}: {
  s: Pick<Shelf, "source" | "externalUrl">;
}) {
  const label = sources[s.source] || "外站";
  const url = s.externalUrl && URL.parse(s.externalUrl);
  return url && /^https?:$/.test(url.protocol) ? (
    <a
      className="shelf-source"
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
      <ArrowUpRight size={13} />
    </a>
  ) : (
    <span className="shelf-source">{label}</span>
  );
}
