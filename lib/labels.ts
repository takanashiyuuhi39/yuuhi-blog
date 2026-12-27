export const categories = {
  ANIME: "动画",
  NOVEL: "书籍",
  MOVIE: "电影",
  MUSIC: "音乐",
  GAME: "游戏",
};
export const progress = { ACTIVE: "在看", DONE: "已看", WISH: "想看" };
export const access = {
  PUBLIC: "公开",
  FRIENDS: "暗号可见",
  PRIVATE: "仅自己",
};
const shanghaiTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
export function dateText(value: Date) {
  return shanghaiTime.format(value);
}
export function relative(value: Date, now: number) {
  const m = Math.floor((now - value.getTime()) / 60000);
  if (m < 1) return "刚刚";
  const full = dateText(value);
  const day = full.slice(0, 10);
  // Compare calendar days in the site's time zone, even when the server is in UTC.
  if (day !== dateText(new Date(now)).slice(0, 10)) {
    if (day === dateText(new Date(now - 86400000)).slice(0, 10))
      return "昨天 " + full.slice(11);
    return full;
  }
  if (m < 60) return m + " 分钟前";
  return Math.floor(m / 60) + " 小时前";
}
