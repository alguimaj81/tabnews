import { XMLParser } from "fast-xml-parser";
import type { TtlCache } from "../cache.js";
import type { Config } from "../config.js";
import { fetchWithTimeout } from "../http-util.js";
import { makeOffer } from "../offer.js";
import type { Offer, Source } from "../types.js";
import { matchesAll, pareceAlimento, parsePrecoBR, stripHtml } from "../text.js";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

const arr = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const txt = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : v && typeof v === "object" && "#text" in v ? String((v as any)["#text"]) : "";

/** Converte RSS 2.0 ou Atom em ofertas. Exportada para testes. */
export function parseFeed(xml: string, feedUrl: string): Offer[] {
  const doc = parser.parse(xml);
  const host = new URL(feedUrl).hostname.replace(/^www\./, "");
  const out: Offer[] = [];

  if (doc.rss?.channel) {
    const canal = doc.rss.channel;
    const loja = txt(canal.title) || host;
    for (const it of arr<any>(canal.item)) {
      const titulo = stripHtml(txt(it.title));
      const descricao = stripHtml(txt(it.description));
      const link = txt(it.link).trim();
      if (!titulo || !link) continue;
      out.push(
        makeOffer({
          id: `rss:${txt(it.guid) || link}`,
          titulo,
          preco: parsePrecoBR(titulo) ?? parsePrecoBR(descricao),
          loja,
          fonte: "rss",
          link,
          publicadoEm: toIso(txt(it.pubDate)),
        }),
      );
    }
  } else if (doc.feed) {
    const loja = txt(doc.feed.title) || host;
    for (const e of arr<any>(doc.feed.entry)) {
      const titulo = stripHtml(txt(e.title));
      const links = arr<any>(e.link);
      const alt = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
      const link = (alt?.["@_href"] ?? txt(alt)).trim();
      if (!titulo || !link) continue;
      const resumo = stripHtml(txt(e.summary) || txt(e.content));
      out.push(
        makeOffer({
          id: `rss:${txt(e.id) || link}`,
          titulo,
          preco: parsePrecoBR(titulo) ?? parsePrecoBR(resumo),
          loja,
          fonte: "rss",
          link,
          publicadoEm: toIso(txt(e.updated) || txt(e.published)),
        }),
      );
    }
  } else {
    throw new Error(`conteúdo de ${host} não é um feed RSS/Atom`);
  }
  return out;
}

function toIso(d: string): string | undefined {
  if (!d) return undefined;
  const t = Date.parse(d);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

/**
 * Feeds RSS/Atom de agregadores de promoções (configurados em RSS_FEEDS).
 * A busca filtra os itens pelo termo; `latest` lista os mais recentes que parecem alimentos.
 */
export function createRssSource(cfg: Config, cache: TtlCache): Source {
  const feeds = cfg.rss.feeds;

  async function todos(signal?: AbortSignal): Promise<Offer[]> {
    const resultados = await Promise.allSettled(
      feeds.map((url) =>
        cache.getOrSet(`feed:${url}`, cfg.cacheTtlSeconds, async () => {
          const res = await fetchWithTimeout(
            url,
            { headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" } },
            cfg.requestTimeoutMs,
            signal,
          );
          return parseFeed(await res.text(), url);
        }),
      ),
    );
    const ok = resultados.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    const falhas = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    if (ok.length === 0 && falhas.length > 0) {
      throw new Error(falhas.map((f) => (f.reason as Error).message).join("; "));
    }
    return ok;
  }

  const recentesPrimeiro = (a: Offer, b: Offer) => (b.publicadoEm ?? "").localeCompare(a.publicadoEm ?? "");

  return {
    id: "rss",
    nome: "Feeds de promoções (RSS)",
    enabled: () => feeds.length > 0,
    status: () =>
      feeds.length > 0
        ? `ativa, ${feeds.length} feed(s): ${feeds.map((f) => new URL(f).hostname).join(", ")}`
        : "desativada: configure RSS_FEEDS com URLs de feeds RSS/Atom",
    async search({ termo, limite }, signal) {
      return (await todos(signal))
        .filter((o) => matchesAll(o.titulo, termo))
        .sort(recentesPrimeiro)
        .slice(0, limite);
    },
    async latest(limite, signal) {
      return (await todos(signal))
        .filter((o) => pareceAlimento(o.titulo))
        .sort(recentesPrimeiro)
        .slice(0, limite);
    },
  };
}
