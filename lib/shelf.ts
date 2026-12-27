import type { Shelf } from "@prisma/client";
export const states = {
  watching: "在看",
  planned: "想看",
  completed: "已完成",
  paused: "搁置",
  dropped: "抛弃",
};
export type State = keyof typeof states;
export const legacy = {
  watching: "ACTIVE",
  planned: "WISH",
  completed: "DONE",
  paused: "WISH",
  dropped: "WISH",
} as const;
export const hints = {
  ANIME: ["集", "制作公司", "TV Animation"],
  NOVEL: ["卷", "作者", "出版社"],
  MOVIE: ["部", "导演", "片长"],
  MUSIC: ["首", "艺术家", "专辑名"],
  GAME: ["章", "开发商", "游戏平台"],
};
export function state(s: Shelf): State {
  if (s.status && Object.hasOwn(states, s.status)) return s.status as State;
  return ({ ACTIVE: "watching", WISH: "planned", DONE: "completed" } as const)[
    s.progress
  ];
}
export function labels(category?: Shelf["category"]) {
  return {
    ...states,
    ...(category === "NOVEL"
      ? { watching: "在读", planned: "想读" }
      : category === "MUSIC"
        ? { watching: "在听", planned: "想听" }
        : category === "GAME"
          ? { watching: "在玩", planned: "想玩" }
          : {}),
  };
}
export function amount(s: Shelf) {
  if (s.progressCurrent == null && !s.progressTotal) return "";
  const fmt = (n: number) => String(n).padStart(2, "0");
  return (
    fmt(
      s.progressCurrent ?? (state(s) === "completed" ? s.progressTotal! : 0),
    ) +
    (s.progressTotal ? " / " + fmt(s.progressTotal) : "") +
    " " +
    (s.progressUnit || hints[s.category][0])
  );
}
