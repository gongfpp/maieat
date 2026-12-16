import { chartStyle } from "./chartTheme";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { displayTitle, regions, types } from "./catalog";
import { downloadCollection, parseCollectionBackup } from "./collection";
import type { BackupParseResult, Collection, CollectionEntry, ScoreSnapshot } from "./collection";
import type { ChartEntry, Region } from "./catalog";
import type { useCloudCollection } from "./useCloudCollection";
import { Icon } from "./Icon";
import { Jacket } from "./Jacket";
import { AccountPanel } from "./AccountPanel";
import { B50Panel } from "./B50Panel";
import { PosterPanel } from "./PosterPanel";
import { ScoreImportPanel } from "./ScoreImportPanel";
import { SharePanel } from "./Share";
import { CustomTagPool, presetTags, readCustomTags, saveCustomTags, TagEditor } from "./TagEditor";
import type { B50Summary, NearMissChart } from "./b50";
import { t } from "./i18n";
import { chartRating, fcLabel, fcRank } from "./rating";

const panelTitles = {
  entries: "我的推荐清单", poster: "推荐图", b50: "B50 预估与海报", import: "导入成绩", share: "分享清单", account: "账号与同步",
};
export type DrawerMode = keyof typeof panelTitles;

interface Props {
  entries: CollectionEntry[];
  scores: Collection["scores"];
  region: Region;
  catalog: ChartEntry[];
  b50: B50Summary;
  nearMiss: NearMissChart[];
  onAddNearMiss: () => void;
  dataVersion?: string;
  cloud: ReturnType<typeof useCloudCollection>;
  mode: DrawerMode;
  onChange: (mode: DrawerMode) => void;
  onImport: (scores: Record<string, ScoreSnapshot>) => void;
  onImportBackup: (entries: CollectionEntry[], scores: Collection["scores"]) => void;
  onClose: () => void;
  lastRemoved?: { entry: CollectionEntry; index: number; manualOrder: boolean };
  onUndoRemove: () => void;
  onRemove: (key: string) => void;
  onUpdate: (key: string, update: Partial<Pick<CollectionEntry, "comment" | "tags">>) => void;
  onRemoveTag: (tag: string) => void;
  onRestoreTag: (tag: string, keys: string[]) => { restored: number; skipped: number };
  onMove: (source: string, target: string) => void;
  onMoveToIndex: (key: string, index: number) => void;
}

interface Drag {
  pointer: number;
  key: string;
  card: HTMLElement;
  startY: number;
  startScroll: number;
  clientX: number;
  clientY: number;
  raf: number;
  moveRaf: number;
  target: string | null;
}

export function CollectionDrawer({
  entries, scores, region, catalog, b50, nearMiss, onAddNearMiss, dataVersion, cloud, mode, onChange, onImport, onImportBackup,
  onClose, lastRemoved, onUndoRemove, onRemove, onUpdate, onRemoveTag, onRestoreTag, onMove, onMoveToIndex,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const positions = useRef<Map<string, number> | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(entries[0]?.key ?? null);
  const [actions, setActions] = useState<string | null>(null);
  const [jumpPosition, setJumpPosition] = useState("");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [removedTag, setRemovedTag] = useState<{ tag: string; keys: string[]; wasCustom: boolean }>();
  const [backupNotice, setBackupNotice] = useState("");
  const [backup, setBackup] = useState<{ filename: string; parsed: BackupParseResult } | null>(null);
  const backupPreview = useRef<HTMLElement>(null);
  const backupMessage = useRef<HTMLParagraphElement>(null);
  const readId = useRef(0);
  const preview = useMemo(() => {
    if (!backup) return null;
    const { parsed } = backup;
    const existing = new Map(entries.map(item => [item.key, item]));
    let conflicts = 0;
    const additions = parsed.entries.filter(item => {
      const local = existing.get(item.key);
      if (!local) return true;
      if (local.comment !== item.comment || local.tags.length !== item.tags.length
        || local.tags.some((tag, i) => tag !== item.tags[i])) conflicts++;
      return false;
    });
    const updates = Object.fromEntries(Object.entries(parsed.scores)
      .filter(([key, score]) => {
        const prev = scores[key];
        return !prev || score.achievement > prev.achievement
          || (score.achievement === prev.achievement && fcRank(score.fc) > fcRank(prev.fc));
      }));
    const duplicate = parsed.duplicateInFile + parsed.entries.length - additions.length;
    const scoresCount = Object.keys(updates).length;
    const summary = [t("新增 {count} 张", { count: additions.length })];
    if (duplicate) summary.push(t("重复跳过 {count} 张", { count: duplicate }));
    if (conflicts) summary.push(t("保留本地评语/标签 {count} 张", { count: conflicts }));
    if (parsed.invalidCount) summary.push(t("忽略无效条目 {count} 条", { count: parsed.invalidCount }));
    if (scoresCount) summary.push(t("新增/刷新成绩 {count} 条", { count: scoresCount }));
    return { additions, updates, summary };
  }, [backup, entries, scores]);

  useLayoutEffect(() => {
    const target = backupNotice ? backupMessage.current : backupPreview.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
  }, [backup, backupNotice, mode]);
  const anchor = useRef<{ key: string; y: number } | null>(null);

  useEffect(() => {
    if (!removedTag) return;
    const timer = window.setTimeout(() => setRemovedTag(undefined), 8000);
    return () => window.clearTimeout(timer);
  }, [removedTag]);

  useEffect(() => {
    if (!backupNotice) return;
    const timer = window.setTimeout(() => setBackupNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [backupNotice]);

  useLayoutEffect(() => {
    if (!anchor.current || !list.current) return;
    const selected = Array.from(list.current.querySelectorAll<HTMLElement>("[data-entry-key]"))
      .find(card => card.dataset.entryKey === anchor.current!.key);
    if (selected) {
      const box = selected.getBoundingClientRect();
      const bounds = list.current.getBoundingClientRect();
      const y = Math.max(bounds.top + 8, Math.min(anchor.current.y, bounds.bottom - box.height - 8));
      list.current.scrollTop += box.top - y;
    }
    anchor.current = null;
  }, [expanded]);

  const [customTags, setCustomTags] = useState(readCustomTags);
  const pool = useMemo(() => [...new Set([...presetTags, ...customTags, ...entries.flatMap((entry) => entry.tags)])],
    [customTags, entries]);
  const tagUsageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of entries) {
      for (const tag of entry.tags) counts[tag] = (counts[tag] ?? 0) + 1;
    }
    return counts;
  }, [entries]);

  const visibleEntries = useMemo(
    () => tagFilter ? entries.filter((entry) => entry.tags.includes(tagFilter)) : entries,
    [entries, tagFilter],
  );
  const indexMap = useMemo(() => new Map(entries.map((entry, idx) => [entry.key, idx])), [entries]);

  function storeCustomTags(tags: string[]) {
    setCustomTags(tags);
    saveCustomTags(tags);
  }

  function rememberPositions() {
    const cards = list.current?.querySelectorAll<HTMLElement>("[data-entry-key]");
    if (cards) positions.current = new Map(Array.from(cards, (card) => [card.dataset.entryKey!, card.getBoundingClientRect().top]));
  }

  function move(source: string, destination: string) {
    setActions(null);
    rememberPositions();
    onMove(source, destination);
  }

  function moveTo(key: string, targetIndex: number) {
    setActions(null);
    setJumpPosition("");
    rememberPositions();
    onMoveToIndex(key, targetIndex);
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

  function syncDragPosition(active: Drag, scroller: HTMLDivElement) {
    const bounds = scroller.getBoundingClientRect();
    const offset = active.clientY - active.startY + scroller.scrollTop - active.startScroll;
    active.card.style.setProperty("--drag-y", offset + "px");
    const destination = document.elementsFromPoint(active.clientX, Math.max(bounds.top + 1, Math.min(active.clientY, bounds.bottom - 1)))
      .map((element) => element.closest<HTMLElement>("[data-entry-key]"))
      .find((element) => element && element !== active.card);
    active.target = destination?.dataset.entryKey ?? null;
    setDragged(active.key);
    setTarget(active.target);
  }

  function tickEdgeScroll() {
    const active = drag.current;
    const scroller = list.current;
    if (!active || !scroller) return;
    const bounds = scroller.getBoundingClientRect();
    const edge = 48;
    let step = 0;
    if (active.clientY < bounds.top + edge) step = -Math.max(4, Math.round((bounds.top + edge - active.clientY) / 3));
    else if (active.clientY > bounds.bottom - edge) step = Math.max(4, Math.round((active.clientY - (bounds.bottom - edge)) / 3));
    if (step) {
      const prev = scroller.scrollTop;
      scroller.scrollTop += step;
      if (scroller.scrollTop !== prev) syncDragPosition(active, scroller);
      active.raf = requestAnimationFrame(tickEdgeScroll);
    } else {
      active.raf = 0;
    }
  }

  function startDrag(event: PointerEvent<HTMLSpanElement>, key: string) {
    const card = event.currentTarget.closest<HTMLElement>("[data-entry-key]");
    if (!event.isPrimary || event.button !== 0 || !card || !list.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, key, card, startY: event.clientY, startScroll: list.current.scrollTop, clientX: event.clientX, clientY: event.clientY, raf: 0, moveRaf: 0, target: null };
  }

  function updateDrag(event: PointerEvent<HTMLSpanElement>) {
    const active = drag.current;
    const scroller = list.current;
    if (!active || active.pointer !== event.pointerId || !scroller) return;
    active.clientX = event.clientX;
    active.clientY = event.clientY;
    const distance = event.clientY - active.startY;
    if (Math.abs(distance) < 4 && !active.card.style.getPropertyValue("--drag-y")) return;
    if (!active.moveRaf) {
      active.moveRaf = requestAnimationFrame(() => {
        active.moveRaf = 0;
        if (drag.current === active && list.current) syncDragPosition(active, list.current);
      });
    }
    if (!active.raf) active.raf = requestAnimationFrame(tickEdgeScroll);
  }

  function finishDrag(event: PointerEvent<HTMLSpanElement>, drop: boolean) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (active.raf) cancelAnimationFrame(active.raf);
    if (active.moveRaf) cancelAnimationFrame(active.moveRaf);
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

  const draggedIndex = dragged ? entries.findIndex(entry => entry.key === dragged) : -1;
  return (
    <dialog
      ref={dialog}
      className="collection-drawer"
      data-panel={mode}
      onPointerDown={event => {
        if (!(event.target as Element).closest(".entry-actions,.entry-options")) setActions(null);
      }}
      aria-labelledby="collection-title"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (actions) setActions(null); else onClose();
      }}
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
            {mode === "entries" && <p>{entries.length === 1 ? t("1 张谱面") : t("{count} 张谱面", { count: entries.length })}</p>}
          </div>
          <div className="task-actions">
            {(mode === "poster" || mode === "share") && <button type="button" className="button" onClick={() => onChange("entries")}>{t("返回清单")}</button>}
            <button type="button" className="button" onClick={onClose}>{t("关闭")}</button>
          </div>
        </header>
        {mode !== "entries" ? <div className="drawer-entries">
          {mode === "poster" && <PosterPanel entries={entries} preferredRegion={region} accountName={cloud.account?.name} scores={scores} catalog={catalog} />}
          {mode === "b50" && <B50Panel region={region} summary={b50} nearMiss={nearMiss} onAddNearMiss={onAddNearMiss} dataVersion={dataVersion} accountName={cloud.account?.name} onOpenImport={() => onChange("import")} />}
          {mode === "import" && <ScoreImportPanel key={region} region={region} entries={catalog} scores={scores} cloud={cloud} onImport={onImport} onOpenB50={() => onChange("b50")} />}
          {mode === "account" && <AccountPanel cloud={cloud} />}
          {mode === "share" && <SharePanel entries={entries} />}
        </div> : <>
        <div className="drawer-entries" ref={list}>
          <CustomTagPool
            pool={pool}
            usageCounts={tagUsageCounts}
            activeTag={tagFilter}
            onSelectTag={setTagFilter}
            onAdd={(tag) => storeCustomTags([...customTags, tag])}
            onRemove={(tag) => {
              const affectedKeys = entries.filter((entry) => entry.tags.includes(tag)).map((entry) => entry.key);
              const wasCustom = customTags.includes(tag);
              if (tagFilter === tag) setTagFilter(null);
              storeCustomTags(customTags.filter((value) => value !== tag));
              onRemoveTag(tag);
              setRemovedTag({ tag, keys: affectedKeys, wasCustom });
            }}
          />
          {tagFilter && (
            <div className="drawer-filter-banner">
              <span>{t("按标签筛选：{tag}", { tag: tagFilter })} ({visibleEntries.length})</span>
              <button type="button" className="text-button" onClick={() => setTagFilter(null)}>{t("取消筛选")}</button>
            </div>
          )}
          {backupNotice && <p ref={backupMessage} tabIndex={-1} className="drawer-backup-notice" role="status">{backupNotice}</p>}
          {backup && preview && (
            <section ref={backupPreview} tabIndex={-1} className="backup-preview" role="region" aria-label={t("备份合并预览")}>
              <div className="backup-preview-head">
                <strong>{t("备份合并预览")}</strong>
                <small title={backup.filename}>{backup.filename}</small>
              </div>
              <ul className="backup-preview-stats" aria-live="polite">
                {preview.summary.map(part => <li key={part}>{part}</li>)}
              </ul>
              <div className="backup-preview-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    onImportBackup(preview.additions, preview.updates);
                    setBackup(null);
                    setBackupNotice(t("备份合并完成：{summary}。", { summary: preview.summary.join(" · ") }));
                  }}
                >{t("确认合并")}</button>
                <button type="button" className="button" onClick={() => setBackup(null)}>{t("取消")}</button>
              </div>
            </section>
          )}
          {entries.length === 0 && (
            <div className="notice empty-state">
              <img className="empty-mascot" src={`${import.meta.env.BASE_URL}mascot/eat.webp`} width="76" height="76" alt="" aria-hidden="true" />
              <p>{t("从曲库勾选谱面后，就能在这里编辑推荐。")}</p>
            </div>
          )}
          {visibleEntries.map((entry) => {
            const index = indexMap.get(entry.key) ?? 0;
            const title = displayTitle(entry.title);
            const editing = expanded === entry.key;
            return (
              <article
                className="collection-entry"
                key={entry.key}
                data-entry-key={entry.key}
                style={chartStyle(entry.difficultyIndex)} data-difficulty={entry.difficultyIndex ?? "party"}
                data-dragging={dragged === entry.key}
                data-editing={editing}
                data-drop-target={target === entry.key}
                data-insert={target === entry.key ? (draggedIndex < index ? "below" : "above") : undefined}
              >
                <div className="entry-heading">
                  <button type="button" className="entry-toggle" aria-expanded={editing}
                    onClick={event => {
                      anchor.current = { key: entry.key, y: event.currentTarget.closest("article")!.getBoundingClientRect().top };
                      setExpanded(editing ? null : entry.key);
                    }}>
                    <span className="track-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <Jacket entry={entry} />
                    <span className="entry-song">
                      <strong>{title}</strong>
                      <span className="chart-meta">
                        <span className="difficulty">{entry.difficulty} · Lv. {entry.level ?? "—"}</span>
                        <span className={entry.type}>{t(types[entry.type])}</span>
                        <span>{t(regions[entry.region])}</span>
                        <span className="constant" title={t("谱面定数")}>{entry.constant?.toFixed(1) ?? "—"}</span>
                      </span>
                      {scores[entry.key] && (() => {
                        const snap = scores[entry.key];
                        const rt = chartRating(entry.constant, snap.achievement, snap.fc);
                        const fc = fcLabel(snap.fc);
                        return (
                          <small className="imported-score">
                            {t("个人达成率")} {snap.achievement.toFixed(4)}%{fc ? ` · ${fc}` : ""}{rt !== null ? ` · Rt ${rt}` : ""}
                          </small>
                        );
                      })()}
                      {!editing && entry.comment && <span className="note-snippet">{entry.comment}</span>}
                      {!editing && !!entry.tags.length && <span className="entry-tags">{entry.tags.map(tag =>
                        <span key={tag}>{presetTags.includes(tag) ? t(tag) : tag}</span>)}</span>}
                    </span>
                    <Icon name="down" size={16}/>
                  </button>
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
                    <button className="entry-more" type="button" aria-label={t("更多操作")} aria-expanded={actions === entry.key}
                      onClick={() => {
                        setActions(actions === entry.key ? null : entry.key);
                        setJumpPosition(String(index + 1));
                      }}>•••</button>
                  </div>
                </div>
                {actions === entry.key && <div className="entry-options">
                  <button type="button" disabled={!index} onClick={() => moveTo(entry.key, index - 1)}>{t("上移")}</button>
                  <button type="button" disabled={index + 1 === entries.length} onClick={() => moveTo(entry.key, index + 1)}>{t("下移")}</button>
                  <button type="button" disabled={!index} onClick={() => move(entry.key, entries[0].key)}>{t("置顶")}</button>
                  <button type="button" disabled={index + 1 === entries.length} onClick={() => move(entry.key, entries[entries.length - 1].key)}>{t("置底")}</button>
                  {entries.length > 2 && (
                    <form className="entry-jump" onSubmit={(event) => {
                      event.preventDefault();
                      const pos = Number.parseInt(jumpPosition, 10);
                      if (Number.isFinite(pos)) moveTo(entry.key, pos - 1);
                    }}>
                      <label>
                        <span>{t("移到第几位")}</span>
                        <input
                          type="number"
                          min={1}
                          max={entries.length}
                          value={jumpPosition}
                          onChange={(event) => setJumpPosition(event.target.value)}
                        />
                      </label>
                      <button type="submit">{t("确认")}</button>
                    </form>
                  )}
                  <button type="button" className="entry-remove-btn" onClick={() => {
                    rememberPositions();
                    setActions(null);
                    onRemove(entry.key);
                  }}>{t("移除")}</button>
                </div>}
                {editing && <div className="entry-editor">
                  <label className="entry-comment">
                    <span className="sr-only">{t("推荐理由 · {title}", { title })}</span>
                    <textarea value={entry.comment} rows={2} placeholder={t("（选填）写下推荐理由")}
                      onChange={(event) => onUpdate(entry.key, { comment: event.target.value })} />
                  </label>
                  <TagEditor title={title} tags={entry.tags} pool={pool} onChange={(tags) => onUpdate(entry.key, { tags })} />
                </div>}
              </article>
            );
          })}
        </div>
        <footer className="drawer-footer">
          {lastRemoved && <div className="undo-row" role="status">
            <span>{t("已移除 {title}", { title: displayTitle(lastRemoved.entry.title) })}</span>
            <button type="button" onClick={() => {
              rememberPositions();
              onUndoRemove();
            }}>{t("撤销移除")}</button>
          </div>}
          {removedTag && <div className="undo-row" role="status">
            <span>{t("已删除标签「{tag}」", { tag: removedTag.tag })}</span>
            <button type="button" onClick={() => {
              if (removedTag.wasCustom && !customTags.includes(removedTag.tag)) {
                storeCustomTags([...customTags, removedTag.tag]);
              }
              const { skipped } = onRestoreTag(removedTag.tag, removedTag.keys);
              if (skipped > 0) {
                setBackupNotice(t("已恢复标签「{tag}」，其中 {skipped} 张谱面已达 4 个标签上限，未重复写入。", { tag: removedTag.tag, skipped }));
              }
              setRemovedTag(undefined);
            }}>{t("撤销删除")}</button>
          </div>}
          <input
            ref={backupInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              input.value = "";
              if (!file) return;
              const id = ++readId.current;
              setBackup(null);
              setBackupNotice("");
              try {
                const text = await file.text();
                if (id !== readId.current) return;
                setBackup({ filename: file.name, parsed: parseCollectionBackup(text) });
              } catch (error) {
                if (id !== readId.current) return;
                setBackupNotice((error as Error).message);
              }
            }}
          />
          <div className="drawer-footer-secondary">
            <button type="button" className="text-button" onClick={() => backupInput.current?.click()}>{t("导入 JSON")}</button>
            <button type="button" className="text-button" disabled={!entries.length} onClick={() => downloadCollection(entries, scores)}>{t("导出 JSON")}</button>
          </div>
          <div className="drawer-footer-primary">
            <button type="button" className="button" onClick={() => onChange("share")}>{t("分享清单")}</button>
            <button type="button" className="button primary" disabled={!entries.length} onClick={() => onChange("poster")}><Icon name="photo"/>{t("生成推荐图")}</button>
          </div>
        </footer>
        </>}
      </section>
    </dialog>
  );
}
