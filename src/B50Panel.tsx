import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { PosterViewer } from "./PosterViewer";
import { trackEvent } from "./analytics";
import type { B50Summary, NearMissChart } from "./b50";
import type { B50PosterTheme } from "./b50Poster";
import { regions } from "./catalog";
import type { Region } from "./catalog";
import { downloadFile } from "./collection";
import { t } from "./i18n";
import type { PosterImage } from "./poster";
import { siteName } from "./site";

interface Preview extends PosterImage { url: string; request: object }

const nameStorageKey = "maieat.b50.name.v1";
const themeStorageKey = "maieat.b50.theme.v1";

function readStoredName(): string {
  try { return localStorage.getItem(nameStorageKey) ?? ""; } catch { return ""; }
}

function readStoredTheme(): B50PosterTheme {
  try { return localStorage.getItem(themeStorageKey) === "vinyl" ? "vinyl" : "matcha"; } catch { return "matcha"; }
}

export function B50Panel({ region, summary, nearMiss, dataVersion, accountName, onOpenImport, onAddNearMiss }: {
  region: Region;
  summary: B50Summary;
  nearMiss: NearMissChart[];
  dataVersion?: string;
  accountName?: string;
  onOpenImport: () => void;
  onAddNearMiss?: () => void;
}) {
  const hasScores = summary.b35.length > 0 || summary.b15.length > 0;
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [previewHidden, setPreviewHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customName, setCustomName] = useState<string>(readStoredName);
  const [theme, setTheme] = useState<B50PosterTheme>(readStoredTheme);
  const effectiveName = customName.trim() || accountName || "";
  const [debouncedName, setDebouncedName] = useState(effectiveName);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (effectiveName === debouncedName) return;
    const timer = window.setTimeout(() => setDebouncedName(effectiveName), 250);
    return () => window.clearTimeout(timer);
  }, [effectiveName, debouncedName]);

  const request = useMemo(
    () => ({ region, summary, dataVersion, debouncedName, theme }),
    [region, summary, dataVersion, debouncedName, theme],
  );
  const poster = preview?.request === request && debouncedName === effectiveName ? preview : undefined;

  useEffect(() => {
    if (!downloaded) return;
    const timer = window.setTimeout(() => setDownloaded(false), 1800);
    return () => window.clearTimeout(timer);
  }, [downloaded]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  useEffect(() => {
    if (!hasScores) return;
    const controller = new AbortController();
    setNotice("");
    setCopied(false);
    setFailed(false);
    setPreviewHidden(false);
    void import("./b50Poster")
      .then(({ createB50Poster }) => createB50Poster(region, summary, controller.signal, {
        playerName: debouncedName || undefined,
        dataVersion,
        theme,
      }))
      .then((image) => {
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(image.file);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setPreview({ ...image, url, request });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [hasScores, request]);

  function updateName(value: string) {
    setCustomName(value);
    try { localStorage.setItem(nameStorageKey, value); } catch { /* ignore */ }
  }

  function updateTheme(next: B50PosterTheme) {
    setTheme(next);
    try { localStorage.setItem(themeStorageKey, next); } catch { /* ignore */ }
  }

  async function copyImage() {
    if (!poster || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          setCopied(true);
          trackEvent("b50_poster_copy", { region, total: summary.total, theme });
          setNotice(t("图片已复制，粘贴到聊天窗口即可发送。"));
          return;
        } catch {
          // Clipboard image write blocked by browser policy.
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
          await navigator.share({ title: `${siteName} B50`, files });
          trackEvent("b50_poster_share", { region, total: summary.total, theme, method: "web_share" });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return;
        }
      }
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": poster.file })]);
          setNotice(t("图片已复制，粘贴到聊天窗口即可发送。"));
          return;
        } catch {
          // Fall back to download.
        }
      }
      downloadFile(poster.file, poster.file.name);
      setNotice(t("已下载 PNG，可将图片发给朋友。"));
    } finally {
      setBusy(false);
    }
  }

  if (!hasScores) {
    return (
      <div className="task-panel b50-panel">
        <div className="notice empty-state">
          <img className="empty-mascot" src={`${import.meta.env.BASE_URL}mascot/cheer.webp`} width="84" height="84" alt="" aria-hidden="true" />
          <p>{t("导入落雪或水鱼成绩后，即可自动计算 2027 预估 B50（含 AP+1 与双版本 B15）并生成成绩海报。")}</p>
          <button type="button" className="button primary" onClick={onOpenImport}>
            <Icon name="upload" size={15} />{t("去导入成绩")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="task-panel poster-panel b50-panel">
      <div className="b50-stats-grid">
        <div className="b50-stat-card primary">
          <span>{t("2027 预估 Rating")}</span>
          <strong>{summary.total}</strong>
          <small>{t(regions[region])}{dataVersion ? ` · ${dataVersion}` : ""}</small>
        </div>
        <div className="b50-stat-card">
          <span>Best 35</span>
          <strong>{summary.b35Total}</strong>
          <small>{summary.b35Floor !== null ? t("地板 {rt}", { rt: summary.b35Floor }) : `${summary.b35.length}/35`}</small>
        </div>
        <div className="b50-stat-card">
          <span>Best 15</span>
          <strong>{summary.b15Total}</strong>
          <small>{summary.b15Floor !== null ? t("地板 {rt}", { rt: summary.b15Floor }) : `${summary.b15.length}/15`}</small>
        </div>
        <div className="b50-stat-card">
          <span>AP+1 / SSS+</span>
          <strong>{summary.apCount} / {summary.sssPlusCount}</strong>
          <small>{summary.b15Versions.join(" + ") || "—"}</small>
        </div>
      </div>

      <div className="b50-controls">
        <label className="b50-name-field">
          <span>{t("玩家昵称（选填）")}</span>
          <input
            type="text"
            maxLength={24}
            value={customName}
            placeholder={accountName || t("默认显示 2027 预估成绩卡")}
            onChange={(event) => updateName(event.target.value)}
          />
        </label>
        <div className="b50-theme-switch" role="group" aria-label={t("海报风格")}>
          <button type="button" className="button" aria-pressed={theme === "matcha"} onClick={() => updateTheme("matcha")}>
            {t("清新抹茶")}
          </button>
          <button type="button" className="button" aria-pressed={theme === "vinyl"} onClick={() => updateTheme("vinyl")}>
            {t("黑胶暗夜")}
          </button>
        </div>
      </div>

      {nearMiss.length > 0 && onAddNearMiss && (
        <div className="b50-nearmiss-bar">
          <span>{t("发现 {count} 首临门一脚谱面（差一点 SSS+ 或 AP+1）", { count: nearMiss.length })}</span>
          <button type="button" className="button" onClick={onAddNearMiss}>
            {t("一键加入练曲清单")}
          </button>
        </div>
      )}

      <div className="task-actions export-actions">
        <button
          type="button"
          className="button primary"
          data-downloaded={downloaded}
          disabled={!poster || busy}
          onClick={() => {
            if (!poster) return;
            downloadFile(poster.file, poster.file.name);
            setDownloaded(true);
            trackEvent("b50_poster_download", { region, total: summary.total, theme });
          }}
        >
          <Icon name={downloaded ? "check" : "download"} />
          <span aria-live="polite">{downloaded ? t("已开始下载") : t("下载 B50 海报")}</span>
        </button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void copyImage()}>
          <Icon name={copied ? "check" : "copy"} />{copied ? t("已复制") : t("复制图片")}
        </button>
        <button type="button" className="button" disabled={!poster || busy} onClick={() => void share()}>
          <Icon name="share" />{t("分享图片")}
        </button>
      </div>

      {(!poster || notice) && (
        <p role="status">
          {notice || (failed ? t("B50 海报生成失败，请重试。") : t("正在生成 B50 海报…"))}
        </p>
      )}

      {preview && (previewHidden
        ? <p role="status">{t("这张长图可下载后查看原图。")}</p>
        : <PosterViewer key={preview.url} image={preview} pending={!poster} onError={() => setPreviewHidden(true)} />)}
    </div>
  );
}
