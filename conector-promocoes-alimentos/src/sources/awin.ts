import { gunzipSync } from "node:zlib";
import { parse } from "csv-parse/sync";
import type { TtlCache } from "../cache.js";
import type { Config } from "../config.js";
import { fetchWithTimeout } from "../http-util.js";
import { makeOffer } from "../offer.js";
import type { Offer, Source } from "../types.js";
import { matchesAll, toNumber } from "../text.js";

/** Converte um feed de produtos da Awin (CSV, opcionalmente gzip) em ofertas. Exportada para testes. */
export function parseAwinFeed(buf: Buffer): Offer[] {
  const raw = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf;
  const texto = raw.toString("utf8");
  const primeiraLinha = texto.slice(0, texto.indexOf("\n"));
  const delimiter = [",", ";", "|", "\t"].sort((a, b) => primeiraLinha.split(b).length - primeiraLinha.split(a).length)[0];
  const linhas = parse(texto, {
    columns: true,
    bom: true,
    delimiter,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: true,
  }) as Record<string, string>[];
  return linhas
    .map((r) => {
      const precoOriginal = toNumber(r.rrp_price) ?? toNumber(r.product_price_old);
      return makeOffer({
        id: `awin:${r.aw_product_id || r.merchant_product_id || r.aw_deep_link}`,
        titulo: [r.product_name, r.category_name ? `(${r.category_name})` : ""].join(" ").trim(),
        preco: toNumber(r.search_price) ?? toNumber(r.store_price),
        precoOriginal,
        loja: r.merchant_name || "Awin",
        fonte: "awin",
        link: r.aw_deep_link || r.merchant_deep_link || "",
        imagem: r.aw_image_url || r.merchant_image_url || undefined,
      });
    })
    .filter((o) => o.titulo && o.link);
}

/**
 * Awin (rede de afiliados): feeds de produtos (CSV) baixados periodicamente e pesquisados em memória.
 * Gere a URL do feed no painel da Awin (Toolbox → Create-a-Feed) filtrando categorias de alimentos.
 */
export function createAwinSource(cfg: Config, cache: TtlCache): Source {
  const urls = cfg.awin.feedUrls;

  async function catalogo(signal?: AbortSignal): Promise<Offer[]> {
    const r = await Promise.allSettled(
      urls.map((url, i) =>
        cache.getOrSet(`awin:${url}`, cfg.awin.cacheTtlSeconds, async () => {
          // Feeds podem ser grandes: timeout maior que o normal
          const res = await fetchWithTimeout(url, {}, Math.max(cfg.requestTimeoutMs, 60_000), signal).catch((e: Error) => {
            throw new Error(`feed Awin #${i + 1}: ${e.message}`);
          });
          return parseAwinFeed(Buffer.from(await res.arrayBuffer()));
        }),
      ),
    );
    const ok = r.flatMap((x) => (x.status === "fulfilled" ? x.value : []));
    const falhas = r.filter((x): x is PromiseRejectedResult => x.status === "rejected");
    if (ok.length === 0 && falhas.length) throw new Error(falhas.map((f) => (f.reason as Error).message).join("; "));
    return ok;
  }

  return {
    id: "awin",
    nome: "Awin (afiliados: feeds de produtos)",
    enabled: () => urls.length > 0,
    status: () => (urls.length ? `ativa, ${urls.length} feed(s)` : "desativada: configure AWIN_FEED_URLS"),
    async search({ termo, limite }, signal) {
      return (await catalogo(signal))
        .filter((o) => matchesAll(o.titulo, termo))
        .sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity))
        .slice(0, limite);
    },
  };
}
