import type { TtlCache } from "./cache.js";
import { normalize } from "./text.js";
import type { Offer, Source, SourceId } from "./types.js";

export type Ordenacao = "preco" | "preco_unitario" | "desconto";

export interface BuscaOpcoes {
  termo: string;
  precoMax?: number;
  fontes?: SourceId[];
  limite?: number;
  ordenarPor?: Ordenacao;
}

export interface ErroFonte {
  fonte: string;
  mensagem: string;
}

export interface BuscaResultado {
  ofertas: Offer[];
  erros: ErroFonte[];
  fontesConsultadas: string[];
}

export interface Deps {
  sources: Source[];
  cache: TtlCache;
  cacheTtlSeconds: number;
}

const porPreco = (a: Offer, b: Offer) => (a.preco ?? Infinity) - (b.preco ?? Infinity);

const comparadores: Record<Ordenacao, (a: Offer, b: Offer) => number> = {
  preco: porPreco,
  preco_unitario: (a, b) =>
    (a.precoPorUnidade?.valor ?? Infinity) - (b.precoPorUnidade?.valor ?? Infinity) || porPreco(a, b),
  desconto: (a, b) => (b.descontoPct ?? -1) - (a.descontoPct ?? -1) || porPreco(a, b),
};

export function fontesAtivas(sources: Source[], filtro?: SourceId[]): Source[] {
  return sources.filter((s) => s.enabled() && (!filtro?.length || filtro.includes(s.id)));
}

/** Consulta as fontes em paralelo, junta, remove duplicadas, filtra e ordena. Falha de uma fonte não derruba as outras. */
export async function buscarPromocoes(deps: Deps, opts: BuscaOpcoes): Promise<BuscaResultado> {
  const limite = opts.limite ?? 15;
  const porFonte = Math.min(50, Math.max(limite, 10));
  const termo = opts.termo.trim();
  const ativas = fontesAtivas(deps.sources, opts.fontes);

  const resultados = await Promise.allSettled(
    ativas.map((s) =>
      deps.cache.getOrSet(`busca:${s.id}:${normalize(termo)}:${porFonte}`, deps.cacheTtlSeconds, () =>
        s.search({ termo, limite: porFonte }),
      ),
    ),
  );

  const erros: ErroFonte[] = [];
  const vistos = new Set<string>();
  const ofertas: Offer[] = [];
  resultados.forEach((r, i) => {
    if (r.status === "rejected") {
      erros.push({ fonte: ativas[i].nome, mensagem: (r.reason as Error)?.message ?? String(r.reason) });
      return;
    }
    for (const o of r.value) {
      if (vistos.has(o.link) || vistos.has(o.id)) continue;
      vistos.add(o.link);
      vistos.add(o.id);
      ofertas.push(o);
    }
  });

  const filtradas = opts.precoMax !== undefined ? ofertas.filter((o) => o.preco !== undefined && o.preco <= opts.precoMax!) : ofertas;
  filtradas.sort(comparadores[opts.ordenarPor ?? "preco"]);
  return { ofertas: filtradas.slice(0, limite), erros, fontesConsultadas: ativas.map((s) => s.nome) };
}

export interface ItemLista {
  produto: string;
  melhor?: Offer;
  alternativas: Offer[];
  erros: ErroFonte[];
}

/** Para cada produto da lista, a oferta mais barata (por kg/L quando possível). */
export async function compararLista(deps: Deps, produtos: string[], fontes?: SourceId[]): Promise<{ itens: ItemLista[]; total: number }> {
  const itens = await Promise.all(
    produtos.map(async (produto): Promise<ItemLista> => {
      const r = await buscarPromocoes(deps, { termo: produto, fontes, limite: 10, ordenarPor: "preco" });
      const comPreco = r.ofertas.filter((o) => o.preco !== undefined);
      return { produto, melhor: comPreco[0], alternativas: comPreco.slice(1, 3), erros: r.erros };
    }),
  );
  const total = Math.round(itens.reduce((s, i) => s + (i.melhor?.preco ?? 0), 0) * 100) / 100;
  return { itens, total };
}

/** Ofertas recentes de alimentos vindas dos feeds (fontes com `latest`). */
export async function ofertasDoDia(deps: Deps, limite: number, filtro?: string): Promise<BuscaResultado> {
  const ativas = deps.sources.filter((s) => s.enabled() && s.latest);
  const erros: ErroFonte[] = [];
  const ofertas: Offer[] = [];
  const r = await Promise.allSettled(ativas.map((s) => s.latest!(filtro ? 200 : limite)));
  r.forEach((x, i) =>
    x.status === "fulfilled" ? ofertas.push(...x.value) : erros.push({ fonte: ativas[i].nome, mensagem: (x.reason as Error).message }),
  );
  const f = filtro ? normalize(filtro) : undefined;
  const filtradas = f ? ofertas.filter((o) => normalize(o.titulo).includes(f)) : ofertas;
  filtradas.sort((a, b) => (b.publicadoEm ?? "").localeCompare(a.publicadoEm ?? ""));
  return { ofertas: filtradas.slice(0, limite), erros, fontesConsultadas: ativas.map((s) => s.nome) };
}
