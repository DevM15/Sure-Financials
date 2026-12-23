import type {
  ActionId,
  ApiErrorBody,
  DashboardResponse,
  DemoUser,
  SimulateRequest,
  SimulateResponse,
} from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: string;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.body,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  if (response.status === 204) return undefined as T;

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Non-JSON body; handled below.
  }

  if (!response.ok) {
    const error = (body as Partial<ApiErrorBody> | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "UNKNOWN",
      error?.message ?? `Request failed (${response.status}). Please try again.`,
    );
  }
  return body as T;
}

/** True when the browser holds the non-secret hint that a session cookie was issued. */
export function hasSessionHint(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => part.trim() === "cc_session_hint=1");
}

export const api = {
  demoUsers: () => request<DemoUser[]>("/api/demo-users"),
  login: (userId: number) =>
    request<{ ok: true; user: DemoUser }>("/api/login", {
      method: "POST",
      body: JSON.stringify({ userId }),
    }),
  logout: () => request<{ ok: true }>("/api/logout", { method: "POST" }),
  consent: () => request<{ acceptedAt: string }>("/api/consent", { method: "POST" }),
  dashboard: () => request<DashboardResponse>("/api/dashboard"),
  simulate: (input: SimulateRequest, signal?: AbortSignal) =>
    request<SimulateResponse>("/api/simulate", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),
  setAction: (id: ActionId, done: boolean) =>
    request<{ id: ActionId; done: boolean }>(`/api/actions/${id}`, {
      method: "PUT",
      body: JSON.stringify({ done }),
    }),
  deleteMyData: () => request<void>("/api/me/data", { method: "DELETE" }),
};
