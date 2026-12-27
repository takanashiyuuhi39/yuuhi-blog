import { hasAccess } from "@/lib/auth";
import { AdminShell } from "./shell";
import "./admin.css";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminShell authenticated={await hasAccess("admin")}>{children}</AdminShell>
  );
}
