import { CookieJar } from "./cookies";

const BASE = "https://www.paribucineverse.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export interface HttpSession {
  jar: CookieJar;
  antiforgery: string | null;
  userSessionId: string | null;
}

export function newSession(): HttpSession {
  return { jar: new CookieJar(), antiforgery: null, userSessionId: null };
}

interface RequestOpts {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string | URLSearchParams;
  referer?: string;
}

export class CineverseAccessError extends Error {
  constructor(public readonly status: number) { super(`Cineverse HTTP ${status}: site erişim veya istek kısıtlaması uyguladı.`); this.name = "CineverseAccessError"; }
}

export async function cineverseRequest(
  session: HttpSession,
  path: string,
  opts: RequestOpts = {},
): Promise<{ status: number; body: string; headers: Headers }> {
  const url = path.startsWith("http") ? path : BASE + path;
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "*/*",
    "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
    Cookie: session.jar.headerFor(url),
    ...opts.headers,
  };
  if (opts.referer) headers.Referer = opts.referer;
  if (session.antiforgery && !headers["X-RequestVerificationToken"]) {
    headers["X-RequestVerificationToken"] = session.antiforgery;
  }
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body,
    redirect: "manual",
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const sc of setCookies) session.jar.absorb(url, sc);
  const body = await res.text();
  if ([401,403,429,503].includes(res.status)) throw new CineverseAccessError(res.status);
  return { status: res.status, body, headers: res.headers };
}

export const BASE_URL = BASE;
