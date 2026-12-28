# 夕日 · Yuuhi

个人站点模板，包含 MDX 博客、动态、作品集、相册、阅览记录和管理后台。基于 Next.js 16 App Router、React 19、TypeScript 和 Prisma 6，支持本地 PostgreSQL 或 Neon PostgreSQL。可选用 GCS 双桶、Twikoo 评论和 Cloud Run 容器部署。

## 本地启动

准备 Node.js 24、npm 和一个空的 PostgreSQL 数据库。先安装依赖，再把 [.env.example](.env.example) 复制为 `.env`。

```sh
npm ci
```

填写下列变量。不要将真实配置或凭据提交到仓库。

| 变量 | 用途 |
| --- | --- |
| `DATABASE_URL` | 本地 PostgreSQL 连接串或 Neon 提供的连接串 |
| `ADMIN_PASSWORD` | 管理员登录密码 |
| `SESSION_SECRET` | 独立的随机会话密钥，至少 32 个字符 |
| `FRIENDS_PASSCODE` | 首次写入示例数据时设置的好友口令 |
| `SITE_URL` | 可选，默认 `http://127.0.0.1:3000`。正式部署时填写公开网址。若已设置 `NEXT_PUBLIC_SITE_URL`，后者优先 |

```sh
npx prisma generate
npm run db:deploy
npm run db:seed
npm run db:init-config
npm run db:import-posts
npm run dev
```

打开 [首页](http://127.0.0.1:3000) 或 [后台](http://127.0.0.1:3000/admin)。示例脚本会更新站点资料、写入内容并清理部分旧示例作品，仅建议在新库运行。可在 `lib/site.ts` 修改默认资料，文章由后台管理。类型检查运行 `npm run typecheck`。构建时 `next/font` 需要能获取 Google Fonts 字体。

## 文章后台管理与项目排序

在 `/admin` 的「文章」中可新建、编辑、发布、撤回或删除文章。新文章默认保存为草稿，仅后台可见。公开页面在下一次请求时读取最新内容，无需重新构建。发布日期按 `YYYY-MM-DD` 排序，不用于定时发布。正文支持 Markdown 和 Note、Tip、Warning 提示框，不执行 JavaScript。

在「项目」中填写排序值，数字越小越靠前。同值时新建的项目在前。点击「上移」或「下移」会按新顺序从 0 开始连续编号。

作品页将排序第一的项目展示为精选大卡片。首页的 RSS 图标可复制订阅地址，订阅源仍为 `/rss.xml`。

### 从已有文章后台的版本升级

确认目标数据库后，运行 `npx prisma generate` 和 `npm run db:deploy` 应用阅览排序迁移，无需重新导入文章。后台「阅览」中的「自定义顺序」支持填写排序值或上移、下移。首页仅展示前两条公开且精选的记录，数量不足时不补位。

在「评论与看板娘」中展开「分页面与互动语录」，可编辑七组页面文案、深夜提示和连续点击语录。每组最多 20 条，每条最多 60 字，留空恢复默认。普通点击还会从通用语录中抽取。语录沿用已有 JSON 配置，无需单独迁移。

### 从文件版升级

确认目标数据库后，在项目根目录依次执行以下命令，再部署新版应用。已有数据库无需重新运行示例数据脚本。

```sh
npx prisma generate
npm run db:deploy
npm run db:import-posts
```

导入脚本以 `content/posts/*.mdx` 的文件名作为 slug，保留源文件并跳过数据库中已有的同名文章。删除文章或修改 slug 后重新导入，会再次创建原 slug 对应的文章。

## 存储与部署

本地开发可将存储配置留空，上传文件保存在 `uploads/`。在 Cloud Run 上使用两个不同的桶，并通过运行服务账号的应用默认凭据（ADC）访问。仅本地有需要时将 `GOOGLE_APPLICATION_CREDENTIALS` 指向仓库外的凭据文件。

- `GCS_BUCKET_NAME` 为图片桶，兼容旧变量 `GCS_BUCKET`。公开图片通过对象网址访问。受限图片上传前用 AES-256-GCM 加密，`MEDIA_ENCRYPTION_KEY` 需为 64 位十六进制字符串。请妥善备份，丢失后无法解密旧图。
- `GCS_AUDIO_BUCKET_NAME` 为私有音频桶，关闭匿名读取。音频由应用通过 `/media/` 提供。生产环境缺少该桶时音频上传会失败。

`Dockerfile` 生成 standalone 镜像，默认监听 8080。部署前对目标库运行迁移，运行时注入数据库和密钥配置。不要把密钥写入构建参数。阅览同步可按需配置 Bangumi、Steam、TMDB 和定时任务，见[同步说明](docs/shelf-sync.md)。

## 评论与 CSP

评论默认关闭。在后台启用 Twikoo 并填写环境 ID 或服务地址。如需在 CSP 中声明评论服务，构建前设置 `TWIKOO_ORIGIN=https://comments.example.org`，使用自己的 HTTPS 源，可含端口，不含路径、查询参数、片段或用户信息。Docker 构建时传入 `--build-arg TWIKOO_ORIGIN=https://comments.example.org`。修改后重新构建。

未设置或格式无效时，`connect-src` 仅列出 `'self'`。`Content-Security-Policy-Report-Only` 仅报告违规，不拦截请求。它不会替你配置 Twikoo 服务。

## 可选看板娘

默认关闭。也可以在后台选择静态模式并上传立绘，无需 Live2D。

启用动态模式前，请自行取得模型、官方 Cubism Core 和兼容组件的合法授权，并确认允许网站分发。

1. 将模型、纹理和动作等文件放入 `public/mascot/example/`，在后台填写实际入口，如 `/mascot/example/model.model3.json`。
2. 将官方 Core 和适配脚本放入 `public/mascot/runtime/`。入口 `l2d-widget.min.js` 需负责加载 Core，并提供 `window.L2D_WIDGET.createWidget` 接口，详见 [加载代码](components/live2d.ts)。单独放入 Core 无法启动组件。
3. 构建前准备好文件，在后台选择 Live2D 模式并配置备用立绘。`public/mascot/` 已被 Git 忽略，部署时需单独提供。使用 gcloud 从本地提交构建时，`.gcloudignore` 会重新包含该目录。请检查构建上下文，避免意外发布未授权文件。

## 许可

项目代码采用 [MIT](LICENSE)。字体、依赖和插图来源见[第三方声明](THIRD_PARTY_NOTICES.md)。
