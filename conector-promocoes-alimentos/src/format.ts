import type { BuscaResultado, ErroFonte, ItemLista } from "./aggregate.js";
import type { Offer } from "./types.js";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (v: number) => brl.format(v).replace(/ /g, " ");

export function formatOffer(o: Offer, n?: number): string {
  const preco = o.preco !== undefined ? reais(o.preco) : "preço no link";
  const extras: string[] = [];
  if (o.precoOriginal) extras.push(`de ${reais(o.precoOriginal)}`);
  if (o.descontoPct) extras.push(`-${o.descontoPct}%`);
  let linha = `${n !== undefined ? `${n}. ` : ""}${o.titulo} — ${preco}`;
  if (extras.length) linha += ` (${extras.join(", ")})`;
  if (o.precoPorUnidade) linha += ` · ${reais(o.precoPorUnidade.valor)}/${o.precoPorUnidade.unidade}`;
  const info = [`Loja: ${o.loja}`];
  if (o.freteGratis) info.push("frete grátis");
  if (o.publicadoEm) info.push(`publicado em ${o.publicadoEm.slice(0, 10)}`);
  return `${linha}\n   ${info.join(" · ")}\n   ${o.link}`;
}

function formatErros(erros: ErroFonte[]): string {
  return erros.length ? `\n\nFontes com erro (resultados podem estar incompletos):\n${erros.map((e) => `- ${e.fonte}: ${e.mensagem}`).join("\n")}` : "";
}

export function formatBusca(r: BuscaResultado, titulo: string): string {
  if (r.fontesConsultadas.length === 0) {
    return "Nenhuma fonte de promoções está habilitada. Use a ferramenta listar_fontes para ver como configurar.";
  }
  const cab = `${titulo} — ${r.ofertas.length} oferta(s). Fontes consultadas: ${r.fontesConsultadas.join(", ")}.`;
  const corpo = r.ofertas.length ? r.ofertas.map((o, i) => formatOffer(o, i + 1)).join("\n\n") : "Nenhuma oferta encontrada.";
  return `${cab}\n\n${corpo}${formatErros(r.erros)}\n\nPreços e estoque mudam rápido: confirme no site antes de comprar.`;
}

export function formatLista(itens: ItemLista[], total: number): string {
  const blocos = itens.map((i) => {
    if (!i.melhor) return `• ${i.produto}: nenhuma oferta com preço encontrada.`;
    const alt = i.alternativas.length
      ? `\n   Alternativas: ${i.alternativas.map((a) => `${a.loja} ${reais(a.preco!)}`).join("; ")}`
      : "";
    return `• ${i.produto}\n   ${formatOffer(i.melhor).replace(/\n/g, "\n   ")}${alt}`;
  });
  const erros = itens.flatMap((i) => i.erros);
  const unicos = [...new Map(erros.map((e) => [e.fonte + e.mensagem, e])).values()];
  return `Melhor preço por item:\n\n${blocos.join("\n\n")}\n\nTotal estimado (sem frete): ${reais(total)}${formatErros(unicos)}`;
}
