import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { PosterViewer } from "./PosterViewer";
import { trackEvent } from "./analytics";
import { compareCharts, levelRank, regions } from "./catalog";
import type { ChartEntry, Region } from "./catalog";
import { downloadFile } from "./collection";
import type { Collection, CollectionEntry } from "./collection";
import { t } from "./i18n";
import type { PosterImage } from "./poster";
import { chartRating } from "./rating";
import { ensurePosterShareUrl } from "./sharing";
import { siteName } from "./site";

interface Preview extends PosterImage { url: string; request: object }

type PosterSortMode = "collection" | "level-desc" | "level-asc" | "rating-desc" | "score-desc" | "title-asc";
const validPosterSorts: readonly PosterSortMode[] = ["collection", "level-desc", "level-asc", "rating-desc", "score-desc", "title-asc"];
const posterTitleCollation = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

function useOption(name: string, initial: boolean) {
  const key = "maieat.poster." + name;
  const [value, setValue] = useState(() => {
    try { return (localStorage.getItem(key) ?? String(initial)) === "true"; }
    catch { return initial; }
  });
  return [value, (next: boolean) => {
    setValue(next);
    try { localStorage.setItem(key, String(next)); } catch { /* Keep the in-memory setting. */ }
  }] as const;
}

function useSortOption(): readonly [PosterSortMode, (next: PosterSortMode) => void] {
  const key = "maieat.poster.sort";
  const [value, setValue] = useState<PosterSortMode>(() => {
    try {
      const saved = localStorage.getItem(key) as PosterSortMode | null;
      return saved && validPosterSorts.includes(saved) ? saved : "collection";
    } catch {
      return "collection";
    }
  });
  return [value, (next: PosterSortMode) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* Keep the in-memory setting. */ }
  }] as const;
}

const titleStorageKey = "maipick.posterTitle.v1";

function readPosterTitle(): string | null {
  try {
    return localStorage.getItem(titleStorageKey);
  } catch {
    return null;
  }
}

function savePosterTitle(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(titleStorageKey);
    else localStorage.setItem(titleStorageKey, value);
  } catch {
    // Ignore storage failures when private mode blocks localStorage.
  }
}

function sortPosterEntries(
  items: CollectionEntry[],
  mode: PosterSortMode,
  scores: Collection["scores"],
): CollectionEntry[] {
  if (mode === "collection") return items;
  return [...items].sort((a, b) => {
    if (mode === "level-desc") return compareCharts(a, b);
    if (mode === "level-asc") {
      const aLevel = a.level === null ? Number.MAX_SAFE_INTEGER : levelRank(a.level);
      const bLevel = b.level === null ? Number.MAX_SAFE_INTEGER : levelRank(b.level);
      return aLevel - bLevel
        || (a.constant ?? Number.MAX_SAFE_INTEGER) - (b.constant ?? Number.MAX_SAFE_INTEGER)
        || posterTitleCollation.compare(a.title, b.title);
    }
    if (mode === "rating-desc") {
      const aSnap = scores[a.key];
      const bSnap = scores[b.key];
      const aRating = aSnap ? chartRating(a.constant, aSnap.achievement, aSnap.fc) : null;
      const bRating = bSnap ? chartRating(b.constant, bSnap.achievement, bSnap.fc) : null;
      if ((aRating !== null) !== (bRating !== null)) return aRating !== null ? -1 : 1;
      if (aRating !== null && bRating !== null) {
        if (aRating !== bRating) return bRating - aRating;
        if (aSnap && bSnap && aSnap.achievement !== bSnap.achievement) return bSnap.achievement - aSnap.achievement;
      }
      return compareCharts(a, b);
    }
    if (mode === "score-desc") {
      const aScore = scores[a.key]?.achievement;
      const bScore = scores[b.key]?.achievement;
      if ((aScore !== undefined) !== (bScore !== undefined)) return aScore !== undefined ? -1 : 1;
      if (aScore !== undefined && bScore !== undefined && aScore !== bScore) return bScore - aScore;
      return compareCharts(a, b);
    }
    if (mode === "title-asc") {
      return posterTitleCollation.compare(a.title, b.title) || compareCharts(a, b);
    }
    return 0;
  });
}

export function PosterPanel({ entries, preferredRegion, accountName, scores, catalog }: {
  entries: CollectionEntry[];
  preferredRegion: Region;
  accountName?: string;
  scores: Collection["scores"];
  catalog?: ChartEntry[];
}) {
  const groups = useMemo(() => (["cn", "jp"] as const).flatMap((region) => {
    const group = entries.filter((entry) => entry.region === region);
    return group.length ? [{ region, entries: group }] : [];
  }), [entries]);
  const [active, setActive] = useState<Region>(preferredRegion);
  const [previews, setPreviews] = useState<Partial<Record<Region, Preview>>>({});
  const [failed, setFailed] = useState<Region[]>([]);
  const [previewHidden, setPreviewHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [includeScores, setIncludeScores] = useOption("scores", true);
  const [groupByLevel, setGroupByLevel] = useOption("group", false);
  const [showChartTags, setShowChartTags] = useOption("chartTags", true);
  const [includeQr, setIncludeQr] = useOption("qr", true);
  const [scoredOnly, setScoredOnly] = useOption("scoredOnly", false);
  const [sortMode, setSortMode] = useSortOption();
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const urls = useRef(new Map<Region, string>());
  const defaultTitle = accountName
    ? t("{name} 推荐你吃这些歌！", { name: accountName })
    : t("推荐你吃这些歌！");
  const [customTitle, setCustomTitle] = useState<string | null>(readPosterTitle);
  const effectiveTitle = (customTitle ?? "").trim() || defaultTitle;
  const [debouncedTitle, setDebouncedTitle] = useState(effectiveTitle);
  const region = groups.some((group) => group.region === active) ? active : groups[0]?.region;
  const activeGroup = useMemo(() => groups.find((group) => group.region === region), [groups, region]);
  const hasAnyScore = useMemo(
    () => (activeGroup?.entries ?? entries).some((entry) => Boolean(scores[entry.key])),
    [activeGroup, entries, scores],
  );
  const tagsByKey = useMemo(() => {
    if (!catalog?.length) return undefined;
    const map: Record<string, number[]> = {};
    for (const item of catalog) {
      if (item.tags?.length) map[item.key] = item.tags;
    }
    return map;
  }, [catalog]);
  const hasAnyChartTags = useMemo(
    () => Boolean(tagsByKey && (activeGroup?.entries ?? entries).some((entry) => Boolean(tagsByKey[entry.key]?.length))),
    [tagsByKey, activeGroup, entries],
  );
  const effectiveSort: PosterSortMode =
    (!hasAnyScore && (sortMode === "rating-desc" || sortMode === "score-desc")) ? "collection" : sortMode;
  const preparedEntries = useMemo(() => {
    if (!activeGroup) return [];
    const base = scoredOnly && hasAnyScore
      ? activeGroup.entries.filter((entry) => Boolean(scores[entry.key]))
      : activeGroup.entries;
    return sortPosterEntries(base, effectiveSort, scores);
  }, [activeGroup, scoredOnly, hasAnyScore, effectiveSort, scores]);

  const request = useMemo(
    () => ({ region, preparedEntries, debouncedTitle, includeScores, groupByLevel, showChartTags, includeQr, scores, tagsByKey }),
    [region, preparedEntries, debouncedTitle, includeScores, groupByLevel, showChartTags, includeQr, scores, tagsByKey],
  );
  const preview = region && previews[region];
  const poster = preview?.request === request && debouncedTitle === effectiveTitle ? preview : undefined;

  useEffect(() => {
    if (!downloaded) return;
    const timer = window.setTimeout(() => setDownloaded(false), 1800);
    return () => window.clearTimeout(timer);
  }, [downloaded]);
  useEffect(() => {
    setDownloaded(false);
  }, [poster]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    const live = urls.current;
    return () => { live.forEach(url => URL.revokeObjectURL(url)); live.clear(); };
  }, []);

  function updateCustomTitle(value: string) {
    setCustomTitle(value);
    savePosterTitle(value);
  }

  function resetCustomTitle() {
    setCustomTitle(null);
    savePosterTitle(null);
  }

  useEffect(() => {
    if (effectiveTitle === debouncedTitle) return;
    const timer = window.setTimeout(() => setDebouncedTitle(effectiveTitle), 250);
    return () => window.clearTimeout(timer);
  }, [effectiveTitle, debouncedTitle]);

  // 仅渲染当前激活的区服，避免每次改选项时同时重绘国服和日服两张长图
  useEffect(() => {
    if (!region || !preparedEntries.length) return;
    const controller = new AbortController();
    setNotice("");
    setCopied(false);
    setFailed((current) => current.filter((item) => item !== region));
    setPreviewHidden(false);
    void Promise.all([
      import("./poster"),
      includeQr ? ensurePosterShareUrl(preparedEntries) : Promise.resolve(undefined),
    ]).then(([{ createPoster }, qrUrl]) => createPoster(region, preparedEntries, controller.signal, {
      title: debouncedTitle,
      scores: includeScores ? scores : undefined,
      groupByLevel,
      tagsByKey,
      showChartTags,
      qrUrl,
    })).then((generated) => {
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(generated.file);
      const previous = urls.current.get(generated.region);
      urls.current.set(generated.region, url);
      if (previous) URL.revokeObjectURL(previous);
      setPreviews((current) => ({ ...current, [generated.region]: { ...generated, url, request } }));
    }).catch(() => {
      if (!controller.signal.aborted) setFailed((current) => [...current, region]);
    });
    return () => controller.abort();
  }, [request]);

  async function copyImage() {
    if (!poster || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          setCopied(true);
          trackEvent("poster_copy", { region: poster.region, count: preparedEntries.length, group_by_level: groupByLevel, include_scores: includeScores });
          setNotice(t("图片已复制，粘贴到聊天窗口即可发送。"));
          return;
        } catch {
          // Some browsers restrict image clipboard writes even when the API exists.
        }
      }
      setNotice(t("当前浏览器不支持直接复制图片，请点击「下载图片」。"));
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!poster || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const files = [poster.file];
      if (navigator.share && navigator.canShare?.({ files })) {
        try {
          await navigator.share({ title: `${siteName} ${t("谱面推荐")}`, files });
          trackEvent("poster_share", { region: poster.region, count: preparedEntries.length, method: "web_share", group_by_level: groupByLevel, include_scores: includeScores });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return;
        }
      }
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          trackEvent("poster_share", { region: poster.region, count: preparedEntries.length, method: "clipboard", group_by_level: groupByLevel, include_scores: includeScores });
          setNotice(t("图片已复制，粘贴到聊天窗口即可发送。"));
          return;
        } catch {
          // Some browsers restrict image clipboard writes even when the API exists.
        }
      }
      downloadFile(poster.file, poster.file.name);
      trackEvent("poster_share", { region: poster.region, count: preparedEntries.length, method: "download", group_by_level: groupByLevel, include_scores: includeScores });
      setNotice(t("已下载 PNG，可将图片发给朋友。"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="task-panel poster-panel">
      <div className="poster-meta">
        <Icon name="note"/>{region && t(regions[region])} · {preparedEntries.length === 1 ? t("1 张谱面") : t("{count} 张谱面", { count: preparedEntries.length })}
      </div>
      <div className="poster-title-field">
        <div className="poster-title-head">
          <label htmlFor="poster-title-input">{t("推荐图标题")}</label>
          {customTitle !== null && (
            <button type="button" className="text-button" onClick={resetCustomTitle}>{t("恢复默认")}</button>
          )}
        </div>
        <input
          id="poster-title-input"
          type="text"
          maxLength={40}
          value={customTitle ?? defaultTitle}
          placeholder={defaultTitle}
          onChange={(event) => updateCustomTitle(event.target.value)}
        />
      </div>
      <div className="poster-sort-field">
        <label htmlFor="poster-sort-select">{t("推荐图排序")}</label>
        <select
          id="poster-sort-select"
          value={effectiveSort}
          onChange={(event) => setSortMode(event.target.value as PosterSortMode)}
        >
          <option value="collection">{t("清单原序")}</option>
          <option value="level-desc">{t("按等级 / 定数从高到低")}</option>
          <option value="level-asc">{t("按等级 / 定数从低到高")}</option>
          <option value="rating-desc" disabled={!hasAnyScore}>{t("按我的 Rating 分从高到低")}{hasAnyScore ? "" : t("（需先导入成绩）")}</option>
          <option value="score-desc" disabled={!hasAnyScore}>{t("按我的达成率从高到低")}{hasAnyScore ? "" : t("（需先导入成绩）")}</option>
          <option value="title-asc">{t("按曲名 A → Z")}</option>
        </select>
      </div>
      <div className="poster-options">
        <label className="status-filter poster-score-toggle">
          <input
            type="checkbox"
            checked={groupByLevel}
            onChange={(event) => setGroupByLevel(event.target.checked)}
          />
          {t("按等级分组")}
        </label>
        {hasAnyScore && (
          <label className="status-filter poster-score-toggle">
            <input
              type="checkbox"
              checked={includeScores}
              onChange={(event) => setIncludeScores(event.target.checked)}
            />
            {t("在推荐图中显示个人成绩")}
          </label>
        )}
        {hasAnyChartTags && (
          <label className="status-filter poster-score-toggle">
            <input
              type="checkbox"
              checked={showChartTags}
              onChange={(event) => setShowChartTags(event.target.checked)}
            />
            {t("显示谱面社区标签")}
          </label>
        )}
        <label className="status-filter poster-score-toggle">
          <input
            type="checkbox"
            checked={includeQr}
            onChange={(event) => setIncludeQr(event.target.checked)}
          />
          {t("附带歌单二维码（扫码查看清单）")}
        </label>
        {hasAnyScore && (
          <label className="status-filter poster-score-toggle">
            <input
              type="checkbox"
              checked={scoredOnly}
              onChange={(event) => setScoredOnly(event.target.checked)}
            />
            {t("仅导出有个人成绩的谱面")}
          </label>
        )}
      </div>
      {groups.length > 1 && <div className="task-actions" aria-label={t("区服")}>
        {groups.map((group) => <button type="button" className="button poster-region" key={group.region}
          aria-pressed={region === group.region} onClick={() => {
            setActive(group.region); setNotice(""); setCopied(false); setPreviewHidden(false);
          }}>{t(regions[group.region])}</button>)}
      </div>}
      {hasAnyScore && (
        <p className="poster-score-notice" data-included={includeScores}>
          {includeScores ? t("当前推荐图将包含个人成绩") : t("当前推荐图不含个人成绩")}
        </p>
      )}
      <div className="task-actions export-actions">
        <button type="button" className="button primary" data-downloaded={downloaded} disabled={!poster || busy}
          onClick={() => {
            if (!poster) return;
            downloadFile(poster.file, poster.file.name);
            setDownloaded(true);
            trackEvent("poster_download", { region: poster.region, count: preparedEntries.length, group_by_level: groupByLevel, include_scores: includeScores });
          }}><Icon name={downloaded ? "check" : "download"}/><span aria-live="polite">{downloaded ? t("已开始下载") : t("下载图片")}</span></button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void copyImage()}><Icon name={copied ? "check" : "copy"}/>{copied ? t("已复制") : t("复制图片")}</button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void share()}><Icon name="share"/>{t("分享图片")}</button>
      </div>
      {!preparedEntries.length ? (
        <p role="status">{t("当前筛选下没有可导出的谱面，请取消「仅导出有个人成绩的谱面」。")}</p>
      ) : (!poster || notice) && (
        <p role="status">{notice || (region && failed.includes(region) ? t("图片生成失败，请返回清单后重试。") : t("正在生成推荐图…"))}</p>
      )}
      {preparedEntries.length > 0 && preview && (previewHidden
        ? <p role="status">{t("这张长图可下载后查看原图。")}</p>
        : <PosterViewer key={preview.url} image={preview} pending={!poster} onError={() => setPreviewHidden(true)} />)}
    </div>
  );
}
