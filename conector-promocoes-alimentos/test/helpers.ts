import { vi } from "vitest";
import { TtlCache } from "../src/cache.js";
import { loadConfig, type Config } from "../src/config.js";
import type { Deps } from "../src/aggregate.js";
import type { Offer, Source, SourceId } from "../src/types.js";

export function config(env: Record<string, string> = {}): Config {
  return loadConfig({ ML_ENABLED: "false", ...env });
}

type Rota = (url: URL, init: RequestInit) => Response | Promise<Response>;

/** Substitui o fetch global por um roteador por host. Retorna o mock para inspecionar chamadas. */
export function mockFetch(rotas: Record<string, Rota>) {
  const fn = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const rota = rotas[url.host];
    if (!rota) throw new TypeError(`host inesperado no teste: ${url.host}`);
    return rota(url, init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

export function fakeSource(id: SourceId, ofertas: Offer[] | Error, extra: Partial<Source> = {}): Source {
  return {
    id,
    nome: `Fonte ${id}`,
    enabled: () => true,
    status: () => "ok",
    search: vi.fn(async ({ termo }) => {
      if (ofertas instanceof Error) throw ofertas;
      return ofertas.filter((o) => o.titulo.toLowerCase().includes(termo.split(" ")[0].toLowerCase()));
    }),
    ...extra,
  };
}

export function deps(sources: Source[]): Deps {
  return { sources, cache: new TtlCache(), cacheTtlSeconds: 60 };
}

export function offer(o: Partial<Offer> & Pick<Offer, "titulo">, fonte: SourceId = "mercadolivre"): Offer {
  return { id: `${fonte}:${o.titulo}`, loja: "Loja X", fonte, link: `https://loja.example/${encodeURIComponent(o.titulo)}`, ...o };
}
