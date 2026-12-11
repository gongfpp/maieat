import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { trackEvent } from "./analytics";
import { mergeScores } from "./collection";
import type { Collection } from "./collection";
import { api, ApiError } from "./service";
import type { Account, AccountResponse, CloudVersion } from "./service";

const bookmarkKey = "maipick.cloud.v1";
const sessionFlagKey = "maipick.session.v1";
const emptyCollection: Collection = { entries: [], manualOrder: false, scores: {} };
interface Link {
  account: Account;
  revision: number;
  savedKey: string;
  conflict: CloudVersion | null;
}
interface Bookmark { user: string; revision: number; signature: string }

function listFields({ entries, manualOrder }: Collection) {
  return [manualOrder, entries.map((entry) => [entry.key, entry.title, entry.artist, entry.genre, entry.jacket, entry.status,
    entry.level, entry.constant, entry.version, entry.comment, entry.tags])];
}

function comparable(collection: Collection | null) {
  const current = collection ?? emptyCollection;
  const { scores } = current;
  return JSON.stringify([...listFields(current),
    Object.keys(scores).sort().map((key) => [key, scores[key].source, scores[key].achievement]),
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

function readBookmark(): Bookmark | null {
  try { return JSON.parse(localStorage.getItem(bookmarkKey) ?? "null"); }
  catch { return null; }
}

function saveBookmark(link: Link) {
  void signature(link.savedKey).then((value) => {
    localStorage.setItem(bookmarkKey, JSON.stringify({ user: link.account.id, revision: link.revision, signature: value }));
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
  return Boolean(readBookmark());
}

export function useCloudCollection(collection: Collection, setCollection: Dispatch<SetStateAction<Collection>>) {
  const [link, setLink] = useState<Link | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const local = useRef(collection);
  local.current = collection;
  const currentLink = useRef(link);
  currentLink.current = link;
  const loadVersion = useRef(0);
  const pushing = useRef(false);
  const localKey = useMemo(() => comparable(collection), [collection]);

  const connect = useCallback(async (result: AccountResponse) => {
    const load = ++loadVersion.current;
    setError("");
    setSessionUnavailable(false);
    if (!result.account) {
      writeSessionFlag("0");
      setLink(null);
      return;
    }
    writeSessionFlag("1");
    const { account, revision } = result;
    const remoteKey = comparable(result.collection);
    let currentKey: string;
    let localSignature: string;
    do {
      currentKey = comparable(local.current);
      localSignature = await signature(currentKey);
      if (load !== loadVersion.current) return;
    } while (currentKey !== comparable(local.current));
    const bookmark = readBookmark();
    const next: Link = { account, revision, savedKey: remoteKey, conflict: null };
    const sameAccount = bookmark?.user === account.id;
    const localUnchanged = sameAccount && bookmark.signature === localSignature;
    const remote = result.collection ?? emptyCollection;
    const belongsToOtherAccount = Boolean(bookmark && !sameAccount);
    let reconciled = local.current;
    if (currentKey !== remoteKey) {
      if (belongsToOtherAccount) {
        reconciled = remote;
      } else if (!localUnchanged && sameAccount && bookmark.revision === revision) {
        reconciled = withScores(reconciled, remote);
      } else if (localUnchanged || sameList(reconciled, emptyCollection)) {
        reconciled = withScores(remote, reconciled);
      } else if (!result.collection || sameList(reconciled, remote)) {
        reconciled = withScores(reconciled, remote);
      } else {
        next.conflict = result;
      }
    }
    if (reconciled !== local.current) setCollection(reconciled);
    if (!next.conflict && comparable(reconciled) === remoteKey) saveBookmark(next);
    setLink(next);
  }, [setCollection]);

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
    if (!link || link.conflict || localKey === link.savedKey || error) return;
    const current = link;
    const timer = window.setTimeout(async () => {
      if (pushing.current) return;
      pushing.current = true;
      try {
        const result = await api<{ revision: number }>("collection", "PUT", { revision: current.revision, collection });
        if (currentLink.current?.account.id !== current.account.id) return;
        const next = { ...current, revision: result.revision, savedKey: localKey };
        saveBookmark(next);
        setLink(next);
      } catch (failure) {
        if (currentLink.current?.account.id !== current.account.id) return;
        if (failure instanceof ApiError && failure.status === 409) {
          const latest = failure.payload as CloudVersion;
          const remote = latest.collection ?? emptyCollection;
          if (sameList(local.current, remote)) {
            setCollection((present) => withScores(present, remote));
            setLink({ ...current, revision: latest.revision, savedKey: comparable(remote) });
          } else {
            setLink({ ...current, conflict: latest });
          }
        } else {
          setError((failure as Error).message);
        }
      } finally {
        pushing.current = false;
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [collection, link, localKey, error]);

  async function authenticate(kind: "login" | "register", name: string, password: string) {
    setBusy(true);
    try {
      await connect(await api<AccountResponse>(kind, "POST", { name, password }));
      trackEvent(kind === "register" ? "account_register" : "account_login");
    }
    finally { setBusy(false); }
  }

  async function signOut(password?: string) {
    setBusy(true);
    try {
      if (password === undefined) await api("logout", "POST");
      else await api("account", "DELETE", { password });
      await connect({ account: null });
    } finally {
      setBusy(false);
    }
  }

  function resolveConflict(useCloud: boolean) {
    if (!link?.conflict) return;
    const { collection: remote, revision } = link.conflict;
    const remoteList = remote ?? emptyCollection;
    const next = { ...link, conflict: null, revision, savedKey: comparable(remote) };
    const selected = useCloud ? withScores(remoteList, local.current) : withScores(local.current, remoteList);
    setCollection(selected);
    if (comparable(selected) === next.savedKey) saveBookmark(next);
    setLink(next);
  }

  async function refresh() {
    setBusy(true);
    try { await connect(await api<AccountResponse>("account")); }
    finally { setBusy(false); }
  }

  return {
    account: link?.account, conflict: Boolean(link?.conflict), error, busy, checkingSession, sessionUnavailable,
    pending: Boolean(link && !link.conflict && link.savedKey !== localKey),
    authenticate, signOut, resolveConflict, refresh,
    retry: () => setError(""),
  };
}
