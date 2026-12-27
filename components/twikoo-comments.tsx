"use client";
import { useEffect, useRef, useState } from "react";
import { validEnv } from "@/lib/community";
import { MessageCircle } from "lucide-react";

type Twikoo = {
  init: (options: { envId: string; el: string; path: string }) => Promise<void>;
};
type CommentsProps = {
  envId: string;
  path: string;
  showAdmin?: boolean;
};

export function TwikooComments({ envId, path, showAdmin = false }: CommentsProps) {
  if (!validEnv(envId)) return null;
  return (
    <Comments key={path + envId} envId={envId} path={path} showAdmin={showAdmin} />
  );
}

function Comments({ envId, path, showAdmin }: CommentsProps) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState("");
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded || !host.current) return;
    // Twikoo 1.x does not return a disposer. Give every thread a fresh JS realm.
    const frame = document.createElement("iframe");
    frame.title = "Twikoo 评论";
    frame.style.cssText = "display:block;width:100%;border:0;height:0";
    host.current.append(frame);
    const doc = frame.contentDocument!;
    const win = frame.contentWindow as Window & {
      twikoo?: Twikoo;
      TWIKOO_MAGIC_HREF?: string;
    };
    win.TWIKOO_MAGIC_HREF = new URL(path, location.origin).href;
    const wrapper = doc.createElement("div");
    wrapper.style.display = "flow-root";
    doc.body.append(wrapper);
    const thread = doc.createElement("div");
    thread.id = "thread";
    wrapper.append(thread);
    const style = doc.createElement("style");
    // Twikoo 1.7.24 shares the icon class with search and refresh. Match only iconSetting.
    const hideGear = `.tk-comments-actions > span.tk-icon.__comments:has(> svg > path[d^="M195.1 9.5C198.1-5.3 211.2-16"]) { display: none !important; }`;
    style.textContent = `
 ${showAdmin ? "" : hideGear}
 body{margin:0;color:var(--ink);font:15px/1.7 sans-serif;overflow-wrap:anywhere}
 .twikoo :is(.el-input__inner,.el-textarea__inner,.el-input-group__prepend,.tk-preview-container,.el-button--default){background:transparent!important;color:inherit!important;border-color:var(--border-subtle)!important}
 .twikoo :is(.tk-meta,.tk-content,.tk-submit,.tk-comments){color:var(--ink)}
 .twikoo :is(.tk-action-link,a){color:var(--link)}
 @media(max-width:360px){
   .tk-submit .tk-avatar{display:none}
   .tk-row .tk-col{min-width:0}
   .tk-row .tk-row{flex-wrap:wrap}
 }
 `;
    doc.head.append(style);
    const sync = () => {
      const root = document.documentElement;
      const vars = getComputedStyle(root);
      for (const key of ["--ink", "--paper", "--link", "--border-subtle"])
        doc.documentElement.style.setProperty(key, vars.getPropertyValue(key));
      const dark = root.dataset.theme === "dark";
      doc.documentElement.style.colorScheme = dark ? "dark" : "light";
      doc.documentElement.classList.toggle("dark", dark);
      doc.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    sync();
    const theme = new MutationObserver(sync);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const resize = new ResizeObserver(() => {
      frame.style.height =
        Math.max(160, Math.ceil(wrapper.getBoundingClientRect().height) + 8) +
        "px";
    });
    resize.observe(wrapper);
    const script = doc.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/npm/twikoo@1.7.24/dist/twikoo.all.min.js";
    script.integrity =
      "sha384-+iTK0ALubJHvgBGLULJqoLeMX6w2f7VBFmh/hJ3kIaobO8N05SdPCZn8PhAtwod6";
    script.crossOrigin = "anonymous";
    const fail = () => {
      if (frame.isConnected) setStatus("暂时无法加载评论，请收起后重试。");
    };
    script.onerror = fail;
    script.onload = async () => {
      if (!frame.isConnected || !win.twikoo) return fail();
      try {
        await win.twikoo.init({ envId, el: "#thread", path });
        if (frame.isConnected) setStatus("");
      } catch {
        fail();
      }
    };
    doc.head.append(script);
    return () => {
      script.onload = script.onerror = null;
      theme.disconnect();
      resize.disconnect();
      frame.remove();
    };
  }, [expanded, envId, path, showAdmin]);
  return (
    <section className="surface-card comments">
      <button
        className="btn"
        aria-expanded={expanded}
        onClick={() => {
          setStatus("正在加载评论…");
          setExpanded(!expanded);
        }}
      >
        <MessageCircle size={16} />
        {expanded ? "收起评论" : "展开评论"}
      </button>
      {expanded && status && <p role="status">{status}</p>}
      <div ref={host} />
    </section>
  );
}
