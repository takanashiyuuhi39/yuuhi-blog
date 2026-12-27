import "dotenv/config";
import { db } from "../lib/db";
import { profile, github } from "../lib/site";
import type { Prisma } from "@prisma/client";

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
async function main() {
  const passcode = process.env.FRIENDS_PASSCODE;
  if (!passcode) throw Error("请先配置 FRIENDS_PASSCODE");
  const moments: Prisma.MomentCreateManyInput[] = [
    {
      id: "enoden",
      body: "在镰仓等到了一列开往落日的电车。\n海风吹过来，刚好是喜欢的温度。",
      place: "镰仓 · 七里滨",
      mood: "愉快",
      tags: ["海边散步", "江之电"],
      images: ["/art/shichirigahama.webp"],
      publishAt: ago(125),
    },
    {
      id: "friends",
      body: "给知道暗号的朋友留个位置。下次来家里听唱片吧，我学会了做**柚子气泡水**。",
      visibility: "FRIENDS",
      images: ["/art/record.webp"],
      mood: "期待",
      publishAt: ago(680),
    },
    {
      id: "private",
      body: "给自己的一封短笺。记得把这趟旅行的车票夹进手帐里。",
      visibility: "PRIVATE",
      publishAt: ago(825),
    },
    {
      id: "coffee",
      body: "下午的光正好落在本子上。今天把电脑留在了家里，带着铅笔出门，**画完了一整页的云**。",
      place: "窗边咖啡店",
      images: ["/art/coffee.webp", "/art/hill.webp"],
      tags: ["手帐", "速写"],
      publishAt: ago(1500),
    },
    {
      id: "notes",
      body: "写完了小站的第一篇文章。\n\n> 愿每个普通的日子，都有一点值得收藏的光。",
      tags: ["建站日记"],
      publishAt: ago(3300),
    },
    {
      id: "scheduled",
      body: "定时明信片，寄给一个月后的自己。",
      publishAt: ago(-43200),
    },
    {
      id: "expired",
      body: "已经过期的散步邀请。",
      publishAt: ago(4500),
      expireAt: ago(3000),
    },
  ];
  const shelf: Prisma.ShelfCreateManyInput[] = [
    {
      id: "frieren",
      title: "葬送的芙莉莲",
      category: "ANIME",
      progress: "ACTIVE",
      cover: "/art/elf.webp",
      rating: 5,
      review: "人类的时间很短，回忆却可以走很远。",
    },
    {
      id: "rain",
      title: "春宵苦短，少女前进吧！",
      category: "NOVEL",
      progress: "ACTIVE",
      cover: "/art/rain.webp",
      rating: 4,
      review: "京都的夜晚，连偶遇都有奇妙的节奏。",
    },
    {
      id: "name",
      title: "你的名字。",
      category: "MOVIE",
      progress: "DONE",
      cover: "/art/stars.webp",
      rating: 5,
      review: "记不住名字，却一直记得那片黄昏。",
    },
    {
      id: "vinyl",
      title: "夜の彷徨",
      category: "MUSIC",
      progress: "DONE",
      cover: "/art/record.webp",
      rating: 4,
      review: "吉他响起，窗外的路灯一盏一盏亮了。",
    },
    {
      id: "wind",
      title: "起风了",
      category: "MOVIE",
      progress: "WISH",
      cover: "/art/hill.webp",
      rating: 0,
      review: "想留给下一个风吹进房间的午后。",
    },
    {
      id: "cafe",
      title: "在咖啡冷掉之前",
      category: "NOVEL",
      progress: "DONE",
      cover: "/art/coffee.webp",
      rating: 4,
      review: "回到过去的四次机会，都只有一杯咖啡那么长。",
    },
  ];
  const project = {
    title: "HoshiYomi",
    summary:
      "一款基于 Hoshi Reader 的 Android 日语 EPUB 阅读器。可自动标注假名、逐处修正读音，支持 Yomitan 查词和 Anki 制卡。",
    stack: ["Kotlin", "Jetpack Compose", "Rust"],
    preview: "/art/coffee.webp",
    github: github + "/Hoshi-Yomi-Android",
    url: github + "/Hoshi-Yomi-Android/releases/latest",
  };
  await db.$transaction([
    db.settings.upsert({
      where: { id: 1 },
      update: profile,
      create: {
        ...profile,
        now: "正在打磨个人小站的细节，\n顺便学习一点日语。",
        passcode,
        nowUpdated: ago(35),
      },
    }),
    db.moment.createMany({ data: moments, skipDuplicates: true }),
    db.moment.updateMany({
      where: { id: "enoden", images: { equals: ["/art/train.webp"] } },
      data: { images: ["/art/shichirigahama.webp"] },
    }),
    db.shelf.createMany({
      data: shelf.map((s, i) => ({ ...s, updatedAt: ago(i * 120) })),
      skipDuplicates: true,
    }),
    db.work.deleteMany({
      where: {
        OR: [
          { id: "memos", title: "Memos" },
          { id: "excalidraw", title: "Excalidraw" },
        ],
      },
    }),
    db.work.upsert({
      where: { id: "hoshiyomi" },
      create: { id: "hoshiyomi", ...project },
      update: project,
    }),
  ]);
  console.log("示例内容已写入");
}
main().finally(() => db.$disconnect());
