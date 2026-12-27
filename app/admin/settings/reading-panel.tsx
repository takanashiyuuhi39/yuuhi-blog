import type { Reading } from "@/lib/site-config";
import { Toggle } from "./controls";

type PanelProps = {
  reading: Reading;
  change: (values: Partial<Reading>) => void;
};

export function MomentPanel({ reading, change }: PanelProps) {
  const options = [
    [
      "groupMomentsByMonth",
      "年月分组",
      "按月份整理动态，在日期旁标注星期。关闭后按发布时间倒序连续展示。",
    ],
    [
      "relativeMomentTime",
      "相对时间",
      "近期动态显示「刚刚」「3 小时前」或「昨天」。关闭后显示完整日期和时间。",
    ],
  ] as const;
  return (
    <section className="module-editor reading-panel">
      <h2>
        动态展示<small>Moments</small>
      </h2>
      {options.map(([key, label, hint]) => (
        <div className="reading-option" key={key}>
          <div className="part-title">
            <div>
              {label}
              <p className="guide">{hint}</p>
            </div>
            <Toggle
              label={label}
              on={reading[key]}
              change={(value) => change({ [key]: value })}
            />
          </div>
        </div>
      ))}
      <a className="more mt-4" href="/moments" target="_blank" rel="noreferrer">
        查看动态 ↗
      </a>
    </section>
  );
}

const switches = [
  ["progress", "阅读进度条", "在页面顶部显示正文的阅读进度。"],
  ["toc", "悬浮目录", "桌面端在右侧显示目录，手机端可从底部展开。"],
  ["fold", "长代码自动折叠", "超过阈值时先显示前 10 行，仍可复制完整代码。"],
  ["wordCount", "文章字数", "统计中文字符与英文单词，排除代码和标记。"],
  ["duration", "阅读时长", "在文章列表和正文标题下显示预计阅读时间。"],
  ["adjacent", "上一篇 / 下一篇", "在文末按发布日期链接到相邻文章。"],
] as const;
const formats = [
  ["none", "无编号"],
  ["number", "数字"],
  ["kana", "日文假名"],
] as const;

export default function ReadingPanel({ reading, change }: PanelProps) {
  return (
    <section className="module-editor reading-panel">
      <h2>
        阅读体验<small>Reading</small>
      </h2>
      {switches.map(([key, label, hint]) => (
        <div className="reading-option" key={key}>
          <div className="part-title">
            <div>
              {label}
              <p className="guide">{hint}</p>
            </div>
            <Toggle
              label={label}
              on={reading[key]}
              change={(v) =>
                change({
                  [key]: v,
                  ...(key === "fold" &&
                  !v &&
                  (reading.threshold < 10 ||
                    reading.threshold > 1000 ||
                    !Number.isInteger(reading.threshold))
                    ? { threshold: 20 }
                    : {}),
                })
              }
            />
          </div>
          {key === "toc" && reading.toc && (
            <fieldset className="type-options">
              <legend>目录编号</legend>
              {formats.map(([value, text]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="numbering"
                    value={value}
                    checked={reading.numbering === value}
                    onChange={() => change({ numbering: value })}
                  />
                  {text}
                </label>
              ))}
            </fieldset>
          )}
          {key === "fold" && reading.fold && (
            <label className="threshold">
              折叠阈值
              <input
                type="number"
                inputMode="numeric"
                min={10}
                max={1000}
                step={1}
                value={reading.threshold || ""}
                onChange={(e) => change({ threshold: Number(e.target.value) })}
              />{" "}
              行<small>可设 10–1000 行</small>
            </label>
          )}
        </div>
      ))}
    </section>
  );
}
