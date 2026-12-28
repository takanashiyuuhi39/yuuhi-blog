import type { PageQuotes } from "@/lib/community";

export const groupLabels = {
  home: "首页",
  blog: "文章与归档",
  shelf: "阅览",
  albums: "相册",
  works: "项目",
  moments: "动态",
  about: "关于",
  night: "深夜（23:00–04:59）",
  rapidTap: "连续点击（3 秒内至少 3 次）",
} satisfies Record<keyof PageQuotes, string>;

export const defaults = {
  home: ["窗边还留着一个座位。", "今天想从哪一页读起？", "慢慢逛，茶还温着。"],
  blog: [
    "读到喜欢的句子，不妨停一停。",
    "有些段落，读第二遍才有回声。",
    "把书签夹在这里吧。",
  ],
  shelf: [
    "最近有哪部作品，让你舍不得看完？",
    "这一架，放着最近的心头好。",
    "片尾曲也值得听完。",
  ],
  albums: [
    "快门落下时，风也被留下了。",
    "你先看见的是光，还是影子？",
    "这页适合慢慢看。",
  ],
  works: [
    "每件作品，都从一个小念头开始。",
    "草稿里的点子，在这里有了形状。",
    "挑一件感兴趣的，进去看看吧。",
  ],
  moments: [
    "今天的小事，也值得记上一笔。",
    "这里收着日子里的片言只语。",
    "这一刻，刚好够写一行。",
  ],
  about: ["很高兴在这里认识你。", "这一页，聊聊写字的人。", "谢谢你读到这里。"],
  night: ["夜深了，剩下的明天再读吧。", "记得让眼睛歇一歇。晚安。"],
  rapidTap: [
    "听见啦，轻一点就好。",
    "再戳一下，书签要掉了。",
    "慢一点，我还在翻页呢。",
  ],
} satisfies Required<PageQuotes>;

export function groupLines(key: keyof PageQuotes, custom?: PageQuotes) {
  return custom?.[key]?.length ? custom[key] : defaults[key];
}

export function pageLines(path: string, custom?: PageQuotes) {
  if (path === "/") return groupLines("home", custom);
  if (path === "/archive") return groupLines("blog", custom);
  if (path === "/moments") return groupLines("moments", custom);
  if (path === "/about") return groupLines("about", custom);
  const section = path.split("/")[1];
  switch (section) {
    case "posts":
    case "blog":
      return groupLines("blog", custom);
    case "shelf":
    case "albums":
    case "works":
      return groupLines(section, custom);
    default:
      return [];
  }
}

export const greetings = [
  "你好，今天过得怎么样？",
  "你来啦，坐一会儿吧。",
  "见到你真好。",
];

export function isLate() {
  const hour = new Date().getHours();
  return hour >= 23 || hour < 5;
}

export function pickLine(pool: string[], previous?: string) {
  const unique = [...new Set(pool)];
  const choices =
    unique.length > 1 ? unique.filter((line) => line !== previous) : unique;
  return choices[Math.floor(Math.random() * choices.length)];
}
