import { useEffect, useId, useRef, useState } from "react";
import { trackEvent } from "./analytics";
import type { Region } from "./catalog";
import { t } from "./i18n";
import { feedbackIssueUrl, feedbackQqGroup } from "./site";

const categoryOptions = [
  "功能建议",
  "使用问题",
  "曲库或定数纠错",
  "其他",
] as const;

export function FeedbackWidget({ region, open, onClose }: { region: Region; open: boolean; onClose: () => void }) {
  const [category, setCategory] = useState<string>(categoryOptions[0]);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [notice, setNotice] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const [qqCopied, setQqCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const categoryId = useId();
  const detailId = useId();
  const contactId = useId();

  useEffect(() => {
    const modal = dialog.current;
    if (!open || !modal) return;
    modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, [open]);

  function close() {
    onClose();
    setNotice("");
    setCopyFallback("");
    setQqCopied(false);
  }

  async function copyQqGroup() {
    try {
      await navigator.clipboard.writeText(feedbackQqGroup);
      setQqCopied(true);
      trackEvent("feedback_qq_copy", { placement: "dialog" });
      setNotice(t("已复制 QQ 反馈群号 {group}。", { group: feedbackQqGroup }));
    } catch {
      setNotice(t("复制失败，请手动输入 QQ 群号：{group}", { group: feedbackQqGroup }));
    }
  }

  function formatFeedback() {
    const lines = [
      `[${t(category)}]`,
      message.trim(),
      "",
      `Region: ${region}`,
      `Page: ${location.href}`,
    ];
    if (contact.trim()) lines.push(`Contact: ${contact.trim()}`);
    return lines.join("\n");
  }

  function submitToGitHub() {
    const text = message.trim();
    if (!text) return;
    const summary = text.split(/\r?\n/)[0].slice(0, 60);
    const title = `[${category}] ${summary}`;
    const body = [
      `### ${category}`,
      text,
      "",
      contact.trim() ? `- Contact: ${contact.trim()}` : "",
      `- Region: ${region}`,
      `- URL: ${location.href}`,
    ].filter(Boolean).join("\n");
    const url = new URL(feedbackIssueUrl);
    url.searchParams.set("title", title);
    url.searchParams.set("body", body);
    window.open(url.toString(), "_blank", "noopener,noreferrer");
    trackEvent("feedback_github_open", { category });
    setNotice(t("已打开 GitHub 提交页；如未登录 GitHub，也可复制反馈内容发给作者。"));
  }

  async function copyFeedback() {
    if (!message.trim()) return;
    const formatted = formatFeedback();
    try {
      await navigator.clipboard.writeText(formatted);
      trackEvent("feedback_copy", { category });
      setCopyFallback("");
      setNotice(t("已复制反馈内容，可直接发送给作者。"));
    } catch {
      setCopyFallback(formatted);
      setNotice(t("复制失败，请手动选中下方内容或前往 GitHub 提交。"));
    }
  }

  return (
    <>
      {open && (
        <dialog
          ref={dialog}
          className="modal-dialog feedback-dialog"
          aria-labelledby="feedback-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section className="modal-body">
            <header className="modal-header">
              <h2 id="feedback-dialog-title">{t("意见反馈")}</h2>
              <button type="button" className="button" onClick={close}>{t("关闭")}</button>
            </header>
            <div className="modal-content">
              <p className="modal-lead">{t("遇到问题、发现曲库/定数有误，或有功能建议都可以告诉我们。")}</p>
              <div className="feedback-qq-box">
                <img
                  className="feedback-qq-qr"
                  src={`${import.meta.env.BASE_URL}qq-group-qr.webp`}
                  width="88"
                  height="88"
                  alt={t("QQ 反馈群二维码")}
                />
                <div className="feedback-qq-info">
                  <span>{t("QQ 反馈群")}：<strong>{feedbackQqGroup}</strong></span>
                  <small>{t("扫码或复制群号加入，反馈更及时")}</small>
                  <button type="button" className="button" onClick={() => void copyQqGroup()}>
                    {qqCopied ? t("已复制") : t("复制群号")}
                  </button>
                </div>
              </div>
              <div className="task-panel">
                <label className="task-note" htmlFor={categoryId}>
                  <span>{t("反馈类型")}</span>
                  <select id={categoryId} value={category} onChange={(event) => setCategory(event.target.value)}>
                    {categoryOptions.map((option) => (
                      <option key={option} value={option}>{t(option)}</option>
                    ))}
                  </select>
                </label>
                <label className="task-note" htmlFor={detailId}>
                  <span>{t("具体内容")}</span>
                  <textarea
                    id={detailId}
                    rows={4}
                    value={message}
                    placeholder={t("请描述你遇到的问题、建议，或需要修正的曲目名称…")}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      if (notice) setNotice("");
                    }}
                  />
                </label>
                <label className="task-note" htmlFor={contactId}>
                  <span>{t("联系方式（选填）")}</span>
                  <input
                    id={contactId}
                    type="text"
                    value={contact}
                    maxLength={120}
                    placeholder={t("QQ / 邮箱 / 社交账号，方便需要时联系你")}
                    onChange={(event) => setContact(event.target.value)}
                  />
                </label>
                {notice && <p className="account-hint" role="status">{notice}</p>}
                {copyFallback && (
                  <label className="task-note">
                    <span className="sr-only">{t("复制反馈内容")}</span>
                    <textarea rows={4} readOnly value={copyFallback} onFocus={(event) => event.currentTarget.select()} />
                  </label>
                )}
              </div>
            </div>
            <footer className="modal-footer">
              <button type="button" className="button" disabled={!message.trim()} onClick={() => void copyFeedback()}>
                {t("复制反馈内容")}
              </button>
              <button type="button" className="button primary" disabled={!message.trim()} onClick={submitToGitHub}>
                {t("前往 GitHub 提交")}
              </button>
            </footer>
          </section>
        </dialog>
      )}
    </>
  );
}
