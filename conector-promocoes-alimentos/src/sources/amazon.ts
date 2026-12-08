import type { Config } from "../config.js";
import { fetchWithTimeout } from "../http-util.js";
import { makeOffer } from "../offer.js";
import { signV4 } from "../sigv4.js";
import type { Offer, Source } from "../types.js";
import { toNumber } from "../text.js";

const PATH = "/paapi5/searchitems";

/**
 * Amazon Product Advertising API 5.0 — SearchItems (Amazon.com.br).
 * Exige conta aprovada no Programa de Associados. Os links retornados já incluem a sua tag.
 */
export function createAmazonSource(cfg: Config): Source {
  const c = cfg.amazon;
  const ok = () => Boolean(c.accessKey && c.secretKey && c.partnerTag);
  return {
    id: "amazon",
    nome: "Amazon.com.br (Product Advertising API)",
    enabled: ok,
    status: () =>
      ok() ? `ativa (índice ${c.searchIndex})` : "desativada: configure AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY e AMAZON_PARTNER_TAG",
    async search({ termo, limite }, signal) {
      const body = JSON.stringify({
        Keywords: termo,
        SearchIndex: c.searchIndex,
        ItemCount: Math.min(Math.max(limite, 1), 10),
        PartnerTag: c.partnerTag,
        PartnerType: "Associates",
        Marketplace: c.marketplace,
        Resources: [
          "ItemInfo.Title",
          "Images.Primary.Medium",
          "Offers.Listings.Price",
          "Offers.Listings.SavingBasis",
          "Offers.Listings.DeliveryInfo.IsFreeShippingEligible",
        ],
      });
      const headers = signV4({
        method: "POST",
        host: c.host,
        path: PATH,
        headers: {
          "content-encoding": "amz-1.0",
          "content-type": "application/json; charset=utf-8",
          "x-amz-target": "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems",
        },
        body,
        accessKey: c.accessKey!,
        secretKey: c.secretKey!,
        region: c.region,
        service: "ProductAdvertisingAPI",
      });
      delete headers.host; // o fetch define o host sozinho
      const res = await fetchWithTimeout(`https://${c.host}${PATH}`, { method: "POST", headers, body }, cfg.requestTimeoutMs, signal);
      const data = (await res.json()) as any;
      return ((data.SearchResult?.Items ?? []) as any[])
        .map((it): Offer => {
          const listing = it.Offers?.Listings?.[0];
          return makeOffer({
            id: `amazon:${it.ASIN}`,
            titulo: String(it.ItemInfo?.Title?.DisplayValue ?? ""),
            preco: toNumber(listing?.Price?.Amount),
            precoOriginal: toNumber(listing?.SavingBasis?.Amount),
            loja: "Amazon.com.br",
            fonte: "amazon",
            link: String(it.DetailPageURL ?? ""),
            imagem: it.Images?.Primary?.Medium?.URL,
            freteGratis: listing?.DeliveryInfo?.IsFreeShippingEligible === true ? true : undefined,
          });
        })
        .filter((o) => o.titulo && o.link);
    },
  };
}
