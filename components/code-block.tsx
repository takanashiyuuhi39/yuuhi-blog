"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Check, ChevronDown, ChevronUp } from "lucide-react";

export function CodeBlock({
  source,
  language,
  threshold,
  children,
}: {
  source: string;
  language: string;
  threshold: number | null;
  children: React.ReactNode;
}) {
  const lines = source.split("\n").length;
  const foldable = threshold !== null && lines > threshold;
  const [expanded, setExpanded] = useState(false);
  const [feedback, setFeedback] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      setFeedback("已复制");
    } catch {
      setFeedback("请手动复制");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(""), 2000);
  }
  function toggle() {
    if (
      expanded &&
      container.current &&
      container.current.getBoundingClientRect().top < 90
    )
      container.current.scrollIntoView({ block: "start" });
    setExpanded(!expanded);
  }
  return (
    <div className="code-frame" ref={container}>
      <div className="code-tools">
        <span>{language || "text"}</span>
        <button onClick={copy} aria-live="polite">
          {feedback === "已复制" ? <Check size={14} /> : <Copy size={14} />}
          {feedback || "复制"}
        </button>
      </div>
      <pre className={foldable && !expanded ? "folded" : undefined}>
        {children}
      </pre>
      {foldable && (
        <button className="code-fold" aria-expanded={expanded} onClick={toggle}>
          {expanded ? (
            <>
              <ChevronUp size={15} />
              收起代码
            </>
          ) : (
            <>
              <ChevronDown size={15} />
              展开全部 {lines} 行
            </>
          )}
        </button>
      )}
    </div>
  );
}
