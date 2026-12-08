export function normalize(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function words(s: string): string[] {
  return normalize(s).split(/[^a-z0-9]+/).filter(Boolean);
}

/** Todas as palavras do termo (com 2+ letras) aparecem no texto? Ignora acentos e caixa. */
export function matchesAll(texto: string, termo: string): boolean {
  const alvo = normalize(texto);
  const partes = words(termo).filter((w) => w.length >= 2);
  return partes.length > 0 && partes.every((p) => alvo.includes(p));
}

/** Extrai o primeiro preço no formato brasileiro ("R$ 1.234,56", "R$12,90", "R$ 10"). */
export function parsePrecoBR(texto: string): number | undefined {
  const m = texto.match(/R\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?/);
  if (!m) return undefined;
  const inteiro = m[1].replace(/\./g, "");
  const centavos = (m[2] ?? "0").padEnd(2, "0");
  return Number(`${inteiro}.${centavos}`);
}

/** Converte número vindo de API/CSV ("12.90", "12,90", 12.9) em number. */
export function toNumber(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string" || !v.trim()) return undefined;
  let s = v.trim().replace(/[^\d.,-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

const FOOD_KEYWORDS = new Set(
  [
    "alimento", "alimentos", "mercado", "supermercado", "despensa", "arroz", "feijao", "cafe", "cafes",
    "leite", "azeite", "oleo", "acucar", "farinha", "macarrao", "massa", "chocolate", "chocolates",
    "biscoito", "biscoitos", "bolacha", "cereal", "aveia", "granola", "achocolatado", "cha", "mel",
    "pao", "queijo", "manteiga", "margarina", "iogurte", "requeijao", "carne", "frango", "peixe",
    "atum", "sardinha", "ovos", "molho", "tempero", "sal", "temperos", "castanha", "castanhas",
    "amendoim", "whey", "proteina", "barra", "barrinha", "suco", "sucos", "refrigerante",
    "refrigerantes", "agua", "cerveja", "cervejas", "vinho", "vinhos", "energetico", "capsula",
    "capsulas", "leite", "fruta", "frutas", "legumes", "verduras", "congelado", "congelados",
    "snack", "snacks", "salgadinho", "doce", "doces", "geleia", "pipoca", "milho", "ervilha",
    "lentilha", "grao", "graos", "polpa", "sorvete", "nutella", "papinha", "bebida", "bebidas",
  ].map(normalize),
);

export function pareceAlimento(texto: string): boolean {
  return words(texto).some((w) => FOOD_KEYWORDS.has(w));
}
