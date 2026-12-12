import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SharePage } from "./Share";
import { locale, localeMeta, t } from "./i18n";
import { migrateCollection } from "./useCloudCollection";
import "./styles.css";
import "./catalog-ui.css";
import "./drawer-ui.css";

const shared = location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/);
document.documentElement.lang = localeMeta[locale].htmlLang;
if (!shared) migrateCollection();
if (shared) document.title = t("推荐清单") + " | maieat";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {shared ? <SharePage token={shared[1]} /> : <App />}
  </StrictMode>,
);
