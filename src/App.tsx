import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { trackEvent } from "./analytics";
import { catalogEntries, difficulties, displayTitle, levelRank, loadCatalog, normalizeQuery, regions, sortCharts, statuses, types } from "./catalog";
import type { Catalog, ChartEntry, ChartType, Region, SortMode } from "./catalog";
import { mergeScores, moveChart, removeChart, toggleChart } from "./collection";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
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
import { chartRating } from "./rating";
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
const emptyFilters = { playlist: "" as PlaylistId | "", song: "", query: "", version: "", difficulty: "", type: "", levels: [] as string[], includeInactive: false, sort: "" as SortMode | "" };

function initialFilters(): typeof emptyFilters {
  const params = new URLSearchParams(location.search);
  const type = params.get("type");
  const difficulty = params.get("difficulty");
  const playlist = playlistIds.find((id) => id === params.get("playlist"));
  return {
    ...emptyFilters,
    playlist: playlist ?? "",
    song: playlist ? params.get("song") ?? "" : "",
    query: params.get("q")?.slice(0, 160) ?? "",
    levels: params.get("level") === "13+" ? ["13+"] : [],
    type: type === "dx" || type === "standard" ? type : "",
    difficulty: difficulties.find((value) => value === difficulty) ?? "",
  };
}

function ChartCard({ entry, checked, score, onToggle }: {
  entry: ChartEntry;
  checked: boolean;
  score?: ScoreSnapshot;
  onToggle: () => void;
}) {
  const title = displayTitle(entry.title);
  const rating = score ? chartRating(entry.constant, score.achievement) : null;
  return (
    <article className="chart-card" data-difficulty={entry.difficultyIndex ?? "party"} data-selected={checked}
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest("label, input, button, a")) onToggle();
      }}>
      <label className="chart-select">
        <input type="checkbox" checked={checked} onChange={onToggle}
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
          {entry.status !== "active" && <span className="chart-status">{t(statuses[entry.status])}</span>}

        </div>
      </div>
      <div className="chart-level">
        <strong title={t("显示等级")}>{entry.level ?? "—"}</strong>
        <span title={t("谱面定数")}>{entry.constant?.toFixed(1) ?? "—"}</span>
        {score && (
          <span className="imported-score" title={rating !== null ? t("导入的个人达成率 · Rating {rating}", { rating }) : t("导入的个人达成率")}>
            {score.achievement.toFixed(4)}%{rating !== null ? ` · ${rating}` : ""}
          </span>
        )}
      </div>
    </article>
  );
}

export function App() {
  const [region, setRegion] = useState<Region>("cn");
  const [catalogs, setCatalogs] = useState<Partial<Record<Region, Catalog>>>({});
  const [failedRegion, setFailedRegion] = useState<Region>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [genre, setGenre] = useState(allGenres);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const cloud = useCloudCollection();
  const { collection, setCollection, storageOk } = cloud;
  const [drawerMode, setDrawerMode] = useState<DrawerMode | null>(
    () => new URLSearchParams(location.search).get("panel") === "import" ? "import" : null,
  );
  const [LazyDrawer, setLazyDrawer] = useState(createLazyDrawer);
  const [drawerRetryKey, setDrawerRetryKey] = useState(0);
  function retryDrawer() {
    setLazyDrawer(() => createLazyDrawer());
    setDrawerRetryKey((value) => value + 1);
  }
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
  const [exampleOpen, setExampleOpen] = useState(false);
  const [qqCopied, setQqCopied] = useState(false);
  const firstSelectTracked = useRef(false);
  const catalog = catalogs[region];
  const copy = homeCopy(locale);

  useEffect(() => {
    if (catalog) return;
    const controller = new AbortController();
    loadCatalog(region, controller.signal)
      .then((result) => setCatalogs((loaded) => ({ ...loaded, [region]: result })))
      .catch(() => { if (!controller.signal.aborted) setFailedRegion(region); });
    return () => controller.abort();
  }, [region, catalog, loadAttempt]);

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

  const hasRegionScores = useMemo(() => entries.some((entry) => Boolean(collection.scores[entry.key])), [entries, collection.scores]);
  const scoreSortDisabled = !hasRegionScores;
  const scoreSortSuffix = hasRegionScores ? "" : t("（需先导入成绩）");
  const versionOrder = useMemo(() => new Map((catalog?.versions ?? []).map((version, index) => [version, index])), [catalog]);
  const defaultSort: SortMode = filters.playlist ? "playlist" : "level-desc";
  const effectiveSort: SortMode = (
    ((filters.sort === "rating-desc" || filters.sort === "score-desc" || filters.sort === "score-asc") && !hasRegionScores)
    || (filters.sort === "playlist" && !filters.playlist)
    || !filters.sort
  ) ? defaultSort : filters.sort;

  const activeSelection = genre === selectedGenre ? selectedKeys : null;
  const filtered = useMemo(() => {
    const query = normalizeQuery(filters.query);
    const order = filters.playlist ? playlistOrder.get(filters.playlist) : undefined;
    const results = entries.filter((entry) => (
      (filters.includeInactive || entry.status === "active")
      && (!order || order.has(entry.key))
      && (!filters.song || entry.songId === filters.song)
      && (genre === allGenres || (genre === selectedGenre ? activeSelection?.has(entry.key) : entry.genre === genre))
      && (!query || entry.searchText.includes(query))
      && (!filters.version || entry.version === filters.version)
      && (!filters.difficulty || entry.difficulty === filters.difficulty)
      && (!filters.type || entry.type === filters.type)
      && (!filters.levels.length || (entry.level !== null && filters.levels.includes(entry.level)))
    ));
    return sortCharts(results, effectiveSort, {
      playlistOrder: order,
      scores: collection.scores,
      versionOrder,
    });
  }, [entries, filters, genre, activeSelection, effectiveSort, collection.scores, versionOrder]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const start = (currentPage - 1) * pageSize;
  const listed = filtered.slice(start, start + pageSize);
  const defaultView = genre === allGenres && !filters.playlist;
  const heading = genre === allGenres
    ? filters.playlist ? playlistTitle(filters.playlist, locale) : copy.heading
    : genre === selectedGenre ? t("已选谱面") : genre;
  const canReset = genre !== allGenres || filters.includeInactive || filters.query || filters.levels.length
    || filters.type || filters.difficulty || filters.version || filters.playlist || filters.song || Boolean(filters.sort);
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
    setExpanded(false);
    setFailedRegion(undefined);
    setFilters({ ...emptyFilters, query: filters.query });
    selectGenre(allGenres);
  }

  function openDrawer(mode: DrawerMode) {
    setDrawerMode(mode);
    if (mode === "poster") trackEvent("poster_open", { region, count: collection.entries.length });
    else if (mode === "import") trackEvent("score_import_open", { region });
    else if (mode === "account") trackEvent("account_panel_open");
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
    setCollection((current) => ({
      ...current,
      entries: current.entries.map((entry) => entry.key === key ? { ...entry, ...update } : entry),
    }));
  }

  const utilities = <>
      <nav className="language-switch" aria-label={t("语言")}>
        {localeOrder.map((code) => (
          <a key={code} href={localePath(code)} aria-current={locale === code ? "page" : undefined}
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
  </>;
  const feedback = <button type="button" className="feedback-link" onClick={() => {
    setFeedbackOpen(true);
    trackEvent("feedback_open", { region });
  }}>{t("意见反馈")}</button>;
  const extraCount = Number(!!filters.version) + Number(!!filters.type) + Number(filters.includeInactive);
  const quickLevels = ["12", "12+", "13", "13+", "14", "14+", "15"];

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
            {feedback}
          </div>
        </aside>
        <main className="content">
          <div className={`page-heading catalog-hero${defaultView ? "" : " condensed"}`}>
            <div className="hero-copy">
              <span className="region-label"><Icon name="note" size={14}/>{t("{region}曲库", { region: t(regions[region]) })}</span>
              {/* SEO: 与 index.html 静态首屏 <h1>（copy.heading）保持一致，避免水合后主标题被截断 */}
              <h1>{defaultView ? copy.heading : heading}</h1>
              {defaultView && !returning && <p className="hero-hint">{t("选谱、写推荐理由，一键生成推荐图。")}</p>}
            </div>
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
                </div>
                <div className="levels">
                  <span>{t("等级")}</span>
                  <div className="level-options" aria-label={t("等级多选")}>
                    {metadata.levels.map((level) => {
                      const selected = filters.levels.includes(level);
                      return (
                        <button key={level} type="button" className="level-button" data-quick={quickLevels.includes(level) || selected} aria-pressed={selected}
                          onClick={() => updateFilters({
                            levels: selected ? filters.levels.filter((value) => value !== level) : [...filters.levels, level],
                          })}>{level}</button>
                      );
                    })}
                  </div>
                </div>
                <div className="filter-bottom">
                  <label className="status-filter extra-filter">
                    <input type="checkbox" checked={filters.includeInactive}
                      onChange={(event) => updateFilters({ includeInactive: event.target.checked })} />
                    {t("显示历史、下架、停用与未配信谱面")}
                  </label>
                  {scoreSortDisabled && <button className="text-button import-shortcut" onClick={() => openDrawer("import")}>
                    <Icon name="upload" size={14}/>{t("导入成绩，解锁排序")}
                  </button>}
                  {canReset ? (
                    <button type="button" className="text-button" onClick={() => {
                      updateFilters(emptyFilters);
                      selectGenre(allGenres);
                    }}>{t("清空筛选")}</button>
                  ) : null}
                </div>
              </section>
              <div className="results-bar">
                <p aria-live="polite">
                  {t("共 {count} 张谱面", { count: number.format(filtered.length) })}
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
              {!returning && collection.entries.length === 0 && (
                <p className="mobile-first-hint">{t("点击卡片或勾选框加入下方清单")}</p>
              )}
              {listed.length ? (
                <div className="chart-grid" key={region}>
                  {listed.map((entry) => <ChartCard key={entry.key} entry={entry} checked={selectedKeys.has(entry.key)} score={collection.scores[entry.key]}
                    onToggle={() => {
                      if (!firstSelectTracked.current && !selectedKeys.has(entry.key)) {
                        firstSelectTracked.current = true;
                        try { localStorage.setItem("maieat.picked", "1"); } catch { /* Optional hint. */ }
                        trackEvent("chart_first_select", { region });
                      }
                      setCollection((current) => toggleChart(current, entry, !selectedKeys.has(entry.key)));
                    }} />)}
                </div>
              ) : <p className="notice">{t("没有符合条件的谱面。")}</p>}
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
      <section className="collection-bar" aria-label={t("我的推荐清单")}>
        <div className="collection-bar-inner">
          <div>
            <div className="collection-summary" aria-live="polite"><span>{locale === "en" ? "My list" : t("我的推荐清单")}</span> <strong key={collection.entries.length}>{collection.entries.length}</strong></div>
            <div className="save-status">{storageOk ? t("已保存在此浏览器") : t("无法本地保存，请导出清单")}</div>
          </div>
          {collection.entries.length === 0 ? (
            <div className="collection-preview">
              <span className="collection-empty-hint">{t("勾选上方谱面加入清单，即可写评语并生成推荐长图")}</span>
            </div>
          ) : (
            <div className="collection-preview" aria-hidden="true">
              {collection.entries.slice(0, 3).map((entry) => (
                <span key={entry.key} title={displayTitle(entry.title)}>{displayTitle(entry.title)} · {entry.difficulty}</span>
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
              cloud={cloud} mode={drawerMode} onChange={setDrawerMode} onClose={() => setDrawerMode(null)} onUpdate={updateEntry}
              onImport={(scores) => setCollection((current) => {
                const combined = mergeScores(current.scores, scores);
                return combined === current.scores ? current : { ...current, scores: combined };
              })}
              onRestore={(entry, index, manualOrder) => setCollection(current => {
                if (current.entries.some(item => item.key === entry.key)) return current;
                const entries = [...current.entries];
                entries.splice(index, 0, entry);
                return { ...current, entries, manualOrder: current.manualOrder || manualOrder };
              })}
              onRemove={(key) => setCollection((current) => removeChart(current, key))}
              onRemoveTag={(tag) => setCollection((current) => {
                if (!current.entries.some((entry) => entry.tags.includes(tag))) return current;
                const entries = current.entries.map((entry) => entry.tags.includes(tag)
                  ? { ...entry, tags: entry.tags.filter((value) => value !== tag) }
                  : entry);
                return { ...current, entries };
              })}
              onMove={(source, target) => setCollection((current) => moveChart(current, source, target))} />
          </Suspense>
        </DrawerErrorBoundary>
      )}
    </>
  );
}
