import { normalize } from "./text.js";
import type { Unidade } from "./types.js";

const QTD = /(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|quilo|quilos|g|gr|grs|gramas?|l|lt|lts|litros?|ml)\b/;

function multiplicador(t: string): number {
  const padroes = [
    /(\d+)\s*x\s*\d/, // "6x 1L", "12 x 350ml"
    /\b(?:kit|pack|caixa|cx|fardo|combo|c\/)\s*(?:com\s*|c\/\s*)?(\d+)\b/,
    /\b(\d+)\s*(?:unidades|unid|uns|un|latas|garrafas|pacotes|pcts|sachês|saches)\b/,
  ];
  for (const p of padroes) {
    const m = t.match(p);
    if (m) {
      const n = Number(m[1]);
      if (n > 1 && n <= 200) return n;
    }
  }
  return 1;
}

/** Quantidade total do produto a partir do título: ex. "Café 500g" → 0.5 kg; "Kit 6 Leite 1L" → 6 L. */
export function parseQuantidade(titulo: string): { quantidade: number; unidade: Unidade } | undefined {
  const t = normalize(titulo);
  const m = t.match(QTD);
  if (!m) return undefined;
  const n = Number(m[1].replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const u = m[2];
  let quantidade: number;
  let unidade: Unidade;
  if (["kg", "kilo", "kilos", "quilo", "quilos"].includes(u)) [quantidade, unidade] = [n, "kg"];
  else if (u === "ml") [quantidade, unidade] = [n / 1000, "L"];
  else if (u.startsWith("l")) [quantidade, unidade] = [n, "L"];
  else [quantidade, unidade] = [n / 1000, "kg"];
  return { quantidade: quantidade * multiplicador(t), unidade };
}

export function precoPorUnidade(titulo: string, preco?: number) {
  if (preco === undefined || preco <= 0) return undefined;
  const q = parseQuantidade(titulo);
  if (!q) return undefined;
  return { valor: Math.round((preco / q.quantidade) * 100) / 100, unidade: q.unidade };
}
