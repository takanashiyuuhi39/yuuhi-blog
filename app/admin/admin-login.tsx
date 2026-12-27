import { Login } from "@/components/interactive";
export function AdminLogin() {
  return (
    <section className="card login">
      <img src="/sunset.svg" alt="" className="size-10 mx-auto" />
      <h1 className="text-center my-6">管理后台</h1>
      <Login admin />
    </section>
  );
}
