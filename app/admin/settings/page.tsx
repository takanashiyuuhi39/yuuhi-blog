import { hasAccess } from "@/lib/auth";
import { getSiteConfig } from "@/lib/read-config";
import { AdminLogin } from "../admin-login";
import SettingsEditor from "./editor";
import "./settings.css";

export const metadata = { title: "外观与设置", robots: { index: false } };
export default async function SettingsPage() {
  if (!(await hasAccess("admin"))) return <AdminLogin />;
  const { config, revision } = await getSiteConfig();
  if (!revision)
    return (
      <section className="narrow">
        <h1>外观与设置</h1>
        <p role="alert">
          暂时无法读取配置。为保护已保存的内容，编辑功能已暂停。
        </p>
        <a href="/admin/settings" className="btn mt-6">
          重新读取
        </a>
      </section>
    );
  return <SettingsEditor initial={config} revision={revision} />;
}
