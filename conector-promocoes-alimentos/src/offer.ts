import type { Offer } from "./types.js";
import { precoPorUnidade } from "./unit-price.js";

/** Monta uma oferta completando desconto e preço por kg/L. */
export function makeOffer(o: Omit<Offer, "descontoPct" | "precoPorUnidade"> & { descontoPct?: number }): Offer {
  const preco = o.preco !== undefined && o.preco > 0 ? o.preco : undefined;
  const precoOriginal = o.precoOriginal && preco && o.precoOriginal > preco ? o.precoOriginal : undefined;
  const descontoPct =
    o.descontoPct ?? (precoOriginal && preco ? Math.round((1 - preco / precoOriginal) * 100) : undefined);
  const offer: Offer = { ...o, preco, precoOriginal, descontoPct };
  const ppu = precoPorUnidade(o.titulo, preco);
  if (ppu) offer.precoPorUnidade = ppu;
  for (const k of Object.keys(offer) as (keyof Offer)[]) if (offer[k] === undefined) delete offer[k];
  return offer;
}
