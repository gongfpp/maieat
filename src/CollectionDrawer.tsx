import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { displayTitle, regions, types } from "./catalog";
import { downloadCollection } from "./collection";
import type { Collection, CollectionEntry, ScoreSnapshot } from "./collection";
import type { ChartEntry, Region } from "./catalog";
import type { useCloudCollection } from "./useCloudCollection";
import { Jacket } from "./Jacket";
import { AccountPanel } from "./AccountPanel";
import { PosterPanel } from "./PosterPanel";
import { ScoreImportPanel } from "./ScoreImportPanel";
import { SharePanel } from "./Share";
import { CustomTagPool, presetTags, readCustomTags, saveCustomTags, TagEditor } from "./TagEditor";
import { t } from "./i18n";

const panelTitles = {
  entries: "我的推荐清单", poster: "推荐图", import: "导入成绩", share: "分享清单", account: "账号与同步",
};
export type DrawerMode = keyof typeof panelTitles;

interface Props {
  entries: CollectionEntry[];
  scores: Collection["scores"];
  region: Region;
  catalog: ChartEntry[];
  cloud: ReturnType<typeof useCloudCollection>;
  mode: DrawerMode;
  onChange: (mode: DrawerMode) => void;
  onImport: (scores: Record<string, ScoreSnapshot>) => void;
  onClose: () => void;
  onRemove: (key: string) => void;
  onUpdate: (key: string, update: Partial<Pick<CollectionEntry, "comment" | "tags">>) => void;
  onRemoveTag: (tag: string) => void;
  onMove: (source: string, target: string) => void;
}

interface Drag {
  pointer: number;
  key: string;
  card: HTMLElement;
  startY: number;
  startScroll: number;
  target: string | null;
}

export function CollectionDrawer({ entries, scores, region, catalog, cloud, mode, onChange, onImport, onClose, onRemove, onUpdate, onRemoveTag, onMove }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const positions = useRef<Map<string, number> | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [customTags, setCustomTags] = useState(readCustomTags);
  const pool = useMemo(() => [...new Set([...presetTags, ...customTags, ...entries.flatMap((entry) => entry.tags)])],
    [customTags, entries]);

  function storeCustomTags(tags: string[]) {
    setCustomTags(tags);
    saveCustomTags(tags);
  }

  function move(source: string, destination: string) {
    const cards = list.current?.querySelectorAll<HTMLElement>("[data-entry-key]");
    if (cards) positions.current = new Map(Array.from(cards, (card) => [card.dataset.entryKey!, card.getBoundingClientRect().top]));
    onMove(source, destination);
  }

  useLayoutEffect(() => {
    const previous = positions.current;
    positions.current = null;
    if (!previous || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const card of list.current?.querySelectorAll<HTMLElement>("[data-entry-key]") ?? []) {
      const oldTop = previous.get(card.dataset.entryKey!);
      if (oldTop === undefined) continue;
      const offset = oldTop - card.getBoundingClientRect().top;
      if (offset) card.animate([{ transform: "translateY(" + offset + "px)" }, { transform: "translateY(0)" }],
        { duration: 210, easing: "cubic-bezier(.2,.75,.25,1)" });
    }
  }, [entries]);

  function startDrag(event: PointerEvent<HTMLSpanElement>, key: string) {
    const card = event.currentTarget.closest<HTMLElement>("[data-entry-key]");
    if (!event.isPrimary || event.button !== 0 || !card || !list.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, key, card, startY: event.clientY, startScroll: list.current.scrollTop, target: null };
  }

  function updateDrag(event: PointerEvent<HTMLSpanElement>) {
    const active = drag.current;
    const scroller = list.current;
    if (!active || active.pointer !== event.pointerId || !scroller) return;
    const distance = event.clientY - active.startY;
    if (Math.abs(distance) < 4 && !active.card.style.getPropertyValue("--drag-y")) return;
    const bounds = scroller.getBoundingClientRect();
    const edge = 46;
    if (event.clientY < bounds.top + edge) scroller.scrollTop -= 14;
    if (event.clientY > bounds.bottom - edge) scroller.scrollTop += 14;
    const offset = distance + scroller.scrollTop - active.startScroll;
    active.card.style.setProperty("--drag-y", offset + "px");
    const destination = document.elementsFromPoint(event.clientX, Math.max(bounds.top + 1, Math.min(event.clientY, bounds.bottom - 1)))
      .map((element) => element.closest<HTMLElement>("[data-entry-key]"))
      .find((element) => element && element !== active.card);
    active.target = destination?.dataset.entryKey ?? null;
    setDragged(active.key);
    setTarget(active.target);
  }

  function finishDrag(event: PointerEvent<HTMLSpanElement>, drop: boolean) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (drop && active.target) move(active.key, active.target);
    active.card.style.removeProperty("--drag-y");
    drag.current = null;
    setDragged(null);
    setTarget(null);
  }

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="collection-drawer"
      aria-labelledby="collection-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right) onClose();
      }}
    >
      <section className="drawer-body">
        <header className="drawer-header">
          <div>
            <h2 id="collection-title">{t(panelTitles[mode])}</h2>
            {mode === "entries" && <p>{t("{count} 张谱面", { count: entries.length })}</p>}
          </div>
          <div className="task-actions">
            {(mode === "poster" || mode === "share") && <button type="button" className="button" onClick={() => onChange("entries")}>{t("返回清单")}</button>}
            <button type="button" className="button" onClick={onClose}>{t("关闭")}</button>
          </div>
        </header>
        {mode !== "entries" ? <div className="drawer-entries">
          {mode === "poster" && <PosterPanel entries={entries} preferredRegion={region} accountName={cloud.account?.name} scores={scores} />}
          {mode === "import" && <ScoreImportPanel key={region} region={region} entries={catalog} scores={scores} cloud={cloud} onImport={onImport} />}
          {mode === "account" && <AccountPanel cloud={cloud} />}
          {mode === "share" && <SharePanel entries={entries} />}
        </div> : <>
        <div className="drawer-entries" ref={list}>
          <CustomTagPool pool={pool}
            onAdd={(tag) => storeCustomTags([...customTags, tag])}
            onRemove={(tag) => {
              storeCustomTags(customTags.filter((value) => value !== tag));
              onRemoveTag(tag);
            }} />
          {entries.length === 0 && <p className="notice">{t("从曲库勾选谱面后，就能在这里编辑推荐。")}</p>}
          {entries.map((entry, index) => {
            const title = displayTitle(entry.title);
            return (
              <article
                className="collection-entry"
                key={entry.key}
                data-entry-key={entry.key}
                data-dragging={dragged === entry.key}
                data-drop-target={target === entry.key}
              >
                <div className="entry-heading">
                  <Jacket entry={entry} />
                  <div className="entry-song">
                    <h3>{title}</h3>
                    <p>{t(regions[entry.region])} · {t(types[entry.type])} · {entry.difficulty} · Lv. {entry.level ?? "—"}</p>
                    {scores[entry.key] && <p className="imported-score">{t("个人达成率")} {scores[entry.key].achievement.toFixed(4)}%</p>}
                  </div>
                  <div className="entry-actions">
                    <span
                      className="drag-handle"
                      aria-hidden="true"
                      title={t("拖动调整顺序")}
                      onPointerDown={(event) => startDrag(event, entry.key)}
                      onPointerMove={updateDrag}
                      onPointerUp={(event) => finishDrag(event, true)}
                      onPointerCancel={(event) => finishDrag(event, false)}
                      onLostPointerCapture={(event) => finishDrag(event, false)}
                    >⠿</span>
                    <button type="button" title={t("置顶")} aria-label={t("置顶 {title}", { title })} disabled={index === 0}
                      onClick={() => move(entry.key, entries[0].key)}>⤒</button>
                    <button type="button" title={t("置底")} aria-label={t("置底 {title}", { title })} disabled={index + 1 === entries.length}
                      onClick={() => move(entry.key, entries[entries.length - 1].key)}>⤓</button>
                    <button type="button" title={t("移除")} aria-label={t("移除 {title}", { title })}
                      onClick={() => onRemove(entry.key)}>×</button>
                  </div>
                </div>
                <label className="entry-comment">
                  <span className="sr-only">{t("推荐理由 · {title}", { title })}</span>
                  <textarea value={entry.comment} rows={2} placeholder={t("（选填）写下推荐理由")}
                    onChange={(event) => onUpdate(entry.key, { comment: event.target.value })} />
                </label>
                <TagEditor title={title} tags={entry.tags} pool={pool} onChange={(tags) => onUpdate(entry.key, { tags })} />
              </article>
            );
          })}
        </div>
        <footer className="drawer-footer">
          <button type="button" className="button" disabled={!entries.length} onClick={() => downloadCollection(entries, scores)}>{t("导出 JSON")}</button>
          <button type="button" className="button" disabled={!entries.length} onClick={() => onChange("share")}>{t("分享清单")}</button>
          <button type="button" className="button primary" disabled={!entries.length} onClick={() => onChange("poster")}>{t("生成推荐图")}</button>
        </footer>
        </>}
      </section>
    </dialog>
  );
}
