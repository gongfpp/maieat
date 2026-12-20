import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n";
import { trackEvent } from "./analytics";
import { collectionKey, mergeScores, readCollection, saveCollection } from "./collection";
import type { Collection } from "./collection";
import { api, ApiError } from "./service";
import type { Account, AccountResponse, CloudVersion } from "./service";

const guest = "guest";
const bookmarkKey = (owner: string) => "maipick.cloud.v2:" + owner;
const ownerKey = "maipick.owner.v2";
const sessionFlagKey = "maipick.session.v1";
const emptyCollection: Collection = { entries: [], manualOrder: false, scores: {} };
interface Link {
  account: Account;
  revision: number;
  savedKey: string | null;
  conflict: CloudVersion | null;
}
interface Bookmark { user: string; revision: number; signature: string | null }

function listFields({ entries, manualOrder }: Collection) {
  return [manualOrder, entries.map((entry) => [entry.key, entry.title, entry.artist, entry.genre, entry.jacket, entry.status,
    entry.level, entry.constant, entry.version, entry.comment, entry.tags])];
}

function comparable(collection: Collection | null) {
  const current = collection ?? emptyCollection;
  const { scores } = current;
  return JSON.stringify([...listFields(current),
    Object.keys(scores).sort().map((key) => [key, scores[key].source, scores[key].achievement, scores[key].fc ?? ""]),
  ]);
}

function withScores(list: Collection, other: Collection) {
  const scores = mergeScores(list.scores, other.scores);
  return scores === list.scores ? list : { ...list, scores };
}

function sameList(left: Collection, right: Collection) {
  return JSON.stringify(listFields(left)) === JSON.stringify(listFields(right));
}

async function signature(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readBookmark(key: string): Bookmark | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); }
  catch { return null; }
}

function saveBookmark(link: Link) {
  const digest = link.savedKey === null ? Promise.resolve(null) : signature(link.savedKey);
  void digest.then((value) => {
    if (value === null && (readBookmark(bookmarkKey(link.account.id))?.revision ?? 0) > link.revision) return;
    localStorage.setItem(bookmarkKey(link.account.id), JSON.stringify({ user: link.account.id, revision: link.revision, signature: value }));
  }).catch(() => {});
}

function hasHintCookie() {
  return typeof document !== "undefined" && /(?:^|;\s*)mp_signed_in=1(?:;|$)/.test(document.cookie);
}

function readSessionFlag(): string | null {
  try { return localStorage.getItem(sessionFlagKey); }
  catch { return null; }
}

function writeSessionFlag(value: "0" | "1") {
  try { localStorage.setItem(sessionFlagKey, value); }
  catch { /* Ignore storage failures in restricted modes. */ }
}

function shouldProbeSession() {
  if (hasHintCookie()) return true;
  if (readSessionFlag() === "0") return false;
  return readSessionFlag() === "1" || Boolean(readBookmark("maipick.cloud.v1"));
}

// Old builds shared one key. Keep an attributed snapshot with its original
// owner, even if that account has since signed out.
export function migrateCollection() {
  try {
    const old = localStorage.getItem("maipick.collection.v1");
    if (!old) return;
    const bookmark = readBookmark("maipick.cloud.v1");
    const owner = bookmark?.user || guest;
    if (localStorage.getItem(collectionKey(owner)) !== null) return;
    localStorage.setItem(collectionKey(owner), old);
    if (bookmark) localStorage.setItem(bookmarkKey(owner), JSON.stringify(bookmark));
    localStorage.removeItem("maipick.collection.v1");
  } catch { /* Keep the original snapshot if storage is full. */ }
}

function hasContent(value: Collection) {
  return value.entries.length > 0 || Object.keys(value.scores).length > 0;
}

export function useCloudCollection() {
  const [collection, renderCollection] = useState(() => readCollection(guest));
  const [storageOk, setStorageOk] = useState(true);
  const [sessionChanged, setSessionChanged] = useState(false);
  const [guestDraft, setGuestDraft] = useState(false);
  const owner = useRef(guest);
  const persisted = useRef(true);
  const pendingEdits = useRef<Array<(value: Collection) => Collection>>([]);
  const [link, setLink] = useState<Link | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const local = useRef(collection);

  const currentLink = useRef(link);
  currentLink.current = link;
  const loadVersion = useRef(0);
  const [pushing, setPushing] = useState(false);
  const localKey = useMemo(() => comparable(collection), [collection]);

  const show = useCallback((value: Collection) => {
    local.current = value;
    renderCollection(value);
  }, []);

  const store = useCallback((value: Collection) => {
    persisted.current = saveCollection(owner.current, value);
    setStorageOk(persisted.current);
    show(value);
    return persisted.current;
  }, [show]);

  const flushGuest = useCallback(() => {
    const edits = pendingEdits.current.splice(0);
    if (!edits.length || owner.current !== guest) return;
    const latest = readCollection(guest);
    store(edits.reduce((value, edit) => edit(value), latest));
  }, [store]);

  // Keep inputs responsive while serializing guest edits across tabs.
  // Always apply the operations to the newest list inside the lock.
  const setCollection = useCallback((edit: (value: Collection) => Collection) => {
    if (owner.current !== guest || !navigator.locks || !persisted.current) {
      const base = persisted.current ? readCollection(owner.current) : local.current;
      store(edit(base));
      return;
    }
    show(edit(local.current));
    if (pendingEdits.current.push(edit) === 1) {
      void navigator.locks.request(collectionKey(guest), flushGuest).catch(flushGuest);
    }
  }, [show, store, flushGuest]);

  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key === ownerKey && event.newValue !== owner.current) {
        ++loadVersion.current;
        setSessionChanged(true);
      } else if (event.key === collectionKey(owner.current) && !pendingEdits.current.length && persisted.current) {
        show(readCollection(owner.current));
      }
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", flushGuest);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", flushGuest);
    };
  }, [show, flushGuest]);

  const connect = useCallback(async (result: AccountResponse, explicit = false) => {
    const load = ++loadVersion.current;
    setError("");
    setSessionUnavailable(false);
    if (!result.account) {
      writeSessionFlag("0");
      if (owner.current !== guest) {
        owner.current = guest;
        persisted.current = true;
        setStorageOk(true);
        show(readCollection(guest));
      }
      setGuestDraft(false);
      setLink(null);
      return;
    }
    writeSessionFlag("1");
    const { account, revision } = result;
    const remote = result.collection ?? emptyCollection;
    const remoteKey = comparable(remote);
    const snapshot = () => owner.current === account.id && !persisted.current ? local.current : readCollection(account.id);
    let cached = snapshot();
    let currentKey = comparable(cached);
    let localSignature = await signature(currentKey);
    while (currentKey !== comparable(snapshot())) {
      cached = snapshot();
      currentKey = comparable(cached);
      localSignature = await signature(currentKey);
    }
    if (load !== loadVersion.current) return;
    // A missing snapshot is not an explicit delete (migration, storage cleanup).
    let bookmark: Bookmark | null = null;
    try {
      if (localStorage.getItem(collectionKey(account.id)) !== null) {
        bookmark = readBookmark(bookmarkKey(account.id));
      }
    } catch { /* Use the available in-memory or cloud copy. */ }
    const next: Link = { account, revision, savedKey: remoteKey, conflict: null };
    let reconciled = cached;
    if (currentKey !== remoteKey) {
      if (bookmark?.signature === localSignature || (!bookmark && !hasContent(cached))) {
        reconciled = withScores(remote, cached);
      } else if (bookmark?.revision === revision || !result.collection || sameList(cached, remote)) {
        reconciled = withScores(cached, remote);
      } else {
        next.conflict = result;
      }
    }
    flushGuest();
    const draft = owner.current === guest ? (persisted.current ? readCollection(guest) : local.current) : null;
    const adopt = explicit && draft && !next.conflict && !hasContent(reconciled) && hasContent(draft);
    if (adopt) reconciled = draft;
    owner.current = account.id;
    const saved = store(reconciled);
    if (adopt && saved && comparable(readCollection(guest)) === comparable(draft)) saveCollection(guest, emptyCollection);
    setGuestDraft(hasContent(readCollection(guest)));
    if (!next.conflict && comparable(reconciled) === remoteKey) saveBookmark(next);
    setLink(next);
  }, [show, store, flushGuest]);

  useEffect(() => {
    if (!shouldProbeSession()) {
      setCheckingSession(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    api<AccountResponse>("account", "GET", undefined, controller.signal).then((result) => {
      if (active) return connect(result);
    }).catch(() => {
      if (active) setSessionUnavailable(true);
    }).finally(() => {
      window.clearTimeout(timeout);
      if (active) setCheckingSession(false);
    });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [connect]);

  useEffect(() => {
    if (pushing || sessionChanged || !link || link.conflict || localKey === link.savedKey || error) return;
    const current = link;
    const timer = window.setTimeout(async () => {
      setPushing(true);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        const result = await api<{ revision: number }>("collection", "PUT", {
          accountId: current.account.id, revision: current.revision, collection,
        }, controller.signal);
        if (currentLink.current !== current) return;
        const next = { ...current, revision: result.revision, savedKey: localKey };
        saveBookmark(next);
        setLink(next);
      } catch (failure) {
        if (currentLink.current !== current) return;
        if (controller.signal.aborted) {
          // The server may have committed, even if edits since then reverted to the last saved list.
          const uncertain = { ...current, savedKey: null };
          saveBookmark(uncertain);
          setLink(uncertain);
          setError(t("云端保存超时，当前编辑已保留，请重试同步。"));
        } else if (failure instanceof ApiError && (failure.status === 412 || failure.status === 401)) {
          setSessionChanged(true);
        } else if (failure instanceof ApiError && failure.status === 409) {
          const latest = failure.payload as CloudVersion;
          const remote = latest.collection ?? emptyCollection;
          if (sameList(local.current, remote)) {
            setCollection((present) => withScores(present, remote));
            setLink({ ...current, revision: latest.revision, savedKey: comparable(remote) });
          } else {
            setLink({ ...current, conflict: latest });
          }
        } else {
          setError(t((failure as Error).message));
        }
      } finally {
        window.clearTimeout(timeout);
        setPushing(false);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [collection, link, localKey, error, sessionChanged, pushing, setCollection]);

  async function authenticate(kind: "login" | "register", name: string, password: string) {
    setBusy(true);
    try {
      const result = await api<AccountResponse>(kind, "POST", { name, password });
      await connect(result, true);
      announceOwner();
      trackEvent(kind === "register" ? "account_register" : "account_login");
    }
    finally { setBusy(false); }
  }

  async function signOut(deletion?: { accountId: string; password: string }) {
    setBusy(true);
    try {
      if (deletion) await api("account", "DELETE", deletion);
      else await api("logout", "POST");
      await connect({ account: null });
      announceOwner();
      if (deletion) {
        try {
          localStorage.removeItem(collectionKey(deletion.accountId));
          localStorage.removeItem(bookmarkKey(deletion.accountId));
        } catch { /* Account deletion already completed. */ }
      }
    } catch (failure) {
      if (deletion && failure instanceof ApiError && failure.status === 412) setSessionChanged(true);
      throw failure;
    } finally {
      setBusy(false);
    }
  }

  function announceOwner() {
    try { localStorage.setItem(ownerKey, owner.current); }
    catch { /* The server independently checks the expected owner. */ }
  }

  function mergeGuest() {
    const draft = readCollection(guest);
    const current = local.current;
    const keys = new Set(current.entries.map(entry => entry.key));
    const entries = [...current.entries, ...draft.entries.filter(entry => !keys.has(entry.key))];
    if (store(withScores({ ...current, entries }, draft))) {
      // Keep the guest copy when duplicate charts may have different notes.
      if (entries.length === current.entries.length + draft.entries.length) saveCollection(guest, emptyCollection);
      setGuestDraft(false);
    }
  }

  function resolveConflict(useCloud: boolean) {
    if (!link?.conflict) return;
    const { collection: remote, revision } = link.conflict;
    const remoteList = remote ?? emptyCollection;
    const next = { ...link, conflict: null, revision, savedKey: comparable(remote) };
    const selected = useCloud ? withScores(remoteList, local.current) : withScores(local.current, remoteList);
    store(selected);
    if (comparable(selected) === next.savedKey) saveBookmark(next);
    setLink(next);
  }

  async function refresh() {
    setBusy(true);
    try { await connect(await api<AccountResponse>("account")); }
    finally { setBusy(false); }
  }

  return {
    collection, setCollection, storageOk, sessionChanged, guestDraft, mergeGuest,
    account: link?.account, conflict: Boolean(link?.conflict), error, busy, checkingSession, sessionUnavailable,
    pending: pushing || Boolean(link && !link.conflict && link.savedKey !== localKey),
    authenticate, signOut, resolveConflict, refresh,
    retry: () => setError(""),
  };
}
