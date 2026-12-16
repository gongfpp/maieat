import { loadJackets } from "./jackets";
import { chartTagById, chartTagGroups, chartTagLabel, chartTags } from "./chartTags";
import { chartStyle } from "./chartTheme";
import { Component, Suspense, lazy, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { trackEvent } from "./analytics";
import { computeB50, computeRatingGain, findNearMissCharts } from "./b50";
import { b15Versions, catalogEntries, difficulties, displayTitle, levelRank, loadCatalog, matchesQuery, queryTokens, regions, sortCharts, statuses, types } from "./catalog";
import type { Catalog, ChartEntry, ChartType, Region, SortMode } from "./catalog";
import { MAX_TAGS, mergeScores, moveChart, moveChartToIndex, normalizeTags, removeChart, toggleChart } from "./collection";
import type { Collection, CollectionEntry, ScoreSnapshot } from "./collection";
import type { DrawerMode } from "./CollectionDrawer";
const loadDrawer = () => import("./CollectionDrawer");
const prefetchDrawer = () => { void loadDrawer().catch(() => {}); };
const createLazyDrawer = () => lazy(() => loadDrawer().then((m) => ({ default: m.CollectionDrawer })));

class DrawerErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void; onClose: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="drawer-fallback-overlay" onClick={(e) => { if (e.target === e.currentTarget) this.props.onClose(); }}>
        <div className="drawer-fallback-panel" role="dialog" aria-modal="true" aria-label={t("面板加载失败")}>
          <div className="drawer-header">
            <div>
              <h2>{t("面板加载失败")}</h2>
            </div>
            <button type="button" className="button" onClick={this.props.onClose}>{t("关闭")}</button>
          </div>
          <div className="drawer-entries drawer-error-body">
            <p role="alert">{t("面板加载失败，可能是网络中断或网站已更新。")}</p>
            <div className="task-actions">
              <button type="button" className="button primary" onClick={this.props.onRetry}>{t("重试加载")}</button>
              <button type="button" className="button" onClick={() => location.reload()}>{t("刷新页面")}</button>
              <button type="button" className="button" onClick={this.props.onClose}>{t("关闭")}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

function DrawerFallback({ onClose }: { onClose: () => void }) {
  return (
    <div className="drawer-fallback-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer-fallback-panel" role="dialog" aria-modal="true" aria-busy="true" aria-label={t("正在加载面板…")}>
        <div className="drawer-header">
          <div>
            <h2>{t("正在加载面板…")}</h2>
          </div>
          <button type="button" className="button" onClick={onClose}>{t("关闭")}</button>
        </div>
        <div className="drawer-entries" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="collection-entry drawer-skeleton-entry">
              <span className="skeleton-block skeleton-title" />
              <span className="skeleton-block skeleton-sub" />
              <span className="skeleton-block drawer-skeleton-box" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
import { ExamplePosterDialog } from "./ExamplePosterDialog";
import { FeedbackWidget } from "./FeedbackWidget";
import { Icon } from "./Icon";
import { Jacket } from "./Jacket";
import { homeCopy } from "./home-copy";
import { playlistIds, playlists, playlistTitle } from "./playlists";
import type { PlaylistId } from "./playlists";
import { locale, localeMeta, localePath, t } from "./i18n";
import { localeOrder } from "./locales";
import { chartRating, fcLabel } from "./rating";
import { feedbackQqGroup, siteName, siteSloganFor, sisterProjectUrl } from "./site";
import { useCloudCollection } from "./useCloudCollection";

const pageSize = 24;
const allGenres = "*";
const selectedGenre = "@selected";
const regionOptions: Region[] = ["cn", "jp"];
const typeOptions = Object.keys(types) as ChartType[];
const sourceNames = { cn: "落雪咖啡屋", jp: "DXRating" };
const number = new Intl.NumberFormat(localeMeta[locale].numberLocale);
const dateFormat = new Intl.DateTimeFormat(localeMeta[locale].numberLocale, {
  timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
});
const playlistOrder = new Map(playlistIds.map((id) => [
  id, new Map(playlists[id].picks.map((pick, index) => [JSON.stringify([playlists[id].region, pick.id, pick.type, pick.index]), index])),
]));
const emptyFilters = { playlist: "" as PlaylistId | "", song: "", query: "", version: "", b15Only: false, gainOnly: false, difficulty: "", type: "", tag: null as number | null, levels: [] as string[], includeInactive: false, sort: "" as SortMode | "" };

function initialRegion(): Region {
  return new URLSearchParams(location.search).get("region") === "jp" ? "jp" : "cn";
}

function initialGenre(): string {
  const value = new URLSearchParams(location.search).get("genre");
  return value && value.length <= 64 ? value : allGenres;
}

function initialPage(): number {
  const raw = Number.parseInt(new URLSearchParams(location.search).get("page") ?? "", 10);
  return Number.isFinite(raw) && raw > 1 ? raw : 1;
}

function initialFilters(): typeof emptyFilters {
  const params = new URLSearchParams(location.search);
  const type = params.get("type");
  const difficulty = params.get("difficulty");
  const playlist = playlistIds.find((id) => id === params.get("playlist"));
  const sort = params.get("sort") as SortMode | null;
  const validSort: SortMode | "" = sort && ["playlist", "level-desc", "level-asc", "rating-desc", "score-desc", "score-asc", "version-desc", "title-asc"].includes(sort) ? sort : "";
  const levelsParam = params.get("levels");
  const levels = levelsParam
    ? levelsParam.split(",").map((v) => v.trim()).filter(Boolean).slice(0, 20)
    : params.get("level") === "13+" ? ["13+"] : [];
  const tagRaw = Number.parseInt(params.get("tag") ?? "", 10);
  const tag = Number.isFinite(tagRaw) && chartTagById(tagRaw) ? tagRaw : null;
  return {
    ...emptyFilters,
    playlist: playlist ?? "",
    song: playlist ? params.get("song") ?? "" : "",
    query: params.get("q")?.slice(0, 160) ?? "",
    version: params.get("version")?.slice(0, 64) ?? "",
    b15Only: params.get("b15") === "1",
    gainOnly: params.get("gain") === "1",
    levels,
    type: type === "dx" || type === "standard" || type === "utage" || type === "utage2p" ? type : "",
    difficulty: difficulties.find((value) => value === difficulty) ?? "",
    tag,
    includeInactive: params.get("inactive") === "1",
    sort: validSort,
  };
}

const ChartCard = memo(function ChartCard({ entry, checked, isB15, score, ratingGain, activeTag, onToggle, onTagClick }: {
  entry: ChartEntry;
  checked: boolean;
  isB15: boolean;
  score?: ScoreSnapshot;
  ratingGain: number;
  activeTag: number | null;
  onToggle: (entry: ChartEntry) => void;
  onTagClick: (tagId: number) => void;
}) {
  const title = displayTitle(entry.title);
  const rating = score ? chartRating(entry.constant, score.achievement, score.fc) : null;
  const fc = fcLabel(score?.fc);
  const tagIds = entry.tags;
  const maxVisibleTags = 4;
  let visibleTags: number[] = [];
  if (tagIds?.length) {
    visibleTags = tagIds.slice(0, maxVisibleTags);
    if (activeTag !== null && tagIds.includes(activeTag) && !visibleTags.includes(activeTag)) {
      visibleTags = [...visibleTags.slice(0, maxVisibleTags - 1), activeTag];
    }
  }
  const extraTagCount = tagIds ? Math.max(0, tagIds.length - visibleTags.length) : 0;
  return (
    <article className="chart-card" style={chartStyle(entry.difficultyIndex)} data-difficulty={entry.difficultyIndex ?? "party"} data-selected={checked} data-has-tags={visibleTags.length > 0 || undefined}
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest("label, input, button, a")) onToggle(entry);
      }}>
      <label className="chart-select">
        <input type="checkbox" checked={checked} onChange={() => onToggle(entry)}
          aria-label={t("选择 {title} · {difficulty} · {type}", {
            title, difficulty: entry.difficulty, type: t(types[entry.type]),
          })} />
      </label>
      <Jacket entry={entry} />
      <div className="chart-info">
        <h2 title={title}>{title}</h2>
        {entry.artist && <p title={entry.artist}>{entry.artist}</p>}
        <div className="chart-meta">
          <span className="difficulty">{entry.difficulty}</span>
          <span className={`chart-type ${entry.type}`}>{t(types[entry.type])}</span>
          <span className="chart-version" title={entry.version ?? t("版本未知")}>{entry.version ?? t("版本未知")}</span>
          {isB15 && entry.status === "active" && <span className="b15-badge">{t("B15 新歌")}</span>}
          {entry.status !== "active" && <span className="chart-status">{t(statuses[entry.status])}</span>}
        </div>
        {visibleTags.length > 0 && (
          <div className="chart-tags" aria-label={t("谱面标签")}>
            {visibleTags.map((tagId) => {
              const def = chartTagById(tagId);
              if (!def) return null;
              const label = def[locale];
              const groupKey = chartTagGroups[def.groupId].key;
              return (
                <button
                  key={tagId}
                  type="button"
                  className="chart-tag"
                  data-group={groupKey}
                  aria-pressed={activeTag === tagId}
                  title={t("点击筛选「{tag}」谱面", { tag: label })}
                  onClick={() => onTagClick(tagId)}
                >{label}</button>
              );
            })}
            {extraTagCount > 0 && tagIds && (
              <span
                className="chart-tag-more"
                title={tagIds.map((id) => chartTagLabel(id, locale)).filter(Boolean).join(" / ")}
              >+{extraTagCount}</span>
            )}
          </div>
        )}
      </div>
      <div className="chart-level">
        <strong title={t("显示等级")}>{entry.level ?? "—"}</strong>
        <span title={t("谱面定数")}>{entry.constant?.toFixed(1) ?? "—"}</span>
        {score && (
          <span className="imported-score" title={rating !== null ? t("导入的个人达成率 · Rating {rating}", { rating }) : t("导入的个人达成率")}>
            {score.achievement.toFixed(4)}%{fc ? ` ${fc}` : ""}{rating !== null ? ` · ${rating}` : ""}
          </span>
        )}
        {ratingGain > 0 && (
          <span className="gain-badge" title={t("打到 SSS+ 预计净涨 +{gain} Rt", { gain: ratingGain })}>
            +{ratingGain} Rt
          </span>
        )}
      </div>
    </article>
  );
});

export function App() {
  const [region, setRegion] = useState<Region>(initialRegion);
  const [catalogs, setCatalogs] = useState<Partial<Record<Region, Catalog>>>({});
  const [failedRegion, setFailedRegion] = useState<Region>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [genre, setGenre] = useState(initialGenre);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(initialPage);
  const cloud = useCloudCollection();
  const currentOwner = cloud.account?.id ?? "guest";
  const [removedStack, setRemovedStack] = useState<Array<{ owner: string; entry: CollectionEntry; index: number; manualOrder: boolean }>>([]);
  const orderSnapshotRef = useRef<{ owner: string; keys: string[] } | null>(null);
  const { collection, setCollection, storageOk } = cloud;
  const [drawerMode, setDrawerMode] = useState<DrawerMode | null>(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    return panel === "import" ? "import" : panel === "b50" ? "b50" : null;
  });
  const [LazyDrawer, setLazyDrawer] = useState(createLazyDrawer);
  const [drawerRetryKey, setDrawerRetryKey] = useState(0);
  function retryDrawer() {
    setLazyDrawer(() => createLazyDrawer());
    setDrawerRetryKey((value) => value + 1);
  }
  const [moreLevels, setMoreLevels] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const toolsBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!tools.current?.contains(target) && !toolsBtn.current?.contains(target)) setToolsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setToolsOpen(false); toolsBtn.current?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen]);
  const [returning] = useState(() => {
    try { return localStorage.getItem("maieat.picked") === "1"; } catch { return false; }
  });
  const [heroPref, setHeroPref] = useState<"collapsed" | "expanded" | null>(() => {
    try {
      const saved = localStorage.getItem("maieat.hero.collapsed");
      return saved === "1" ? "collapsed" : saved === "0" ? "expanded" : null;
    } catch {
      return null;
    }
  });
  const [isNarrow, setIsNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 940px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 940px)");
    const sync = () => setIsNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const heroCollapsed = heroPref === "collapsed" || (heroPref === null && returning && isNarrow);
  function toggleHeroCollapsed() {
    const next = heroCollapsed ? "expanded" : "collapsed";
    setHeroPref(next);
    try { localStorage.setItem("maieat.hero.collapsed", next === "collapsed" ? "1" : "0"); } catch { /* Optional hint. */ }
  }
  const [exampleOpen, setExampleOpen] = useState(false);
  const [qqCopied, setQqCopied] = useState(false);
  const firstSelectTracked = useRef(false);
  const catalog = catalogs[region];
  const copy = homeCopy(locale);

  useEffect(() => {
    if (catalog) return;
    const controller = new AbortController();
    void loadJackets(region);
    loadCatalog(region, controller.signal)
      .then((result) => setCatalogs((loaded) => ({ ...loaded, [region]: result })))
      .catch(() => { if (!controller.signal.aborted) setFailedRegion(region); });
    return () => controller.abort();
  }, [region, catalog, loadAttempt]);

  useEffect(() => {
    if (!removedStack.length) {
      orderSnapshotRef.current = null;
      return;
    }
    const timer = window.setTimeout(() => {
      orderSnapshotRef.current = null;
      setRemovedStack([]);
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [removedStack]);

  useEffect(() => {
    if (orderSnapshotRef.current && orderSnapshotRef.current.owner !== currentOwner) {
      orderSnapshotRef.current = null;
    }
    setRemovedStack((stack) => stack.filter((item) => item.owner === currentOwner));
  }, [currentOwner]);

  const entries = useMemo(() => catalog ? catalogEntries(catalog) : [], [catalog]);
  const selectedKeys = useMemo(() => new Set(collection.entries.map((entry) => entry.key)), [collection.entries]);
  const metadata = useMemo(() => {
    const genreCounts = new Map<string, number>();
    const typesPresent = new Set<ChartType>();
    const levels = new Set<string>();
    let activeCount = 0;
    for (const entry of entries) {
      if (entry.status !== "active" && !filters.includeInactive) continue;
      activeCount += 1;
      if (entry.genre) genreCounts.set(entry.genre, (genreCounts.get(entry.genre) ?? 0) + 1);
      typesPresent.add(entry.type);
      if (entry.level) levels.add(entry.level);
    }
    return {
      genreCounts: [...genreCounts.entries()].sort(([a], [b]) => a.localeCompare(b, "zh-CN")),
      activeCount,
      typesPresent,
      levels: [...levels].sort((a, b) => levelRank(a) - levelRank(b) || a.localeCompare(b)),
    };
  }, [entries, filters.includeInactive]);

  // Clear stale filters that no longer exist in the current catalog or active view (e.g. after toggling includeInactive off).
  useEffect(() => {
    if (!catalog) return;
    if (genre !== allGenres && genre !== selectedGenre && !metadata.genreCounts.some(([value]) => value === genre)) {
      setGenre(allGenres);
    }
    const nextType = filters.type && !metadata.typesPresent.has(filters.type as ChartType) ? "" : filters.type;
    const nextVersion = filters.version && !catalog.versions.includes(filters.version) ? "" : filters.version;
    const nextLevels = filters.levels.filter((level) => metadata.levels.includes(level));
    if (nextType !== filters.type || nextVersion !== filters.version || nextLevels.length !== filters.levels.length) {
      setFilters((current) => ({ ...current, type: nextType, version: nextVersion, levels: nextLevels }));
    }
  }, [catalog, metadata, genre, filters.type, filters.version, filters.levels]);

  const hasRegionScores = useMemo(() => entries.some((entry) => Boolean(collection.scores[entry.key])), [entries, collection.scores]);
  const scoreSortDisabled = !hasRegionScores;
  const scoreSortSuffix = hasRegionScores ? "" : t("（需先导入成绩）");
  const versionOrder = useMemo(() => new Map((catalog?.versions ?? []).map((version, index) => [version, index])), [catalog]);
  const b15List = useMemo(() => catalog ? b15Versions(catalog) : [], [catalog]);
  const b15Set = useMemo(() => new Set(b15List), [b15List]);
  const b50Summary = useMemo(() => computeB50(entries, collection.scores, b15List), [entries, collection.scores, b15List]);
  const hasB50Scores = b50Summary.b35.length > 0 || b50Summary.b15.length > 0;
  const activeGainOnly = filters.gainOnly && hasB50Scores;
  const nearMiss = useMemo(() => hasB50Scores ? findNearMissCharts(entries, collection.scores, b50Summary) : [], [hasB50Scores, entries, collection.scores, b50Summary]);
  const defaultSort: SortMode = filters.playlist ? "playlist" : "level-desc";
  const effectiveSort: SortMode = (
    ((filters.sort === "rating-desc" || filters.sort === "score-desc" || filters.sort === "score-asc") && !hasRegionScores)
    || (filters.sort === "playlist" && !filters.playlist)
    || !filters.sort
  ) ? defaultSort : filters.sort;

  const deferredQuery = useDeferredValue(filters.query);
  const activeSelection = genre === selectedGenre ? selectedKeys : null;
  const filtered = useMemo(() => {
    const tokens = queryTokens(deferredQuery);
    const order = filters.playlist ? playlistOrder.get(filters.playlist) : undefined;
    const results = entries.filter((entry) => {
      const isB15 = entry.version !== null && b15Set.has(entry.version);
      return (
        (filters.includeInactive || entry.status === "active")
        && (!order || order.has(entry.key))
        && (!filters.song || entry.songId === filters.song)
        && (genre === allGenres || (genre === selectedGenre ? activeSelection?.has(entry.key) : entry.genre === genre))
        && (!tokens.length || matchesQuery(entry, tokens))
        && (!filters.version || entry.version === filters.version)
        && (!filters.b15Only || isB15)
        && (!activeGainOnly || computeRatingGain(entry, collection.scores[entry.key], b50Summary, isB15) > 0)
        && (!filters.difficulty || entry.difficulty === filters.difficulty)
        && (!filters.type || entry.type === filters.type)
        && (filters.tag === null || Boolean(entry.tags?.includes(filters.tag)))
        && (!filters.levels.length || (entry.level !== null && filters.levels.includes(entry.level)))
      );
    });
    return sortCharts(results, effectiveSort, {
      playlistOrder: order,
      scores: collection.scores,
      versionOrder,
    });
  }, [entries, deferredQuery, filters.includeInactive, filters.playlist, filters.song, filters.version, filters.b15Only, activeGainOnly, filters.difficulty, filters.type, filters.tag, filters.levels, genre, activeSelection, effectiveSort, collection.scores, versionOrder, b15Set, b50Summary]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const start = (currentPage - 1) * pageSize;
  const listed = filtered.slice(start, start + pageSize);
  const defaultView = genre === allGenres && !filters.playlist;
  const heading = genre === allGenres
    ? filters.playlist ? playlistTitle(filters.playlist, locale) : copy.heading
    : genre === selectedGenre ? t("已选谱面") : genre;
  const canReset = genre !== allGenres || filters.includeInactive || filters.b15Only || activeGainOnly || filters.query || filters.levels.length
    || filters.type || filters.difficulty || filters.tag !== null || filters.version || filters.playlist || filters.song || Boolean(filters.sort);
  const selectedInRegion = collection.entries.filter((entry) => entry.region === region).length;

  function updateFilters(update: Partial<typeof filters>) {
    setFilters((current) => ({ ...current, song: "", ...update }));
    setPage(1);
  }

  function selectGenre(value: string) {
    setGenre(value);
    setPage(1);
  }

  function selectRegion(value: Region) {
    if (value === region) return;
    trackEvent("region_switch", { region: value });
    window.scrollTo({ top: 0 });
    setRegion(value);
    setUncertain(false);
    setMoreLevels(false);
    setExpanded(false);
    setFailedRegion(undefined);
    setFilters({ ...emptyFilters, query: filters.query });
    selectGenre(allGenres);
  }

  function openDrawer(mode: DrawerMode) {
    setDrawerMode(mode);
    if (mode === "poster") trackEvent("poster_open", { region, count: collection.entries.length });
    else if (mode === "b50") trackEvent("b50_open", { region, total: b50Summary.total });
    else if (mode === "import") trackEvent("score_import_open", { region });
    else if (mode === "account") trackEvent("account_panel_open");
  }

  function addNearMissToList() {
    if (!nearMiss.length) return;
    setCollection((current) => {
      let next = current;
      const existingKeys = new Set(current.entries.map((item) => item.key));
      for (const item of nearMiss) {
        if (existingKeys.has(item.entry.key)) continue;
        next = toggleChart(next, item.entry, true);
        const note = item.kind === "ap"
          ? t("目标 AP+1（+{gain} Rt）", { gain: item.gain })
          : t("目标 SSS+（+{gain} Rt）", { gain: item.gain });
        next = {
          ...next,
          entries: next.entries.map((entry) => entry.key === item.entry.key && !entry.comment ? { ...entry, comment: note } : entry),
        };
        existingKeys.add(item.entry.key);
      }
      return next;
    });
    trackEvent("nearmiss_add_all", { region, count: nearMiss.length });
    setDrawerMode("entries");
  }

  function changePage(value: number) {
    setPage(value);
    requestAnimationFrame(() => {
      const bar = document.querySelector(".results-bar");
      const top = document.querySelector(".top-bar")?.getBoundingClientRect().height ?? 0;
      if (bar) window.scrollBy({
        top: bar.getBoundingClientRect().top - top - 8,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    });
  }

  function updateEntry(key: string, update: Partial<Pick<CollectionEntry, "comment" | "tags">>) {
    const sanitized = update.tags ? { ...update, tags: normalizeTags(update.tags) } : update;
    setCollection((current) => ({
      ...current,
      entries: current.entries.map((entry) => entry.key === key ? { ...entry, ...sanitized } : entry),
    }));
  }

  const contextSearch = useMemo(() => {
    const params = new URLSearchParams();
    if (region !== "cn") params.set("region", region);
    if (genre !== allGenres) params.set("genre", genre);
    if (filters.playlist) params.set("playlist", filters.playlist);
    if (filters.song) params.set("song", filters.song);
    if (filters.query.trim()) params.set("q", filters.query.trim());
    if (filters.version) params.set("version", filters.version);
    if (filters.b15Only) params.set("b15", "1");
    if (activeGainOnly) params.set("gain", "1");
    if (filters.difficulty) params.set("difficulty", filters.difficulty);
    if (filters.type) params.set("type", filters.type);
    if (filters.tag !== null) params.set("tag", String(filters.tag));
    if (filters.levels.length) params.set("levels", filters.levels.join(","));
    if (filters.includeInactive) params.set("inactive", "1");
    if (filters.sort) params.set("sort", filters.sort);
    if (currentPage > 1) params.set("page", String(currentPage));
    const query = params.toString();
    return query ? `?${query}` : "";
  }, [region, genre, filters, activeGainOnly, currentPage]);

  function insertBySnapshot(
    currentEntries: CollectionEntry[],
    restored: CollectionEntry,
    fallbackIndex: number,
    snapshotKeys?: string[],
  ) {
    const next = [...currentEntries];
    if (snapshotKeys) {
      const pos = snapshotKeys.indexOf(restored.key);
      if (pos >= 0) {
        const currentIndexMap = new Map(currentEntries.map((item, idx) => [item.key, idx]));
        for (let i = pos + 1; i < snapshotKeys.length; i += 1) {
          const afterIdx = currentIndexMap.get(snapshotKeys[i]);
          if (afterIdx !== undefined) {
            next.splice(afterIdx, 0, restored);
            return next;
          }
        }
        for (let i = pos - 1; i >= 0; i -= 1) {
          const beforeIdx = currentIndexMap.get(snapshotKeys[i]);
          if (beforeIdx !== undefined) {
            next.splice(beforeIdx + 1, 0, restored);
            return next;
          }
        }
      }
    }
    next.splice(Math.min(fallbackIndex, next.length), 0, restored);
    return next;
  }

  function removeChartWithUndo(key: string) {
    const existingIndex = collection.entries.findIndex((item) => item.key === key);
    const existingEntry = existingIndex >= 0 ? collection.entries[existingIndex] : undefined;
    if (existingEntry) {
      if (!removedStack.length || orderSnapshotRef.current?.owner !== currentOwner) {
        orderSnapshotRef.current = { owner: currentOwner, keys: collection.entries.map((item) => item.key) };
      } else if (!orderSnapshotRef.current.keys.includes(key)) {
        orderSnapshotRef.current = { owner: currentOwner, keys: [...orderSnapshotRef.current.keys, key] };
      }
      setRemovedStack((stack) => [
        ...stack.filter((item) => !(item.owner === currentOwner && item.entry.key === key)).slice(-9),
        { owner: currentOwner, entry: existingEntry, index: existingIndex, manualOrder: collection.manualOrder },
      ]);
    }
    setCollection((current) => removeChart(current, key));
  }

  function handleToggleChart(entry: ChartEntry) {
    const isSelected = selectedKeys.has(entry.key);
    if (isSelected) {
      removeChartWithUndo(entry.key);
      return;
    }
    if (!firstSelectTracked.current) {
      firstSelectTracked.current = true;
      try { localStorage.setItem("maieat.picked", "1"); } catch { /* Optional hint. */ }
      trackEvent("chart_first_select", { region });
    }
    const cached = removedStack.find((item) => item.owner === currentOwner && item.entry.key === entry.key);
    if (cached) {
      const snapshotKeys = orderSnapshotRef.current?.owner === currentOwner ? orderSnapshotRef.current.keys : undefined;
      setRemovedStack((stack) => stack.filter((item) => item !== cached));
      setCollection((current) => {
        if (current.entries.some((item) => item.key === cached.entry.key)) return current;
        const next = insertBySnapshot(current.entries, cached.entry, cached.index, snapshotKeys);
        return { ...current, entries: next, manualOrder: current.manualOrder || cached.manualOrder };
      });
      return;
    }
    if (orderSnapshotRef.current?.owner === currentOwner && !orderSnapshotRef.current.keys.includes(entry.key)) {
      orderSnapshotRef.current = { owner: currentOwner, keys: [...orderSnapshotRef.current.keys, entry.key] };
    }
    setCollection((current) => toggleChart(current, entry, true));
  }
  const toggleChartRef = useRef(handleToggleChart);
  toggleChartRef.current = handleToggleChart;
  const stableToggleChart = useCallback((entry: ChartEntry) => toggleChartRef.current(entry), []);
  const stableToggleTag = useCallback((tagId: number) => {
    setFilters((current) => ({ ...current, song: "", tag: current.tag === tagId ? null : tagId }));
    setPage(1);
  }, []);

  function undoLastCatalogRemove() {
    const last = removedStack[removedStack.length - 1];
    if (!last) return;
    const snapshotKeys = orderSnapshotRef.current?.owner === currentOwner ? orderSnapshotRef.current.keys : undefined;
    setRemovedStack((stack) => stack.slice(0, -1));
    setCollection((current) => {
      if (current.entries.some((item) => item.key === last.entry.key)) return current;
      const next = insertBySnapshot(current.entries, last.entry, last.index, snapshotKeys);
      return { ...current, entries: next, manualOrder: current.manualOrder || last.manualOrder };
    });
  }

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; clear: () => void }> = [];
    if (filters.playlist) chips.push({ id: "playlist", label: playlistTitle(filters.playlist, locale), clear: () => updateFilters({ playlist: "", song: "" }) });
    if (genre !== allGenres) chips.push({ id: "genre", label: genre === selectedGenre ? t("已选谱面") : genre, clear: () => selectGenre(allGenres) });
    if (filters.query.trim()) chips.push({ id: "query", label: `“${filters.query.trim()}”`, clear: () => updateFilters({ query: "" }) });
    if (filters.version) chips.push({ id: "version", label: filters.version, clear: () => updateFilters({ version: "" }) });
    if (filters.b15Only) chips.push({ id: "b15", label: t("仅看 B15 新歌"), clear: () => updateFilters({ b15Only: false }) });
    if (activeGainOnly) chips.push({ id: "gain", label: t("仅看可涨分"), clear: () => updateFilters({ gainOnly: false }) });
    if (filters.type) chips.push({ id: "type", label: t(types[filters.type as ChartType]), clear: () => updateFilters({ type: "" }) });
    if (filters.difficulty) chips.push({ id: "difficulty", label: filters.difficulty, clear: () => updateFilters({ difficulty: "" }) });
    if (filters.tag !== null) {
      const label = chartTagLabel(filters.tag, locale);
      if (label) chips.push({ id: "tag", label: `#${label}`, clear: () => updateFilters({ tag: null }) });
    }
    for (const level of filters.levels) {
      chips.push({ id: `level-${level}`, label: `Lv.${level}`, clear: () => updateFilters({ levels: filters.levels.filter((v) => v !== level) }) });
    }
    if (filters.includeInactive) chips.push({ id: "inactive", label: t("包含历史/下架"), clear: () => updateFilters({ includeInactive: false }) });
    return chips;
  }, [genre, filters, activeGainOnly]);

  const utilities = <>
      <nav className="language-switch" aria-label={t("语言")}>
        {localeOrder.map((code) => (
          <a key={code} href={localePath(code, contextSearch)} aria-current={locale === code ? "page" : undefined}
            hrefLang={localeMeta[code].htmlLang}>{localeMeta[code].label}</a>
        ))}
      </nav>
      <a className="button header-utility" href={copy.lookup.href} title={copy.lookup.label}>{copy.lookup.label}</a>
      <button
        className="button header-utility"
        type="button"
        title={t("导入落雪或水鱼成绩，在曲库和清单中对照个人达成率")}
        onPointerEnter={prefetchDrawer}
        onFocus={prefetchDrawer}
        onClick={() => openDrawer("import")}
      ><Icon name="upload" size={15}/>{t("导入成绩")}</button>
      <button
        className="button header-utility"
        type="button"
        title={t("查看 2027 预估 B50（含 AP+1 与双版本 B15）并生成成绩海报")}
        onPointerEnter={prefetchDrawer}
        onFocus={prefetchDrawer}
        onClick={() => openDrawer("b50")}
      ><Icon name="photo" size={15}/>{t("B50 海报")}</button>
  </>;
  const feedback = <button type="button" className="feedback-link" onClick={() => {
    setFeedbackOpen(true);
    trackEvent("feedback_open", { region });
  }}>{t("意见反馈")}</button>;
  const extraCount = Number(!!filters.version) + Number(!!filters.type) + Number(filters.tag !== null) + Number(filters.includeInactive);
  const quickLevels = ["12", "12+", "13", "13+", "14", "14+", "15"];

  const levelButtons = (levels: string[]) => levels.map(level => {
    const selected = filters.levels.includes(level);
    return <button key={level} type="button" className="level-button" aria-pressed={selected}
      data-quick={quickLevels.includes(level) || selected}
      onClick={() => updateFilters({ levels: selected ? filters.levels.filter(v => v !== level) : [...filters.levels, level] })}>
      {level}
    </button>;
  });

  if (cloud.sessionChanged) return (
    <main className="notice">
      <p role="alert">{t("登录状态已改变，请刷新页面后再同步。")}</p>
      <button className="button primary" onClick={() => location.reload()}>{t("重新加载")}</button>
    </main>
  );

  return (
    <>
      <header className="top-bar">
        <div className="top-inner">
          <div className="brand">
            <img src={`${import.meta.env.BASE_URL}icon.png`} width="38" height="38" alt="maieat" />
            <span className="brand-copy">{siteName}<span className="brand-slogan">{siteSloganFor(locale)}</span></span>
          </div>
          <div className="top-actions">
            <div className="region-tabs" aria-label={t("区服")}>
              {regionOptions.map((value) => (
                <button key={value} type="button" aria-pressed={region === value} onClick={() => selectRegion(value)}>
                  <span className="region-name">{t(regions[value])}</span>
                  <span className="region-code">{value.toUpperCase()}</span>
                </button>
              ))}
            </div>
            <div className="desktop-tools">{utilities}</div>
            <button
              className="button header-utility account-link"
              aria-label={cloud.account ? t("云端同步") : t("账号")}
              type="button"
              title={t("登录后可跨设备同步推荐清单与成绩，不登录也可直接使用")}
              onPointerEnter={prefetchDrawer}
              onFocus={prefetchDrawer}
              onClick={() => openDrawer("account")}
            >
              <Icon name="user" /><span>{cloud.account ? t("云端同步") : t("账号")}</span>
            </button>
            <button ref={toolsBtn} type="button" className="tools-toggle" aria-expanded={toolsOpen} aria-controls="catalog-tools" aria-label={t("更多工具")}
              onClick={() => setToolsOpen((open) => !open)}><Icon name="menu" size={20}/></button>
            <div ref={tools} id="catalog-tools" data-open={toolsOpen} hidden={!toolsOpen} onClick={event => {
              if ((event.target as Element).closest("button,a")) setToolsOpen(false);
            }}>
              {utilities}
              {feedback}
            </div>
          </div>
        </div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <nav aria-label={t("曲库分类")}>
            <h2>{t("曲库分类")}</h2>
            <button type="button" className="nav-link all-genres" aria-current={genre === allGenres ? "page" : undefined}
              onClick={() => selectGenre(allGenres)}>{t("全部谱面")} <small>{number.format(metadata.activeCount)}</small></button>
            {metadata.genreCounts.map(([value, count]) => (
              <button key={value} type="button" className="nav-link" aria-current={genre === value ? "page" : undefined}
                onClick={() => selectGenre(value)}>{value}<small>{number.format(count)}</small></button>
            ))}
            <button type="button" className="nav-link selected-genre" aria-current={genre === selectedGenre ? "page" : undefined}
              onClick={() => selectGenre(selectedGenre)}>{t("已选谱面")} <small>{selectedInRegion}</small></button>
          </nav>
          {catalog && (
            <div className="source">
              <span>{t("曲库来源")}</span>
              <a href={catalog.sources.catalog.url} target="_blank" rel="noreferrer">{sourceNames[region]}</a>
              <span>{catalog.dataVersion} · {dateFormat.format(new Date(catalog.sources.catalog.fetchedAt))}</span>
              {catalog.sources.tags && (
                <span>{t("标签来源")} · <a href="https://dxrating.net" target="_blank" rel="noreferrer">DXRating</a></span>
              )}
            </div>
          )}
          <div className="sister-link">
            <span>{t("姊妹项目")}</span>
            <a href={sisterProjectUrl} target="_blank" rel="noopener">{t("1PC · 模拟出勤抽卡与 B50")} <span aria-hidden="true">↗</span></a>
          </div>
          <div className="sidebar-qq">
            <span>{t("QQ 反馈群")}</span>
            <button
              type="button"
              className="text-button qq-copy-btn"
              title={t("点击复制 QQ 反馈群号")}
              onClick={() => {
                void navigator.clipboard?.writeText(feedbackQqGroup).then(() => {
                  setQqCopied(true);
                  trackEvent("feedback_qq_copy", { placement: "sidebar" });
                  window.setTimeout(() => setQqCopied(false), 2_000);
                }).catch(() => {});
              }}
            >
              {feedbackQqGroup} · {qqCopied ? t("已复制") : t("复制")}
            </button>
            <img
              className="sidebar-qq-qr"
              src={`${import.meta.env.BASE_URL}qq-group-qr.webp`}
              width="124"
              height="124"
              loading="lazy"
              alt={t("QQ 反馈群二维码")}
            />
            {feedback}
          </div>
        </aside>
        <main className="content">
          <div className={`page-heading catalog-hero${defaultView ? "" : " condensed"}`} data-collapsed={heroCollapsed && defaultView || undefined} data-returning={returning && defaultView && heroPref !== "expanded" || undefined}>
            <div className="hero-copy">
              <div className="hero-eyebrow">
                <span className="region-label"><Icon name="note" size={14}/>{t("{region}曲库", { region: t(regions[region]) })}</span>
                {defaultView && (
                  <button
                    type="button"
                    className="hero-collapse-btn"
                    aria-expanded={!heroCollapsed}
                    aria-label={heroCollapsed ? t("展开横幅") : t("收起横幅")}
                    onClick={toggleHeroCollapsed}
                  >
                    <span>{heroCollapsed ? t("展开") : t("收起")}</span>
                    <Icon name="down" size={12}/>
                  </button>
                )}
              </div>
              {/* SEO: 与 index.html 静态首屏 <h1>（copy.heading）保持一致，避免水合后主标题被截断 */}
              <h1>{defaultView ? copy.heading : heading}</h1>
              {defaultView && <p className="hero-hint">{t("选谱、写推荐理由，一键生成推荐图。")}</p>}
            </div>
            {defaultView && <img className="hero-mascot" src={`${import.meta.env.BASE_URL}mascot/eat.webp`} width="76" height="76" alt="" aria-hidden="true" />}
            {defaultView && <ExamplePosterDialog region={region} catalog={entries} open={exampleOpen}
              onClose={() => setExampleOpen(false)} onOpen={() => {
                setExampleOpen(true);
                trackEvent("example_poster_open", { region });
              }} />}
          </div>
          {defaultView && <nav className="playlist-strip" aria-label={t("选谱与导入指南")}>
            {copy.guides.map(({ href, label }) => {
              const id = playlistIds.find(id => href.includes("/" + id + "/"));
              return <a key={href} href={href}>
                {id && <Jacket entry={{ region: "cn", songId: playlists[id].picks[0].id, title: "" }} />}
                {label}<Icon name="arrow" size={14}/>
              </a>;
            })}
          </nav>}

          {catalog ? (
            <>
              <section className="filters catalog-filters" data-expanded={expanded} aria-label={t("筛选谱面")}>
                <div className="filter-controls">
                  <label className="search-field">
                    <span className="sr-only">{t("搜索曲名、艺术家或别名")}</span>
                    <input type="search" placeholder={t("曲名、曲师或别名")} value={filters.query}
                      onChange={(event) => updateFilters({ query: event.target.value })} />
                  </label>
                  <button type="button" className="filter-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                    <Icon name="sliders"/>{expanded ? t("收起") : t("筛选")}{extraCount > 0 && <b>{extraCount}</b>}
                  </button>
            <label className="mobile-genre">
              <span className="sr-only">{t("曲库分类")}</span>
              <select value={genre} onChange={(event) => selectGenre(event.target.value)}>
                <option value={allGenres}>{t("全部谱面")}</option>
                {metadata.genreCounts.map(([value]) => <option key={value} value={value}>{value}</option>)}
                <option value={selectedGenre}>{t("已选谱面")}</option>
              </select>
            </label>
                  <select className="extra-filter" aria-label={t("版本")} value={filters.version}
                    onChange={(event) => updateFilters({ version: event.target.value })}>
                    <option value="">{t("全部版本")}</option>
                    {[...catalog.versions].reverse().map((version) => <option key={version}>{version}</option>)}
                  </select>
                  <select className="extra-filter" aria-label={t("谱面类型")} value={filters.type}
                    onChange={(event) => updateFilters({ type: event.target.value })}>
                    <option value="">{t("全部类型")}</option>
                    {typeOptions.filter((type) => metadata.typesPresent.has(type)).map((type) => (
                      <option key={type} value={type}>{t(types[type])}</option>
                    ))}
                  </select>
                  <select className="difficulty-select" aria-label={t("难度")} value={filters.difficulty}
                    onChange={(event) => updateFilters({ difficulty: event.target.value })}>
                    <option value="">{t("全部难度")}</option>
                    {difficulties.map((difficulty) => <option key={difficulty}>{difficulty}</option>)}
                  </select>
                  <select className="extra-filter tag-select" aria-label={t("谱面标签")} value={filters.tag === null ? "" : String(filters.tag)}
                    onChange={(event) => {
                      const raw = event.target.value;
                      updateFilters({ tag: raw ? Number.parseInt(raw, 10) : null });
                    }}>
                    <option value="">{t("全部标签")}</option>
                    {([1, 2, 3] as const).map((groupId) => (
                      <optgroup key={groupId} label={chartTagGroups[groupId][locale]}>
                        {chartTags.filter((tag) => tag.groupId === groupId).map((tag) => (
                          <option key={tag.id} value={tag.id}>{tag[locale]}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div className="levels">
                  <span>{t("等级")}</span>
                  <div className="level-options" role="group" aria-label={t("等级多选")} data-more={moreLevels}>
                    {levelButtons(metadata.levels.filter(level => quickLevels.includes(level)))}
                    <button type="button" className="level-disclosure more-levels" aria-expanded={moreLevels}
                      onClick={() => setMoreLevels(!moreLevels)}>{t("更多等级")}<Icon name="down" size={13}/></button>
                    {metadata.levels.some(level => level.includes("?")) &&
                      <button type="button" className="level-disclosure uncertain-levels" aria-expanded={uncertain}
                        onClick={() => setUncertain(!uncertain)}>{t("暂定等级")}<Icon name="down" size={13}/></button>}
                    <button type="button" className="level-clear" disabled={!filters.levels.length}
                      onClick={() => updateFilters({ levels: [], song: filters.song })}>{t("清空等级")}</button>
                    <div className="other-levels">
                      {levelButtons(metadata.levels.filter(level => !quickLevels.includes(level) && !level.includes("?")))}
                    </div>
                    <div className="estimate-levels" data-open={uncertain}>
                      {levelButtons(metadata.levels.filter(level => level.includes("?")))}
                    </div>
                  </div>
                </div>
                <div className="filter-bottom">
                  {b15List.length > 0 && (
                    <button
                      type="button"
                      className="b15-toggle"
                      aria-pressed={filters.b15Only}
                      title={t("B15 新歌池：{versions}", { versions: b15List.join(" + ") })}
                      onClick={() => updateFilters({ b15Only: !filters.b15Only, version: "" })}
                    >
                      {t("仅看 B15 新歌")}
                    </button>
                  )}
                  {hasB50Scores && (
                    <button
                      type="button"
                      className="b15-toggle"
                      aria-pressed={filters.gainOnly}
                      title={t("仅看打到 SSS+ 能净涨 B50 Rating 的谱面")}
                      onClick={() => updateFilters({ gainOnly: !filters.gainOnly })}
                    >
                      {t("仅看可涨分")}
                    </button>
                  )}
                  <label className="status-filter extra-filter">
                    <input type="checkbox" checked={filters.includeInactive}
                      onChange={(event) => updateFilters({ includeInactive: event.target.checked })} />
                    {t("显示历史、下架、停用与未配信谱面")}
                  </label>
                  {(canReset || scoreSortDisabled) && (
                    <div className="filter-bottom-end">
                      {canReset ? (
                        <button type="button" className="text-button clear-filters" onClick={() => {
                          updateFilters(emptyFilters);
                          selectGenre(allGenres);
                        }}>{t("清空筛选")}</button>
                      ) : null}
                      {scoreSortDisabled && <button className="text-button import-shortcut" onClick={() => openDrawer("import")}>
                        <Icon name="upload" size={14}/>{t("导入成绩，解锁排序")}
                      </button>}
                    </div>
                  )}
                  {expanded && (
                    <button type="button" className="button primary mobile-filter-cta" onClick={() => setExpanded(false)}>
                      {filtered.length === 1 ? t("查看 1 张谱面") : t("查看 {count} 张谱面", { count: number.format(filtered.length) })}
                    </button>
                  )}
                </div>
              </section>
              {activeFilterChips.length > 0 && (
                <div className="active-filters" aria-label={t("已生效筛选")}>
                  {activeFilterChips.map((chip) => (
                    <button key={chip.id} type="button" className="active-filter-chip" data-level={chip.id.startsWith("level-")} onClick={chip.clear}>
                      <span>{chip.label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              )}
              {hasB50Scores && (
                <section className="b50-banner" aria-label={t("2027 B50 预估")}>
                  <div className="b50-banner-metrics">
                    <span className="b50-banner-total">
                      <small>{t("预估 Rating")}</small>
                      <strong>{b50Summary.total}</strong>
                    </span>
                    <span className="b50-banner-chip">B35 {b50Summary.b35Total}{b50Summary.b35Floor !== null ? ` · ${t("地板 {rt}", { rt: b50Summary.b35Floor })}` : ` (${b50Summary.b35.length}/35)`}</span>
                    <span className="b50-banner-chip b15">B15 {b50Summary.b15Total}{b50Summary.b15Floor !== null ? ` · ${t("地板 {rt}", { rt: b50Summary.b15Floor })}` : ` (${b50Summary.b15.length}/15)`}</span>
                    {b50Summary.apCount > 0 && <span className="b50-banner-chip ap">AP+1 ×{b50Summary.apCount}</span>}
                  </div>
                  <div className="b50-banner-actions">
                    {nearMiss.length > 0 && (
                      <button
                        type="button"
                        className="button b50-poster-btn"
                        title={t("一键将差一点 SSS+ 或 AP+1 的高涨分谱面加入推荐清单")}
                        onClick={() => addNearMissToList()}
                      >{t("临门一脚 ({count})", { count: nearMiss.length })}</button>
                    )}
                    <button
                      type="button"
                      className="button primary b50-poster-btn"
                      onPointerEnter={prefetchDrawer}
                      onFocus={prefetchDrawer}
                      onClick={() => openDrawer("b50")}
                    ><Icon name="photo" size={14}/>{t("查看 B50 海报")}</button>
                  </div>
                </section>
              )}
              <div className="results-bar">
                <p aria-live="polite">
                  {filtered.length === 1 ? t("共 1 张谱面") : t("共 {count} 张谱面", { count: number.format(filtered.length) })}
                  <strong className="sr-only">{number.format(filtered.length)}</strong>
                  <span className="results-hint">{t("点击卡片或勾选框加入下方清单")}</span>
                </p>
                <label className="sort-control">
                  <span>{t("排序")}</span>
                  <select
                    aria-label={t("排序方式")}
                    value={effectiveSort}
                    onChange={(event) => {
                      const next = event.target.value as SortMode;
                      updateFilters({ sort: next === defaultSort ? "" : next });
                    }}
                  >
                    {filters.playlist && <option value="playlist">{t("歌单顺序")}</option>}
                    <option value="level-desc">{t("等级 / 定数从高到低")}</option>
                    <option value="level-asc">{t("等级 / 定数从低到高")}</option>
                    <option value="rating-desc" disabled={scoreSortDisabled}>{t("个人 Rating 分从高到低")}{scoreSortSuffix}</option>
                    <option value="score-desc" disabled={scoreSortDisabled}>{t("个人成绩（达成率）从高到低")}{scoreSortSuffix}</option>
                    <option value="score-asc" disabled={scoreSortDisabled}>{t("个人成绩（达成率）从低到高")}{scoreSortSuffix}</option>
                    <option value="version-desc">{t("版本从新到旧")}</option>
                    <option value="title-asc">{t("曲名 A → Z")}</option>
                  </select>
                </label>
              </div>
              {listed.length ? (
                <div className="chart-grid" key={region}>
                  {listed.map((entry) => {
                    const isB15 = entry.version !== null && b15Set.has(entry.version);
                    const score = collection.scores[entry.key];
                    const ratingGain = hasB50Scores ? computeRatingGain(entry, score, b50Summary, isB15) : 0;
                    return <ChartCard key={entry.key} entry={entry} checked={selectedKeys.has(entry.key)} isB15={isB15} score={score} ratingGain={ratingGain}
                      activeTag={filters.tag} onToggle={stableToggleChart} onTagClick={stableToggleTag} />;
                  })}
                </div>
              ) : (
                <div className="notice empty-state">
                  <img className="empty-mascot" src={`${import.meta.env.BASE_URL}mascot/search.webp`} width="84" height="84" alt="" aria-hidden="true" />
                  <p>{t("没有符合条件的谱面。")}</p>
                  <div className="empty-state-actions">
                    {canReset && (
                      <button type="button" className="button primary" onClick={() => {
                        updateFilters(emptyFilters);
                        selectGenre(allGenres);
                      }}>{t("清空筛选")}</button>
                    )}
                    {!filters.includeInactive && (
                      <button type="button" className="button" onClick={() => updateFilters({ includeInactive: true })}>
                        {t("包含历史与下架谱面")}
                      </button>
                    )}
                    <button type="button" className="button" onClick={() => selectRegion(region === "cn" ? "jp" : "cn")}>
                      {t("切换到{region}曲库", { region: t(regions[region === "cn" ? "jp" : "cn"]) })}
                    </button>
                  </div>
                </div>
              )}
              {lastPage > 1 && (
                <nav className="pagination" aria-label={t("结果分页")}>
                  <button type="button" className="button" disabled={currentPage === 1}
                    onClick={() => changePage(currentPage - 1)}>{t("上一页")}</button>
                  <span>{currentPage} / {lastPage}</span>
                  <button type="button" className="button" disabled={currentPage === lastPage}
                    onClick={() => changePage(currentPage + 1)}>{t("下一页")}</button>
                </nav>
              )}
            </>
          ) : failedRegion === region ? (
            <div className="notice" role="alert">
              <p>{t("曲库加载失败。")}</p>
              <button type="button" className="button" onClick={() => {
                setFailedRegion(undefined);
                setLoadAttempt((value) => value + 1);
              }}>{t("重新加载")}</button>
            </div>
          ) : (
            <div className="catalog-loading" aria-busy="true">
              <div className="filters skeleton-filters" aria-hidden="true">
                <div className="skeleton-row">
                  <span className="skeleton-block skeleton-input" />
                  <span className="skeleton-block skeleton-select" />
                  <span className="skeleton-block skeleton-select" />
                  <span className="skeleton-block skeleton-select" />
                </div>
                <div className="skeleton-levels">
                  {Array.from({ length: 12 }, (_, index) => <span key={index} className="skeleton-block skeleton-pill" />)}
                </div>
              </div>
              <div className="results-bar">
                <p role="status">{t("正在加载{region}曲库…", { region: t(regions[region]) })}</p>
              </div>
              <div className="chart-grid" aria-hidden="true">
                {Array.from({ length: 8 }, (_, index) => (
                  <div key={index} className="chart-card skeleton-card">
                    <span className="skeleton-block skeleton-check" />
                    <span className="skeleton-block skeleton-jacket" />
                    <div className="skeleton-info">
                      <span className="skeleton-block skeleton-title" />
                      <span className="skeleton-block skeleton-sub" />
                      <span className="skeleton-block skeleton-tags" />
                    </div>
                    <span className="skeleton-block skeleton-level" />
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* [GeFei / 哥飞 On-Page SEO 保留说明] 以下 home-resources 与 home-faq 区块为满足 600+ 字/词体量、
              长尾词覆盖及与 index.html / FAQPage JSON-LD 的内容一致性而保留，请勿精简或删除。 */}
          {catalog && defaultView && !canReset && <>
            <section className="home-resources" aria-labelledby="home-resources-title">
              <h2 id="home-resources-title">{copy.resources.heading}</h2>
              <div className="home-resource-grid">
                {copy.resources.items.map(({ title, text, href, label, external }) => <section key={href}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <a href={href} target={external ? "_blank" : undefined} rel={external ? "noopener" : undefined}>{label}</a>
                </section>)}
              </div>
            </section>
            <section className="home-faq" aria-labelledby="home-faq-title">
              <h2 id="home-faq-title">{copy.faq.heading}</h2>
              <div className="faq-list">
                {copy.faq.items.map(({ q, a }, index) => (
                  <details key={q} open={index === 0}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
          </>}
        </main>
      </div>
      {removedStack.length > 0 && !drawerMode && (() => {
        const latest = removedStack[removedStack.length - 1];
        const hasMeta = Boolean(latest.entry.comment.trim() || latest.entry.tags.length);
        return (
          <div className="catalog-undo-toast" role="status" aria-live="polite">
            <span>
              {t("已移除 {title}", { title: displayTitle(latest.entry.title) })}
              {hasMeta ? t("（已保留评语和标签）") : ""}
            </span>
            <button type="button" className="undo-action" onClick={undoLastCatalogRemove}>{t("撤销移除")}</button>
            <button type="button" className="undo-dismiss" aria-label={t("关闭")} onClick={() => setRemovedStack([])}>×</button>
          </div>
        );
      })()}
      <section className="collection-bar" aria-label={t("我的推荐清单")}>
        <div className="collection-bar-inner">
          <div>
            <div className="collection-summary" aria-live="polite"><span>{locale === "en" ? "My list" : t("我的推荐清单")}</span> <strong key={collection.entries.length}>{collection.entries.length}</strong></div>
            <div className="save-status">
              {!storageOk ? (
                t("无法本地保存，请导出清单")
              ) : cloud.conflict ? (
                <button type="button" className="sync-status-btn sync-warn" onClick={() => openDrawer("account")}>{t("云端冲突，点击处理")}</button>
              ) : cloud.error ? (
                <button type="button" className="sync-status-btn sync-warn" onClick={cloud.retry}>{t("同步失败，点击重试")}</button>
              ) : cloud.account && cloud.pending ? (
                <span>↻ {t("正在同步至云端…")}</span>
              ) : cloud.account ? (
                <span>☁ {t("已同步至云端")}</span>
              ) : (
                <span>✓ {t("已保存到本机")}</span>
              )}
            </div>
          </div>
          {collection.entries.length === 0 ? (
            <div className="collection-preview">
              <span className="collection-empty-hint">{t("勾选上方谱面加入清单，即可写评语并生成推荐长图")}</span>
            </div>
          ) : (
            <div className="collection-preview" aria-hidden="true">
              {collection.entries.slice(-3).map((entry) => (
                <span key={entry.key} className="preview-pill" title={displayTitle(entry.title)}>
                  <Jacket entry={entry} />
                  <span>{displayTitle(entry.title)} · {entry.difficulty}</span>
                </span>
              ))}
              {collection.entries.length > 3 && (
                <span className="collection-more">+{collection.entries.length - 3}</span>
              )}
            </div>
          )}
          <div className="collection-bar-actions">
            <button className="button" type="button" onPointerEnter={prefetchDrawer} onFocus={prefetchDrawer} onClick={() => openDrawer("entries")}><Icon name="list"/>{t("编辑清单")}</button>
            <button
              className="button primary"
              type="button"
              disabled={!collection.entries.length}
              title={collection.entries.length ? t("生成 PNG 推荐长图") : t("请先勾选至少 1 张谱面")}
              onPointerEnter={prefetchDrawer}
              onFocus={prefetchDrawer}
              onClick={() => openDrawer("poster")}
            ><Icon name="photo"/>{t("生成推荐图")}</button>
          </div>
        </div>
      </section>
      <FeedbackWidget region={region} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      {drawerMode && (
        <DrawerErrorBoundary key={drawerRetryKey} onRetry={retryDrawer} onClose={() => setDrawerMode(null)}>
          <Suspense fallback={<DrawerFallback onClose={() => setDrawerMode(null)} />}>
            <LazyDrawer entries={collection.entries} scores={collection.scores} region={region} catalog={entries}
              b50={b50Summary} nearMiss={nearMiss} onAddNearMiss={addNearMissToList} dataVersion={catalog?.dataVersion}
              cloud={cloud} mode={drawerMode} onChange={setDrawerMode} onClose={() => setDrawerMode(null)} onUpdate={updateEntry}
              onImport={(scores) => setCollection((current) => {
                const combined = mergeScores(current.scores, scores);
                return combined === current.scores ? current : { ...current, scores: combined };
              })}
              onImportBackup={(importedEntries, importedScores: Collection["scores"]) => {
                if (!importedEntries.length && !Object.keys(importedScores).length) return;
                const importedKeys = new Set(importedEntries.map(item => item.key));
                setRemovedStack(stack => stack.filter(item => !importedKeys.has(item.entry.key)));
                setCollection((current) => {
                  const currentKeys = new Set(current.entries.map((item) => item.key));
                  const fresh = importedEntries.filter((item) => !currentKeys.has(item.key));
                  const combinedScores = mergeScores(current.scores, importedScores);
                  if (!fresh.length && combinedScores === current.scores) return current;
                  return { ...current, entries: [...current.entries, ...fresh], scores: combinedScores };
                });
              }}
              lastRemoved={removedStack[removedStack.length - 1]}
              onUndoRemove={undoLastCatalogRemove}
              onRemove={removeChartWithUndo}
              onRemoveTag={(tag) => setCollection((current) => {
                if (!current.entries.some((entry) => entry.tags.includes(tag))) return current;
                const next = current.entries.map((entry) => entry.tags.includes(tag)
                  ? { ...entry, tags: entry.tags.filter((value) => value !== tag) }
                  : entry);
                return { ...current, entries: next };
              })}
              onRestoreTag={(tag, keys) => {
                const keySet = new Set(keys);
                let restored = 0;
                let skipped = 0;
                for (const entry of collection.entries) {
                  if (!keySet.has(entry.key) || entry.tags.includes(tag)) continue;
                  if (entry.tags.length >= MAX_TAGS) skipped += 1;
                  else restored += 1;
                }
                setCollection((current) => {
                  const next = current.entries.map((entry) => {
                    if (!keySet.has(entry.key) || entry.tags.includes(tag)) return entry;
                    if (entry.tags.length >= MAX_TAGS) return entry;
                    return { ...entry, tags: normalizeTags([...entry.tags, tag]) };
                  });
                  return { ...current, entries: next };
                });
                return { restored, skipped };
              }}
              onMove={(source, target) => {
                orderSnapshotRef.current = null;
                setCollection((current) => moveChart(current, source, target));
              }}
              onMoveToIndex={(key, index) => {
                orderSnapshotRef.current = null;
                setCollection((current) => moveChartToIndex(current, key, index));
              }} />
          </Suspense>
        </DrawerErrorBoundary>
      )}
    </>
  );
}
