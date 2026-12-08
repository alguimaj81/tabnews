export const USER_AGENT = "conector-promocoes-alimentos/1.0";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** fetch com timeout. Mensagens de erro citam só o host, nunca a URL (que pode conter tokens). */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  const signals = [AbortSignal.timeout(timeoutMs)];
  if (signal) signals.push(signal);
  const host = new URL(url).host;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal: AbortSignal.any(signals),
      headers: { "user-agent": USER_AGENT, ...(init.headers as Record<string, string> | undefined) },
    });
  } catch (err) {
    const e = err as Error;
    if (e.name === "TimeoutError" || e.name === "AbortError") {
      throw new Error(`tempo esgotado ao consultar ${host}`);
    }
    throw new Error(`falha de rede ao consultar ${host}: ${e.message}`);
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
    throw new HttpError(res.status, `HTTP ${res.status} em ${host}${body ? `: ${body}` : ""}`);
  }
  return res;
}
