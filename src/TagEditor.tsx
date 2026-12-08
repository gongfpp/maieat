import { useRef, useState } from "react";
import { t } from "./i18n";

const limit = 4;
const maxTags = 4;
export const presetTags = ["交互", "星星", "扫键", "纵连", "绝赞", "跳拍", "散点", "体力"];
export const isPresetTag = (tag: string) => presetTags.includes(tag);
const storageKey = "maipick.custom-tags.v1";

export function readCustomTags(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((tag): tag is string => typeof tag === "string") : [];
  } catch { return []; }
}

export function saveCustomTags(tags: string[]) {
  try { localStorage.setItem(storageKey, JSON.stringify(tags)); }
  catch { /* The pool remains available in memory. */ }
}
const characters = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });

function segments(value: string) {
  return Array.from(characters.segment(value), ({ segment }) => segment);
}

function shorten(value: string) {
  return segments(value).slice(0, limit).join("");
}

export function CustomTagPool({ pool, onAdd, onRemove }: {
  pool: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const composing = useRef(false);
  const tag = shorten(draft.trim());
  const duplicate = pool.includes(tag);
  const canAdd = Boolean(tag) && !duplicate;
  const custom = pool.filter((value) => !isPresetTag(value));

  function add() {
    if (composing.current || !canAdd) return;
    onAdd(tag);
    setDraft("");
  }

  return (
    <section className="custom-tag-pool" aria-labelledby="custom-tag-title">
      <h3 id="custom-tag-title">{t("自定义标签")}</h3>
      <form className="tag-input" onSubmit={(event) => { event.preventDefault(); add(); }}>
        <div>
          <input aria-label={t("新增自定义标签")} placeholder={t("新增自定义标签")}
            value={draft}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={(event) => { composing.current = false; setDraft(shorten(event.currentTarget.value)); }}
            onChange={(event) => setDraft(composing.current ? event.target.value : shorten(event.target.value))}
            onKeyDown={(event) => { if (event.key === "Enter" && (composing.current || event.nativeEvent.isComposing)) event.preventDefault(); }} />
          <small aria-hidden="true">{Math.min(limit, segments(draft).length)}/{limit}</small>
        </div>
        <button type="submit" className="button" disabled={!canAdd}>{t("加入标签池")}</button>
      </form>
      {duplicate && <small className="tag-duplicate" role="status">{t("标签池已有这个标签")}</small>}
      {custom.length > 0 && <div className="tag-pool">
        {custom.map((value) => <button key={value} type="button" className="tag-chip tag-remove"
          aria-label={t("删除标签 {tag}", { tag: value })} onClick={() => onRemove(value)}>
          {value} <span aria-hidden="true">×</span>
        </button>)}
      </div>}
    </section>
  );
}

export function TagEditor({ title, tags, pool, onChange }: {
  title: string;
  tags: string[];
  pool: string[];
  onChange: (tags: string[]) => void;
}) {
  const full = tags.length >= maxTags;
  return (
    <div className="tag-editor">
      <div className="tag-pool" role="group" aria-label={t("标签池 · {title}", { title })}>
        {pool.map((value) => {
          const selected = tags.includes(value);
          return <button key={value} type="button" className="tag-chip" aria-pressed={selected}
            disabled={full && !selected}
            onClick={() => onChange(selected ? tags.filter((tag) => tag !== value) : [...tags, value])}>
            {isPresetTag(value) ? t(value) : value}
          </button>;
        })}
      </div>
      {full && <small className="tag-duplicate" role="status">{t("已选满 4 个标签")}</small>}
    </div>
  );
}
