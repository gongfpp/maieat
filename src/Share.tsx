import { chartStyle } from "./chartTheme";
import { useEffect, useState } from "react";
import { trackEvent } from "./analytics";
import { displayTitle, regions, types } from "./catalog";
import type { CollectionEntry } from "./collection";
import { Jacket } from "./Jacket";
import { locale, localeMeta, t } from "./i18n";
import { localeOrder } from "./locales";
import { api } from "./service";
import { forgetShare, publishShare, rememberedLinks } from "./sharing";
import type { ShareRecord } from "./sharing";
import { siteDomain, siteName, siteSloganFor, siteUrl } from "./site";

interface SharedCollection { entries: CollectionEntry[]; createdAt: string }
const dateFormat = new Intl.DateTimeFormat(localeMeta[locale].numberLocale, { dateStyle: "medium", timeStyle: "short" });

export function SharePanel({ entries }: { entries: CollectionEntry[] }) {
  const [records, setRecords] = useState<ShareRecord[]>([]);
  const [links, setLinks] = useState(rememberedLinks);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [revoking, setRevoking] = useState<string>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try { await action(); } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    let active = true;
    api<{ shares: ShareRecord[] }>("shares")
      .then(({ shares }) => { if (active) setRecords(shares); })
      .catch((error: Error) => { if (active) setNotice(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="task-panel">
      <p>{t("持有链接的人可查看发布时的曲目、评价和标签。修改清单后可重新发布。")}</p>
      {!entries.length && <p className="account-hint">{t("当前清单为空，无法生成新链接，但你仍可管理或撤销已发布的分享。")}</p>}
      <button type="button" className="button primary" disabled={busy || !entries.length} onClick={() => void run(async () => {
        const { id, url, createdAt } = await publishShare(entries);
        setLinks((current) => ({ ...current, [id]: url }));
        setRecords((current) => [{ id, createdAt }, ...current]);
        trackEvent("share_link_create", { count: entries.length });
        setNotice(t("分享链接已生成。"));
      })}>{t("生成只读链接")}</button>
      {notice && <p role="status">{notice}</p>}
      {records.map(({ id, createdAt }) => (
        <section className="share-record" key={id}>
          <small>{dateFormat.format(new Date(createdAt))}</small>
          {links[id] && <input aria-label={t("只读分享链接")} readOnly value={links[id]}
            onFocus={(event) => event.currentTarget.select()} />}
          <div className="task-actions">
            {links[id] && <button type="button" className="button" onClick={async () => {
              try { await navigator.clipboard.writeText(links[id]); trackEvent("share_link_copy"); setNotice(t("链接已复制。")); }
              catch { setNotice(t("请选择链接后手动复制。")); }
            }}>{t("复制链接")}</button>}
            {revoking === id ? (
              <>
                <button type="button" className="button danger" disabled={busy} onClick={() => void run(async () => {
                  await api(`shares/${id}`, "DELETE");
                  trackEvent("share_link_revoke");
                  forgetShare(id);
                  setLinks(({ [id]: _, ...rest }) => rest);
                  setRecords((current) => current.filter((record) => record.id !== id));
                  setRevoking(undefined);
                  setNotice(t("分享已撤销。"));
                })}>{t("确认撤销")}</button>
                <button type="button" className="text-button" onClick={() => setRevoking(undefined)}>{t("取消")}</button>
              </>
            ) : <button type="button" className="button" disabled={busy} onClick={() => setRevoking(id)}>{t("撤销")}</button>}
          </div>
        </section>
      ))}
    </div>
  );
}

export function SharePage({ token }: { token: string }) {
  const [result, setResult] = useState<SharedCollection>();
  const [error, setError] = useState("");
  const home = new URL(localeMeta[locale].homePath, siteUrl).href;
  const sharePath = "/s/" + encodeURIComponent(token);
  useEffect(() => {
    let active = true;
    api<SharedCollection>(`share/${encodeURIComponent(token)}`).then((data) => { if (active) setResult(data); })
      .catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [token]);

  return (
    <>
      <header className="top-bar share-top-bar">
        <div className="top-inner">
          <a className="brand" href={home}>
            <img src="/icon.png" width="38" height="38" alt="maieat" />
            <span className="brand-copy">{siteName}<span className="brand-slogan">{siteSloganFor(locale)}</span></span>
          </a>
          <div className="top-actions">
            <nav className="language-switch" aria-label={t("语言")}>
              {localeOrder.map((code) => (
                <a key={code} href={sharePath + (code === "zh" ? "" : "?lang=" + code)}
                  hrefLang={localeMeta[code].htmlLang} aria-current={locale === code ? "page" : undefined}>
                  {localeMeta[code].label}
                </a>
              ))}
            </nav>
            <a className="button" href={home}>{t("制作我的清单")}</a>
          </div>
        </div>
      </header>
      <main className="shared-page">
        <div className="page-heading"><div><span className="region-label">{t("只读分享")}</span><h1>{t("推荐清单")}</h1></div></div>
        {result ? <>
          <p className="share-meta">{t("{count} 张谱面", { count: result.entries.length })} · {dateFormat.format(new Date(result.createdAt))}</p>
          <div className="shared-grid">
            {result.entries.map((entry, index) => (
              <article className="collection-entry shared-card" key={entry.key} style={chartStyle(entry.difficultyIndex)} data-difficulty={entry.difficultyIndex ?? "party"}>
                <div className="entry-heading">
                  <span className="track-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <Jacket entry={entry} />
                  <div className="entry-song">
                    <h2>{displayTitle(entry.title)}</h2>
                    <div className="chart-meta"><span className="difficulty">{entry.difficulty}</span>
                      <span className={entry.type}>{t(types[entry.type])}</span><span>{t(regions[entry.region])}</span></div>
                  </div>
                  <div className="chart-level">
                    <strong title={t("显示等级")}>{entry.level ?? "—"}</strong>
                    <span title={t("谱面定数")}>{entry.constant?.toFixed(1) ?? "—"}</span>
                  </div>
                </div>
                {entry.comment && <p className="public-comment">{entry.comment}</p>}
                {entry.tags.length > 0 && <div className="entry-tags">{entry.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>}
              </article>
            ))}
          </div>
          <footer className="share-attribution">{t("由 {site} 生成", { site: siteName })} <a href={home}>{siteDomain}</a></footer>
        </> : <p role={error ? "alert" : "status"} className="notice">{error || t("正在读取推荐清单…")}</p>}
      </main>
    </>
  );
}
