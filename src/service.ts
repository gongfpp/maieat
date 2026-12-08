import type { Collection } from "./collection";
import { t } from "./i18n";

export interface Account { id: string; name: string }
export interface CloudVersion { revision: number; collection: Collection | null; updatedAt: string | null }
export type AccountResponse = { account: null } | ({ account: Account } & CloudVersion);

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly payload: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    signal,
    credentials: "same-origin",
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => { throw new Error(t("暂时无法连接服务。")); });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new ApiError(response.status, payload?.error ?? t("暂时无法连接服务。"), payload);
  }
  return payload as T;
}
