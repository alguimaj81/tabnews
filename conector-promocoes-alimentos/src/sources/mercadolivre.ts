import type { Config } from "../config.js";
import { fetchWithTimeout, HttpError } from "../http-util.js";
import { makeOffer } from "../offer.js";
import type { Offer, Source } from "../types.js";
import { toNumber } from "../text.js";

/**
 * API oficial do Mercado Livre: GET /sites/{site}/search
 * Docs: https://developers.mercadolivre.com.br/pt_br/itens-e-buscas
 */
export function createMercadoLivreSource(cfg: Config): Source {
  const c = cfg.mercadoLivre;
  return {
    id: "mercadolivre",
    nome: "Mercado Livre",
    enabled: () => c.enabled,
    status: () =>
      !c.enabled
        ? "desativada (ML_ENABLED=false)"
        : c.accessToken
          ? "ativa, com token de acesso"
          : "ativa sem token; se a API responder 401/403, configure ML_ACCESS_TOKEN",
    async search({ termo, limite }, signal) {
      const url = new URL(`https://api.mercadolibre.com/sites/${encodeURIComponent(c.siteId)}/search`);
      url.searchParams.set("q", termo);
      if (c.categoryId) url.searchParams.set("category", c.categoryId);
      url.searchParams.set("limit", String(Math.min(Math.max(limite, 1), 50)));
      const headers: Record<string, string> = { accept: "application/json" };
      if (c.accessToken) headers.authorization = `Bearer ${c.accessToken}`;
      let res: Response;
      try {
        res = await fetchWithTimeout(url.toString(), { headers }, cfg.requestTimeoutMs, signal);
      } catch (err) {
        if (err instanceof HttpError && (err.status === 401 || err.status === 403) && !c.accessToken) {
          throw new Error(`${err.message} — a busca do Mercado Livre exige ML_ACCESS_TOKEN`);
        }
        throw err;
      }
      const data = (await res.json()) as { results?: any[] };
      return (data.results ?? []).map(
        (p): Offer =>
          makeOffer({
            id: `mercadolivre:${p.id}`,
            titulo: String(p.title ?? ""),
            preco: toNumber(p.price),
            precoOriginal: toNumber(p.original_price),
            loja: p.official_store_name ? `Mercado Livre · ${p.official_store_name}` : "Mercado Livre",
            fonte: "mercadolivre",
            link: String(p.permalink ?? ""),
            imagem: p.thumbnail ? String(p.thumbnail).replace(/^http:/, "https:") : undefined,
            freteGratis: p.shipping?.free_shipping === true ? true : undefined,
          }),
      ).filter((o) => o.titulo && o.link);
    },
  };
}
