import type { Config } from "../config.js";
import { fetchWithTimeout } from "../http-util.js";
import { makeOffer } from "../offer.js";
import type { Offer, Source } from "../types.js";
import { toNumber } from "../text.js";

/**
 * Lomadee (rede de afiliados): API de ofertas v3.
 * GET https://api.lomadee.com/v3/{appToken}/offer/_search?sourceId=...&keyword=...
 * Os links retornados já são links de afiliado.
 */
export function createLomadeeSource(cfg: Config): Source {
  const c = cfg.lomadee;
  const ok = () => Boolean(c.appToken && c.sourceId);
  return {
    id: "lomadee",
    nome: "Lomadee (afiliados: supermercados e varejo)",
    enabled: ok,
    status: () => (ok() ? "ativa" : "desativada: configure LOMADEE_APP_TOKEN e LOMADEE_SOURCE_ID"),
    async search({ termo, limite }, signal) {
      const url = new URL(`https://api.lomadee.com/v3/${encodeURIComponent(c.appToken!)}/offer/_search`);
      url.searchParams.set("sourceId", c.sourceId!);
      url.searchParams.set("keyword", termo);
      url.searchParams.set("size", String(Math.min(Math.max(limite, 1), 100)));
      const res = await fetchWithTimeout(url.toString(), { headers: { accept: "application/json" } }, cfg.requestTimeoutMs, signal);
      const data = (await res.json()) as { offers?: any[] };
      return (data.offers ?? []).map(
        (o): Offer =>
          makeOffer({
            id: `lomadee:${o.id}`,
            titulo: String(o.name ?? ""),
            preco: toNumber(o.price),
            precoOriginal: toNumber(o.priceFrom),
            descontoPct: toNumber(o.discount) || undefined,
            loja: String(o.store?.name ?? "Lomadee"),
            fonte: "lomadee",
            link: String(o.link ?? ""),
            imagem: o.thumbnail ? String(o.thumbnail) : undefined,
          }),
      ).filter((o) => o.titulo && o.link);
    },
  };
}
