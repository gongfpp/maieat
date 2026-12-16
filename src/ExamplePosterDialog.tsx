import { useEffect, useMemo, useRef, useState } from "react";
import { displayTitle } from "./catalog";
import type { ChartEntry, Region } from "./catalog";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
import { Icon } from "./Icon";
import { Jacket } from "./Jacket";
import { locale, localeMeta, t } from "./i18n";
import type { PosterImage } from "./poster";
import { siteUrl } from "./site";

interface SampleSpec {
  songId: string;
  type: ChartEntry["type"];
  difficultyIndex: number;
  comment: string;
  tags: string[];
}

const cnSampleSpecs: SampleSpec[] = [
  { songId: "1022", type: "dx", difficultyIndex: 3, comment: "快速点按手感很顺，适合当 13+ 吃分首选", tags: ["点按", "好推分"] },
  { songId: "1490", type: "dx", difficultyIndex: 3, comment: "中段节奏听熟后很稳，注意切回触摸那拍", tags: ["跳拍", "稳鸟"] },
  { songId: "1527", type: "dx", difficultyIndex: 3, comment: "理清滑条手序之后非常好推分", tags: ["滑条", "好推分"] },
  { songId: "446", type: "standard", difficultyIndex: 3, comment: "后半段持续配置看体力，打得动就是纯吃分", tags: ["体力", "爽谱"] },
];

function toCollectionEntry(chart: ChartEntry, comment: string, tags: string[]): CollectionEntry {
  return {
    key: chart.key,
    region: chart.region,
    songId: chart.songId,
    title: chart.title,
    artist: chart.artist,
    genre: chart.genre,
    jacket: chart.jacket,
    type: chart.type,
    difficultyIndex: chart.difficultyIndex,
    difficulty: chart.difficulty,
    status: chart.status,
    level: chart.level,
    constant: chart.constant,
    version: chart.version,
    comment,
    tags,
  };
}

function buildSampleEntries(region: Region, catalog: ChartEntry[]): CollectionEntry[] {
  if (region === "cn") {
    const matched = cnSampleSpecs.flatMap((spec) => {
      const chart = catalog.find(
        (entry) => entry.songId === spec.songId && entry.type === spec.type && entry.difficultyIndex === spec.difficultyIndex,
      );
      return chart ? [toCollectionEntry(chart, t(spec.comment), spec.tags.map((tag) => t(tag)))] : [];
    });
    if (matched.length === cnSampleSpecs.length) return matched;
  }

  const fallbackTags = [
    [t("点按"), t("好推分")],
    [t("滑条"), t("稳鸟")],
    [t("交互"), t("好推分")],
    [t("体力"), t("爽谱")],
  ];
  const picks = catalog.filter((entry) => entry.status === "active" && entry.difficultyIndex === 3 && entry.constant !== null && entry.constant <= 14.0).slice(0, 4);
  const list = picks.length ? picks : catalog.filter((entry) => entry.status === "active").slice(0, 4);
  return list.map((chart, index) => toCollectionEntry(
    chart,
    t("推荐配置清晰，顺手的话很适合放进吃分清单"),
    fallbackTags[index % fallbackTags.length],
  ));
}

export function ExamplePosterDialog({ region, catalog, open, onOpen, onClose }: {
  region: Region;
  catalog: ChartEntry[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sampleEntries = useMemo(() => buildSampleEntries(region, catalog), [region, catalog]);
  const sampleScores = useMemo<Record<string, ScoreSnapshot>>(() => {
    const result: Record<string, ScoreSnapshot> = {};
    if (sampleEntries[0]) result[sampleEntries[0].key] = { source: "generic", achievement: 100.6824 };
    if (sampleEntries[1]) result[sampleEntries[1].key] = { source: "generic", achievement: 100.1450 };
    return result;
  }, [sampleEntries]);
  const [preview, setPreview] = useState<(PosterImage & { url: string }) | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, [open]);

  useEffect(() => {
    if (!open || !sampleEntries.length) {
      setPreview(null);
      return;
    }
    const controller = new AbortController();
    let objectUrl = "";
    setPreview(null);
    setFailed(false);
    void import("./poster")
      .then(({ createPoster }) => createPoster(region, sampleEntries, controller.signal, {
        title: t("推荐你吃这些歌！"),
        scores: sampleScores,
        qrUrl: new URL(`${localeMeta[locale].homePath}?playlist=eat13plus`, siteUrl).href,
      }))
      .then((poster) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(poster.file);
        setPreview({ ...poster, url: objectUrl });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [region, sampleEntries, sampleScores, open]);

  const previewItems = sampleEntries.slice(0, 2);

  return (
    <>
    <button
      type="button"
      className="example-trigger"
      disabled={!catalog.length}
      onClick={onOpen}
      aria-label={`${t("看成品示例")} · ${t("推荐你吃这些歌！")}`}
    >
      <span className="example-label-compact">
        <Icon name="photo" size={14}/>{t("看成品示例")}<Icon name="arrow" size={13}/>
      </span>
      <span className="hero-poster-card" aria-hidden="true">
        <span className="hero-poster-head">
          <span className="hero-poster-brand">
            <span className="hero-poster-check">✓</span>
            <span className="hero-poster-title">{t("推荐你吃这些歌！")}</span>
          </span>
          <span className="hero-poster-cta">
            <span>{t("点击看完整示例")}</span>
            <Icon name="arrow" size={12}/>
          </span>
        </span>
        <span className="hero-poster-grid">
          {previewItems.length > 0 ? previewItems.map((entry, idx) => {
            const title = displayTitle(entry.title);
            const score = sampleScores[entry.key];
            return (
              <span key={entry.key} className="hero-poster-item" data-difficulty={entry.difficultyIndex ?? "party"}>
                <span className="hero-poster-top">
                  <Jacket entry={entry} />
                  <span className="hero-poster-meta">
                    <span className="hero-poster-song">{title}</span>
                    <span className="hero-poster-badges">
                      <span className="hero-poster-diff">{entry.difficulty}</span>
                      {entry.constant !== null && (
                        <span className="hero-poster-const">{entry.constant.toFixed(1)}</span>
                      )}
                      {score && idx === 0 && (
                        <span className="hero-poster-score">{score.achievement.toFixed(2)}% SSS+</span>
                      )}
                    </span>
                  </span>
                </span>
                <span className="hero-poster-note">
                  <span className="hero-poster-comment">{entry.comment}</span>
                  {entry.tags.length > 0 && (
                    <span className="hero-poster-tags">
                      {entry.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className="hero-poster-tag">#{tag}</span>
                      ))}
                    </span>
                  )}
                </span>
              </span>
            );
          }) : (
            <>
              <span className="hero-poster-item hero-poster-skeleton" />
              <span className="hero-poster-item hero-poster-skeleton" />
            </>
          )}
        </span>
      </span>
    </button>
    {open && <dialog
      ref={dialog}
      className="modal-dialog example-dialog"
      aria-labelledby="example-poster-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="modal-body">
        <header className="modal-header">
          <h2 id="example-poster-title">{t("推荐图成品示例")}</h2>
          <button type="button" className="button" onClick={onClose}>{t("关闭")}</button>
        </header>
        <div className="modal-content">
          <p className="modal-lead">
            {t("在曲库勾选谱面、写完推荐理由和标签后，点底部「生成推荐图」就会自动排版成这样的 PNG 长图。")}
          </p>
          {preview ? (
            <a className="poster-original" href={preview.url} target="_blank" rel="noreferrer" aria-label={t("查看推荐图原图")}>
              <img
                src={preview.url}
                alt={t("推荐清单导出预览")}
                className="poster-preview"
                width={preview.width}
                height={preview.height}
              />
            </a>
          ) : (
            <p className="notice" role="status">
              {failed ? t("图片生成失败，请返回清单后重试。") : t("正在生成推荐图…")}
            </p>
          )}
        </div>
        <footer className="modal-footer">
          <button type="button" className="button primary" onClick={onClose}>{t("开始勾选谱面")}</button>
        </footer>
      </section>
    </dialog>}
    </>
  );
}
