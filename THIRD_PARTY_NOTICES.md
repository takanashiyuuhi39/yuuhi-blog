# 第三方声明

项目代码的 MIT 许可不改变第三方作品各自的许可。分发构建产物时请保留相应版权和许可声明。

## 字体

- Ma Shan Zheng，© 2018 The MaShanZheng Project Authors，采用 SIL Open Font License 1.1。仓库保留了[许可全文](public/fonts/ma-shan-zheng-OFL.txt)。
- Inter、JetBrains Mono、Noto Sans SC、Noto Serif SC、Noto Serif JP 通过 Fontsource 引入，软件包标注 OFL-1.1。
- Shippori Mincho 和 Zen Kurenaido 由 `next/font/google` 在构建时获取。请随分发的字体保留各自的上游许可。
- 霞鹜文楷由 `lxgw-wenkai-webfont` 提供。该封装包为 MIT，字体本身的许可见[上游字体项目](https://github.com/lxgw/LxgwWenKai)。

## 依赖与外部服务

Next.js、React、Prisma、Neon、Google Cloud Storage 客户端、Sharp、MDX 等由 npm 安装。直接依赖见 [package.json](package.json)，锁定版本及许可元数据见 [package-lock.json](package-lock.json)。完整条款以相应版本的 LICENSE、NOTICE 等文件为准。

启用评论时，浏览器从 jsDelivr 加载 Twikoo。网易云音乐、Bangumi、Steam、TMDB 等外部服务及其返回的内容受各自条款约束。

## 图片与 Live2D

`public/art/` 中的八张 WebP 为项目记录的 AI 生成素材，见[插图记录](docs/artwork.md)和[素材来源](docs/visual-sources.md)。未收录来源不明的横幅和其他项目的阅读页截图。

**本项目不包含任何 Live2D 模型或 Live2D Cubism Core/SDK 二进制文件**。仓库仅提供接入代码，不授予模型、运行库或相关素材的使用和再分发权。
