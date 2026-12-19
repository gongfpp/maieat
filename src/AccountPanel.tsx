import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { useCloudCollection } from "./useCloudCollection";
import { t } from "./i18n";
import { siteName } from "./site";

const accountPattern = /^[a-z0-9][a-z0-9_-]{2,31}$/i;

export function AccountPanel({ cloud }: { cloud: ReturnType<typeof useCloudCollection> }) {
  const passwordId = useId();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("");
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null);
  const account = cloud.account;
  const registering = mode === "register";

  async function run(action: () => Promise<unknown>) {
    setStatus("");
    try {
      await action();
      setMode("login");
      setDeletingAccountId(null);
      setPassword("");
      setConfirmation("");
      setShowPassword(false);
    } catch (error) { setStatus((error as Error).message); }
  }

  function switchMode() {
    setMode(registering ? "login" : "register");
    setStatus("");
    setPassword("");
    setConfirmation("");
    setShowPassword(false);
  }

  function submitAuthentication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cloud.busy) return;
    const username = name.trim();
    if (!accountPattern.test(username)) {
      setStatus(t("账号需为 3–32 个英文字母、数字、短横线或下划线，并以字母或数字开头。"));
      return;
    }
    if (registering && password !== confirmation) {
      setStatus(t("两次输入的密码不一致。"));
      return;
    }
    void run(() => cloud.authenticate(mode, username, password));
  }

  return (
    <div className="task-panel">
      {cloud.checkingSession ? <p role="status">{t("正在检查登录状态…")}</p> : account ? (
        <>
          <div className="panel-callout">
            <p>{t("云端同步范围：推荐清单、排序、推荐理由、标签及已导入的个人成绩都会自动同步，换设备登录即可继续编辑。")}</p>
          </div>
          <p>{t("当前账号")} <strong>{account.name}</strong></p>
          <p role="status">{cloud.conflict ? t("本地和云端各有一份清单。请选择要继续使用的版本。")
            : cloud.error || (cloud.pending ? t("云端同步中…") : t("已与云端同步。"))}</p>
          {cloud.guestDraft && !cloud.conflict && <>
            <p>{t("本机另有游客清单。合并会保留账号内的同谱评价，成绩取最高值。")}</p>
            <button className="button" type="button" onClick={cloud.mergeGuest}>{t("合并游客清单")}</button>
          </>}
          {cloud.conflict && <div className="task-actions">
            <button type="button" className="button primary" onClick={() => cloud.resolveConflict(false)}>{t("保留本地清单")}</button>
            <button type="button" className="button" onClick={() => cloud.resolveConflict(true)}>{t("载入云端清单")}</button>
          </div>}
          <div className="task-actions">
            {cloud.error
              ? <button className="button" type="button" onClick={cloud.retry}>{t("重试同步")}</button>
              : <button className="button" type="button" disabled={cloud.busy || cloud.pending || cloud.conflict} onClick={() => void run(cloud.refresh)}>{t("检查云端更新")}</button>}
            <button className="button" type="button" disabled={cloud.busy || cloud.pending && !cloud.error} onClick={() => void run(() => cloud.signOut())}>{t("退出登录")}</button>
          </div>
          {deletingAccountId !== account.id ? <button className="text-button" type="button" onClick={() => {
            setPassword("");
            setDeletingAccountId(account.id);
          }}>{t("删除账号")}</button>
            : <form onSubmit={(event) => {
              event.preventDefault();
              if (!cloud.busy) void run(() => cloud.signOut({ accountId: deletingAccountId, password }));
            }}>
              <label className="task-note">{t("确认密码以删除账号、云端清单和账号发布的链接")}
                <input type="password" autoComplete="current-password" value={password}
                  onChange={(event) => setPassword(event.target.value)} required />
              </label>
              <div className="task-actions">
                <button className="button" type="button" onClick={() => { setDeletingAccountId(null); setPassword(""); }}>{t("取消")}</button>
                <button className="button danger" type="submit" disabled={cloud.busy}>{t("确认删除")}</button>
              </div>
            </form>}
        </>
      ) : (
        <form aria-label={registering ? t("注册 {site} 账号", { site: siteName }) : t("登录 {site}", { site: siteName })} onSubmit={submitAuthentication}>
          <div className="panel-callout">
            <h3>{t("登录账号有什么用？")}</h3>
            <ul>
              <li>{t("跨设备云端同步：换设备或清理浏览器缓存后，推荐清单、评语、标签和已导入成绩不会丢失。")}</li>
              <li>{t("随时管理分享链接：发布的只读清单链接与账号绑定，可在任意设备查看或撤销。")}</li>
              <li>{t("不登录也能用：游客模式可直接使用全部选谱、出图与分享功能，数据保存在当前浏览器。")}</li>
            </ul>
          </div>
          <p>{registering ? t("创建 {site} 账号后，可在其他设备同步清单和成绩。", { site: siteName }) : t("登录后可在其他设备继续编辑同一份清单。")}</p>
          {cloud.sessionUnavailable && !registering && <p className="account-hint" role="status">{t("暂时无法恢复会话，可以直接登录。")}</p>}
          <label className="task-note">{t("用户名")}
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={name}
              maxLength={32} disabled={cloud.busy} onChange={(event) => setName(event.target.value)} required />
          </label>
          {registering && <p className="account-hint">{t("账号 3–32 个字符，以英文字母或数字开头，可用短横线和下划线。密码至少 10 个字符。")}</p>}
          <div className="task-note">
            <label htmlFor={passwordId}>{t("密码")}</label>
            <div className="password-input">
              <input id={passwordId} name="password" type={showPassword ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"} minLength={10} maxLength={256}
                value={password} disabled={cloud.busy} onChange={(event) => setPassword(event.target.value)} required />
              <button className="button" type="button" aria-controls={passwordId} disabled={cloud.busy}
                onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? t("隐藏密码") : t("显示密码")}</button>
            </div>
          </div>
          {registering && <label className="task-note">{t("确认密码")}
            <input name="password-confirmation" type="password" autoComplete="new-password" maxLength={256}
              value={confirmation} disabled={cloud.busy} onChange={(event) => setConfirmation(event.target.value)} required />
          </label>}
          <div className="task-actions">
            <button className="button primary" type="submit" disabled={cloud.busy}>
              {registering ? (cloud.busy ? t("正在创建…") : t("创建账号")) : (cloud.busy ? t("正在登录…") : t("登录"))}
            </button>
            <button className="button" type="button" disabled={cloud.busy} onClick={switchMode}>
              {registering ? t("返回登录") : t("注册账号")}
            </button>
          </div>
        </form>
      )}
      {status && <p role="alert">{status}</p>}
    </div>
  );
}
