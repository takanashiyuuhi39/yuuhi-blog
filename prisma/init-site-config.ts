import "dotenv/config";
import { db } from "../lib/db";
import { ensureSiteConfig } from "../lib/config-repository";

ensureSiteConfig()
  .then(({ id, revision }) =>
    console.log("站点配置已就绪", id, "版本", revision),
  )
  .catch(() => {
    console.error("站点配置初始化失败，请检查数据库连接及表结构。");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
