export const SOURCE_IDS = ["mercadolivre", "rss", "lomadee", "awin", "amazon"] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export type Unidade = "kg" | "L" | "un";

export interface Offer {
  /** Identificador único: "<fonte>:<id na fonte>" */
  id: string;
  titulo: string;
  /** Preço em reais. Ausente quando a fonte não informa (ex.: alguns feeds RSS). */
  preco?: number;
  precoOriginal?: number;
  descontoPct?: number;
  loja: string;
  fonte: SourceId;
  link: string;
  imagem?: string;
  freteGratis?: boolean;
  publicadoEm?: string;
  precoPorUnidade?: { valor: number; unidade: Unidade };
}

export interface SearchQuery {
  termo: string;
  limite: number;
}

export interface Source {
  id: SourceId;
  nome: string;
  /** A fonte está configurada e pode ser consultada? */
  enabled(): boolean;
  /** Texto curto para o usuário: situação da fonte e como habilitá-la. */
  status(): string;
  search(query: SearchQuery, signal?: AbortSignal): Promise<Offer[]>;
  /** Ofertas mais recentes, sem termo de busca (só fontes de feed). */
  latest?(limite: number, signal?: AbortSignal): Promise<Offer[]>;
}
