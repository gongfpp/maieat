import { useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { trackEvent } from "./analytics";
import { displayTitle, regions, types } from "./catalog";
import type { ChartEntry, Region } from "./catalog";
import { locale, localeMeta, t } from "./i18n";
import { fcLabel, fcRank } from "./rating";
import { matchScores, sourceLabels } from "./scoreImport";
import type { ScoreMatch, ScoreSource } from "./scoreImport";
import type { Collection, ScoreSnapshot } from "./collection";
import type { useCloudCollection } from "./useCloudCollection";

const labels = { exact: t("精确匹配"), fuzzy: t("待确认"), unmatched: t("未匹配") };
const batch = 30;
const maxBytes = 6 * 1024 * 1024;

export function ScoreImportPanel({ region, entries, scores, cloud, onImport, onOpenB50 }: {
  region: Region;
  entries: ChartEntry[];
  scores: Collection["scores"];
  cloud: ReturnType<typeof useCloudCollection>;
  onImport: (scores: Record<string, ScoreSnapshot>) => void;
  onOpenB50?: () => void;
}) {
  const [source, setSource] = useState<ScoreSource>(region === "cn" ? "lxns" : "generic");
  const [content, setContent] = useState("");
  const [matches, setMatches] = useState<ScoreMatch[]>([]);
  const [approved, setApproved] = useState<Set<number>>(new Set());
  const [limit, setLimit] = useState(batch);
  const [feedback, setFeedback] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const fileVersion = useRef(0);
  const savedCount = useMemo(() => entries.reduce((count, entry) => count + Number(Boolean(scores[entry.key])), 0), [entries, scores]);
  let syncStatus = t("成绩保存在此浏览器。登录后可同步。");
  if (cloud.checkingSession) syncStatus = t("正在检查登录状态…");
  else if (cloud.sessionUnavailable) syncStatus = t("暂时无法连接云端。");
  else if (cloud.account) {
    if (cloud.conflict) syncStatus = t("请在「账号与同步」处理清单冲突。");
    else if (cloud.error) syncStatus = cloud.error;
    else syncStatus = t(cloud.pending ? "云端同步中…" : "已与云端同步。");
  }
  const counts = { exact: 0, fuzzy: 0, unmatched: 0 };
  for (const match of matches) counts[match.status] += 1;

  function clearPreview() {
    setMatches([]);
    setApproved(new Set());
    setFeedback("");
  }

  function cancelFileRead() {
    fileVersion.current += 1;
    setReading(false);
  }

  function updateContent(value: string) {
    cancelFileRead();
    setFileName("");
    setContent(value);
    clearPreview();
  }

  async function loadFile(file: File) {
    const version = ++fileVersion.current;
    setFileName(file.name);
    clearPreview();
    setContent("");
    if (file.size > maxBytes) {
      setReading(false);
      setFeedback(t("成绩文件须小于 6 MB。"));
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      if (fileVersion.current === version) setContent(text);
    } catch {
      if (fileVersion.current === version) setFeedback(t("无法读取成绩文件。"));
    } finally {
      if (fileVersion.current === version) setReading(false);
    }
  }

  function preview() {
    clearPreview();
    try {
      if (new Blob([content]).size > maxBytes) throw new Error(t("成绩文件须小于 6 MB。"));
      const result = matchScores(content, source, region, entries);
      setMatches(result);
      setLimit(batch);
      setApproved(new Set(result.flatMap((row, index) => row.status === "exact" ? [index] : [])));
    } catch (error) {
      setFeedback((error as Error).message);
    }
  }

  function confirm() {
    if (!matches.length || !approved.size) return;
    const isBetter = (next: ScoreSnapshot, prev?: ScoreSnapshot) =>
      !prev || next.achievement > prev.achievement || (next.achievement === prev.achievement && fcRank(next.fc) > fcRank(prev.fc));
    const best: Record<string, ScoreSnapshot> = {};
    for (const index of approved) {
      const { chart, score } = matches[index];
      if (chart && score && isBetter(score, best[chart.key])) best[chart.key] = score;
    }
    let added = 0, improved = 0, unchanged = 0;
    for (const [key, score] of Object.entries(best)) {
      if (!scores[key]) added++;
      else if (isBetter(score, scores[key])) improved++;
      else unchanged++;
    }
    if (added + improved) onImport(best);
    trackEvent("score_import_confirm", { source, region, count: added + improved, added, improved, unchanged });
    clearPreview();
    setFeedback(t("新增 {added} 张，刷新最高成绩 {improved} 张，保留原成绩 {unchanged} 张。", { added, improved, unchanged }));
  }

  return (
    <div className="task-panel import-panel">
      <div className="import-overview">
        <div className="import-overview-head">
          <a href={localeMeta[locale].importGuidePath} target="_blank" rel="noopener">{t("落雪成绩导入指南")} <span aria-hidden="true">↗</span></a>
          {savedCount > 0 && onOpenB50 && (
            <button type="button" className="button primary b50-inline-cta" onClick={onOpenB50}>
              <Icon name="photo" size={14} />{t("查看 B50 海报")}
            </button>
          )}
        </div>
        <p role="status">{t("当前区服已导入 {count} 张谱面的成绩。", { count: savedCount })} {syncStatus}</p>
      </div>
      <div className="task-fields">
        <label>{t("成绩来源")}
          <select value={source} onChange={(event) => {
            setSource(event.target.value as ScoreSource);
            cancelFileRead();
            clearPreview();
          }}>
            {Object.entries(sourceLabels).filter(([key]) => region === "cn" || key === "generic")
              .map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select>
        </label>
        <span>{t("匹配{region}曲库", { region: t(regions[region]) })}</span>
      </div>
      <label className="task-file" data-dragging={dragging}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) void loadFile(file);
        }}>
        <Icon name="upload" size={26}/>
        <strong>{fileName || t("上传 JSON 或 CSV")}</strong>
        <span>{t("点击选择或拖入文件，最大 6 MB")}</span>
        <input type="file" accept=".json,.csv,application/json,text/csv" onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (file) void loadFile(file);
          input.value = "";
        }} />
      </label>
      <details className="paste-scores">
        <summary>{t("或粘贴成绩")}</summary>
        <label className="task-note"><span className="sr-only">{t("或粘贴成绩")}</span>
          <textarea rows={5} value={content} onChange={(event) => updateContent(event.target.value)}
            placeholder="song_id,type,level_index,achievements" />
        </label>
      </details>
      <div className="import-actions">
        <button className="button" type="button" onClick={preview} disabled={reading || !entries.length || !content.trim()}>{t("预览匹配")}</button>
        <button className="button primary" type="button" onClick={confirm} disabled={reading || !matches.length || !approved.size}>
          {matches.length ? t("确认导入 {count} 条", { count: approved.size }) : t("确认导入")}
        </button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
      {matches.length > 0 && (
        <>
          <div className="match-summary-bar">
            <p className="match-summary">{t("精确 {exact} · 待确认 {fuzzy} · 未匹配 {unmatched}", { exact: counts.exact, fuzzy: counts.fuzzy, unmatched: counts.unmatched })}</p>
            {counts.fuzzy > 0 && (() => {
              const fuzzyIndices = matches.flatMap((m, i) => m.status === "fuzzy" && m.chart ? [i] : []);
              const allFuzzyApproved = fuzzyIndices.length > 0 && fuzzyIndices.every((i) => approved.has(i));
              return (
                <button
                  type="button"
                  className="text-button batch-fuzzy-btn"
                  onClick={() => {
                    setApproved((current) => {
                      const next = new Set(current);
                      if (allFuzzyApproved) fuzzyIndices.forEach((i) => next.delete(i));
                      else fuzzyIndices.forEach((i) => next.add(i));
                      return next;
                    });
                  }}
                >
                  {allFuzzyApproved ? t("取消全选待确认") : t("全选待确认 ({count})", { count: fuzzyIndices.length })}
                </button>
              );
            })()}
          </div>
          <div className="match-list">
            {matches.slice(0, limit).map((match, index) => (
              <label className="score-row" key={index}>
                <input type="checkbox" checked={approved.has(index)} disabled={!match.chart} onChange={(event) => {
                  setApproved((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(index); else next.delete(index);
                    return next;
                  });
                }} />
                <span>
                  <strong>{match.chart ? displayTitle(match.chart.title) : match.input}</strong>
                  <small>{match.chart && `${t(types[match.chart.type])} · ${match.chart.difficulty} · ${match.score?.achievement}%${fcLabel(match.score?.fc) ? ` · ${fcLabel(match.score?.fc)}` : ""} · `}{match.reason}</small>
                </span>
                <span className="match-status" data-match={match.status}>{labels[match.status]}</span>
              </label>
            ))}
          </div>
          {limit < matches.length && <button type="button" className="button" onClick={() => setLimit(limit + batch)}>{t("显示更多")}</button>}
        </>
      )}
      <details className="panel-callout">
        <summary>{t("导入成绩有什么用？会看到什么？")}</summary>
        <ul>
          <li>{t("曲库与清单对照达成率：导入后，匹配到的谱面卡片右下角和清单条目会显示个人达成率与 Rating，并解锁按个人 Rating 分和成绩达成率排序，方便挑出打得稳的吃分曲。")}</li>
          <li>{t("不覆盖推荐评价：导入仅用于选谱参考，你写好的推荐理由、标签和排序都会原样保留。")}</li>
          <li>{t("分享可控：个人达成率可在生成 PNG 推荐图时选择显示或隐藏，且不会出现在公开只读分享链接里。")}</li>
        </ul>
      </details>
    </div>
  );
}
