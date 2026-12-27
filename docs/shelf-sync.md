# 阅览同步

## 启用

迁移文件为 [20261227020000_shelf_sync](../prisma/migrations/20261227020000_shelf_sync/migration.sql)。它给阅览专用的 Category 枚举追加 GAME，给 Shelf 增加五个字段及复合唯一索引。PostgreSQL 默认允许多个外部 ID 为空的手动条目。

- 已由 Prisma Migrate 管理且此前六个迁移都已应用的数据库，可执行 `npm run db:deploy`。
- 已有表、没有迁移历史的数据库，先核对结构。若此前的表和列已就绪，仅对目标库执行以下单文件迁移。它不会补记旧迁移历史，后续切换到 Prisma Migrate 前仍需核对基线。不要在已有业务库运行初始化或 seed。

```powershell
npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261227020000_shelf_sync/migration.sql
```

重新生成客户端并重启应用。进入管理后台的「阅览」，展开「外站同步 · Bangumi」，填写个人主页 /user/ 后的用户名或 UID，选择类别，保存后点击「立即同步」。配置和最近一次结果存在 SiteConfig 的独立记录 `shelf-sync:bangumi` 中。站点设置仍使用 `default`。

## 定时调用

- `PUT /api/admin/shelf/sync` 保存配置，`POST /api/admin/shelf/sync` 使用已保存的配置同步。两个操作均需管理员登录。
- 调度器向 `POST /api/cron/shelf-sync` 发送请求，携带 `Authorization: Bearer <CRON_SYNC_SECRET>`。仅在服务器和调度器中配置密钥。未配置返回 503，缺失或错误凭据返回 401。并发执行返回 409。
- `BGM_ACCESS_TOKEN` 是可选的服务端环境变量。即使令牌有私密收藏读取权限，也只导入标为公开的记录。不要为这两个变量添加 NEXT_PUBLIC_ 前缀。

## 数据规则

[Bangumi v0](https://bangumi.github.io/api/) 按类别分页读取，每页最多 50 条。单次请求超时 10 秒，临时网络错误和 5xx 最多重试一次。拉取超过约两分钟时可分批选取类别。完整拉取后才事务写入。上游中断或事务失败时，保留原阅览数据。

- 按来源和条目 ID 匹配。重跑会刷新未锁定记录的同步时间，计作更新。重复、私密和锁定条目计作跳过。单条数据异常列入失败摘要，其他有效条目继续处理。
- 同步会刷新名称、类别、状态、进度、年份和官方封面。保留本地短评、备注、自传封面及已有评分。个人十分制评分除以二后四舍五入，零表示未评分。锁定后整条跳过。
- 不导入外站评论或标签，不按标题合并手动记录。切换账号、取消收藏或改为私密不会撤下已导入条目。若要从本站移除，需在后台自行管理。
- 访客页面只查询本地数据库。封面由浏览器按需加载，外站限流或拒绝外链时显示标题占位。

## 隔离回归

将 `SHELF_TEST_URL` 指向具有建库权限的本机 PostgreSQL 地址（主机为 127.0.0.1），执行 `npx tsx scripts/test-shelf-sync.ts`。脚本在随机命名的临时数据库中重放迁移，模拟 API 并断言结果，结束后仅移除自己创建的临时库。

## 批次 2A 扩展

增量迁移为 [20261227040000_shelf_batch2a](../prisma/migrations/20261227040000_shelf_batch2a/migration.sql)，为 `Shelf` 新增 4 个无损字段：`isVisible`（默认 `true`）、`isFeatured`（默认 `false`）、`embedProvider`（可选，白名单 `"netease_song"`）、`embedId`（可选，纯数字 `/^\d{1,15}$/`）。旧库未应用该迁移时，`lib/shelf-repository.ts` 会自动补齐默认值，保持前台 HTTP 200。

- **同步默认策略**：`shelf-sync:bangumi` 配置新增 `defaultVisible`（默认 `true`），控制新同步条目是否默认展示到前台；二次同步**绝不覆盖**已有的 `isVisible`、`isFeatured`、`embedProvider`、`embedId`，且在 `(status, progressCurrent, progressTotal)` 未变更时不刷新 `updatedAt`。
- **后台开关接口**：`PATCH /api/admin/shelf/flags`（管理员登录校验，未登录返回 `401`，跨站返回 `403`）支持快捷切换 `isVisible` 与 `isFeatured`，并即时刷新 `/`、`/shelf`、`/shelf/[id]` 与 `/admin`。
- **网易云按需试听**：后台仅保存白名单 `embedProvider` 与纯数字 `embedId`，拒绝原始 HTML / `<iframe>` / `163cn.tv` 短链与非白名单域名；前台首屏不挂载 `<iframe>`，仅点击「试听」后按固定模板加载 `auto=0` 播放器并支持收起卸载。
- **隔离验证**：`npx tsx scripts/test-shelf-batch2a.ts`（同样通过 `SHELF_TEST_URL` 在临时数据库运行）。

## 批次 2B 扩展（Steam 同步 + 单条精导 + TMDB/B站/外链解耦）

增量迁移为 [20261227060000_shelf_batch2b](../prisma/migrations/20261227060000_shelf_batch2b/migration.sql)，为 `Shelf` 新增 2 个可选字段：`playtimeMinutes`（`INTEGER`）与 `lastPlayedAt`（`TIMESTAMPTZ(3)`）。未应用前 `lib/shelf-repository.ts` 会自动补齐 `null`，不影响旧库 HTTP `200`。

```powershell
# 仅对无迁移历史但已应用前序结构的目标库执行：
npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261227060000_shelf_batch2b/migration.sql
```

### 环境变量清单（仅服务端，严禁添加 `NEXT_PUBLIC_`）

- `STEAM_API_KEY`：Steam Web API 密钥（可选，未配置时优雅降级）
- `STEAM_ID_64`：17 位 Steam64 ID（可选；Steam 个人资料「游戏详情」需设为公开）
- `TMDB_READ_ACCESS_TOKEN`：TMDB v4 Read Access Token（推荐，Bearer 鉴权）
- `TMDB_API_KEY`：TMDB v3 API Key（备选，仅在未设置 Token 时使用）
- `BGM_ACCESS_TOKEN`：Bangumi 可选令牌（同批次 1）
- `CRON_SYNC_SECRET`：定时同步接口 `POST /api/cron/shelf-sync` 鉴权密钥

### 接口与规则

- **Steam 独立配置**：存于 `SiteConfig` 的 `shelf-sync:steam` 记录；`PUT/POST /api/admin/shelf/steam-sync` 独立鉴权；**方案 C** 强制所有新增 Steam 游戏默认 `isVisible = false, isFeatured = false`，二次同步绝不覆盖展示/精选/短评/评分/中文名/手动封面，无实质时长变化不刷写 `updatedAt`。
- **Steam 中文详情补全**：`POST /api/admin/shelf/steam-enrich` 手动单条拉取简体中文标题/年份/开发商；同步时可选「顺便补全前 5 条新增游戏中文名」（600ms 间隔，遇 429 自动中止）。
- **定时同步串联**：`POST /api/cron/shelf-sync` 按已配置/开启状态依次运行 Bangumi 与 Steam，单一源失败不影响另一源。
- **单条精导与封面防 SSRF**：`POST /api/admin/shelf/import/search`（预览，零写库）与 `POST /api/admin/shelf/import/commit`（去重校验 + 可选单张封面转存）；转存前严格校验协议、DNS 解析及所有重定向跳点，阻断私网/回环/链路本地/保留 IP 与 IPv4-mapped IPv6，并固定解析 IP 防 DNS rebinding（限 8s / 5 MiB，经 `sharp` 转为 WebP 存入 `lib/storage.ts`）。
- **隔离验证**：`npx tsx scripts/test-shelf-batch2b.ts`（同样通过 `SHELF_TEST_URL` 在临时数据库运行）。
