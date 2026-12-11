import { useEffect, useMemo, useState } from "react";
import { trackEvent } from "./analytics";
import { regions } from "./catalog";
import type { Region } from "./catalog";
import { downloadFile } from "./collection";
import type { Collection, CollectionEntry } from "./collection";
import { t } from "./i18n";
import { createPoster } from "./poster";
import type { PosterImage } from "./poster";
import { siteName } from "./site";

interface Preview extends PosterImage { url: string }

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

export function PosterPanel({ entries, preferredRegion, accountName, scores }: {
  entries: CollectionEntry[];
  preferredRegion: Region;
  accountName?: string;
  scores: Collection["scores"];
}) {
  const groups = useMemo(() => (["cn", "jp"] as const).flatMap((region) => {
    const group = entries.filter((entry) => entry.region === region);
    return group.length ? [{ region, entries: group }] : [];
  }), [entries]);
  const hasAnyScore = useMemo(() => entries.some((entry) => Boolean(scores[entry.key])), [entries, scores]);
  const [active, setActive] = useState<Region>(preferredRegion);
  const [previews, setPreviews] = useState<Partial<Record<Region, Preview>>>({});
  const [failed, setFailed] = useState<Region[]>([]);
  const [previewHidden, setPreviewHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [includeScores, setIncludeScores] = useState(true);
  const [groupByLevel, setGroupByLevel] = useState(false);
  const defaultTitle = accountName
    ? t("{name} 推荐你吃这些歌！", { name: accountName })
    : t("推荐你吃这些歌！");
  const [customTitle, setCustomTitle] = useState<string | null>(readPosterTitle);
  const effectiveTitle = (customTitle ?? "").trim() || defaultTitle;
  const [debouncedTitle, setDebouncedTitle] = useState(effectiveTitle);
  const region = groups.some((group) => group.region === active) ? active : groups[0]?.region;
  const poster = region && previews[region];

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

  useEffect(() => {
    const controller = new AbortController();
    const urls: string[] = [];
    setPreviews({});
    setFailed([]);
    setPreviewHidden(false);
    for (const group of groups) {
      void createPoster(group.region, group.entries, controller.signal, {
        title: debouncedTitle,
        scores: includeScores ? scores : undefined,
        groupByLevel,
      }).then((poster) => {
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(poster.file);
        urls.push(url);
        setPreviews((current) => ({ ...current, [poster.region]: { ...poster, url } }));
      }).catch(() => {
        if (!controller.signal.aborted) setFailed((current) => [...current, group.region]);
      });
    }
    return () => { controller.abort(); urls.forEach(URL.revokeObjectURL); };
  }, [groups, debouncedTitle, includeScores, groupByLevel, scores]);

  async function copyImage() {
    if (!poster || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          trackEvent("poster_copy", { region: poster.region, count: groups.find((g) => g.region === poster.region)?.entries.length ?? 0, group_by_level: groupByLevel, include_scores: includeScores });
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
          trackEvent("poster_share", { region: poster.region, count: groups.find((g) => g.region === poster.region)?.entries.length ?? 0, method: "web_share", group_by_level: groupByLevel, include_scores: includeScores });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return;
        }
      }
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          trackEvent("poster_share", { region: poster.region, count: groups.find((g) => g.region === poster.region)?.entries.length ?? 0, method: "clipboard", group_by_level: groupByLevel, include_scores: includeScores });
          setNotice(t("图片已复制，粘贴到聊天窗口即可发送。"));
          return;
        } catch {
          // Some browsers restrict image clipboard writes even when the API exists.
        }
      }
      downloadFile(poster.file, poster.file.name);
      trackEvent("poster_share", { region: poster.region, count: groups.find((g) => g.region === poster.region)?.entries.length ?? 0, method: "download", group_by_level: groupByLevel, include_scores: includeScores });
      setNotice(t("已下载 PNG，可将图片发给朋友。"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="task-panel poster-panel">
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
      </div>
      {groups.length > 1 && <div className="task-actions" aria-label={t("区服")}>
        {groups.map((group) => <button type="button" className="button poster-region" key={group.region}
          aria-pressed={region === group.region} onClick={() => {
            setActive(group.region); setNotice(""); setPreviewHidden(false);
          }}>{t(regions[group.region])}</button>)}
      </div>}
      <div className="task-actions">
        <button type="button" className="button primary" disabled={!poster}
          onClick={() => {
            if (!poster) return;
            downloadFile(poster.file, poster.file.name);
            trackEvent("poster_download", { region: poster.region, count: groups.find((g) => g.region === poster.region)?.entries.length ?? 0, group_by_level: groupByLevel, include_scores: includeScores });
          }}>{t("下载图片")}</button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void copyImage()}>{t("复制图片")}</button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void share()}>{t("分享图片")}</button>
      </div>
      {(!poster || notice) && <p role="status">{notice || (region && failed.includes(region) ? t("图片生成失败，请返回清单后重试。") : t("正在生成推荐图…"))}</p>}
      {poster && (previewHidden
        ? <p role="status">{t("这张长图可下载后查看原图。")}</p>
        : <a className="poster-original" href={poster.url} target="_blank" rel="noreferrer" aria-label={t("查看推荐图原图")}>
          <img key={poster.url} src={poster.url} alt={t("推荐清单导出预览")} className="poster-preview"
            width={poster.width} height={poster.height} onError={() => setPreviewHidden(true)} />
        </a>)}
    </div>
  );
}
