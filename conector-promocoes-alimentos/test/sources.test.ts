import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "../src/cache.js";
import { createAmazonSource } from "../src/sources/amazon.js";
import { createAwinSource, parseAwinFeed } from "../src/sources/awin.js";
import { createLomadeeSource } from "../src/sources/lomadee.js";
import { createMercadoLivreSource } from "../src/sources/mercadolivre.js";
import { createRssSource, parseFeed } from "../src/sources/rss.js";
import { config, json, mockFetch } from "./helpers.js";

afterEach(() => vi.unstubAllGlobals());
const q = { termo: "café", limite: 10 };

describe("Mercado Livre", () => {
  it("monta a URL, envia token e converte resultados", async () => {
    const f = mockFetch({
      "api.mercadolibre.com": () =>
        json({
          results: [
            {
              id: "MLB1",
              title: "Café Pilão Tradicional 500g",
              price: 15.9,
              original_price: 19.9,
              permalink: "https://produto.mercadolivre.com.br/MLB-1",
              thumbnail: "http://http2.mlstatic.com/a.jpg",
              shipping: { free_shipping: true },
            },
            { id: "MLB2", title: "", price: 1, permalink: "x" },
          ],
        }),
    });
    const src = createMercadoLivreSource(config({ ML_ENABLED: "true", ML_ACCESS_TOKEN: "tok" }));
    const [o, ...resto] = await src.search(q);
    expect(resto).toHaveLength(0);
    expect(o).toMatchObject({
      id: "mercadolivre:MLB1",
      preco: 15.9,
      precoOriginal: 19.9,
      descontoPct: 20,
      freteGratis: true,
      imagem: "https://http2.mlstatic.com/a.jpg",
      precoPorUnidade: { valor: 31.8, unidade: "kg" },
    });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    const u = new URL(url);
    expect(u.pathname).toBe("/sites/MLB/search");
    expect(u.searchParams.get("q")).toBe("café");
    expect(u.searchParams.get("category")).toBe("MLB1403");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("explica que falta token quando a API recusa", async () => {
    mockFetch({ "api.mercadolibre.com": () => json({ message: "forbidden" }, 403) });
    const src = createMercadoLivreSource(config({ ML_ENABLED: "true" }));
    await expect(src.search(q)).rejects.toThrow(/ML_ACCESS_TOKEN/);
  });

  it("pode ser desativada", () => {
    expect(createMercadoLivreSource(config()).enabled()).toBe(false);
  });
});

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Promos BR</title>
<item><title>Café Melitta 500g por R$ 14,99</title><link>https://promo.example/1</link><guid>1</guid><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title><![CDATA[Cafeteira Elétrica R$ 99,00]]></title><link>https://promo.example/2</link><pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Cerveja 12x 350ml</title><description>&lt;p&gt;Só R$ 39,90&lt;/p&gt;</description><link>https://promo.example/3</link><pubDate>Tue, 08 Dec 2026 12:00:00 GMT</pubDate></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Ofertas</title>
<entry><id>a1</id><title>Azeite 500ml R$ 29,90</title><link rel="alternate" href="https://atom.example/a1"/><updated>2026-12-08T09:00:00Z</updated></entry>
</feed>`;

describe("RSS", () => {
  it("lê RSS 2.0 com preço no título ou na descrição", () => {
    const itens = parseFeed(RSS, "https://www.promo.example/feed");
    expect(itens).toHaveLength(3);
    expect(itens[0]).toMatchObject({ titulo: "Café Melitta 500g por R$ 14,99", preco: 14.99, loja: "Promos BR", fonte: "rss" });
    expect(itens[2].preco).toBe(39.9);
    expect(itens[2].publicadoEm).toBe("2026-12-08T12:00:00.000Z");
  });

  it("lê Atom", () => {
    const [o] = parseFeed(ATOM, "https://atom.example/feed");
    expect(o).toMatchObject({ link: "https://atom.example/a1", preco: 29.9, loja: "Atom Ofertas" });
  });

  it("rejeita conteúdo que não é feed", () => {
    expect(() => parseFeed("<html></html>", "https://x.example")).toThrow(/não é um feed/);
  });

  it("busca por termo, lista só alimentos em latest e usa cache", async () => {
    const f = mockFetch({
      "promo.example": () => new Response(RSS),
      "atom.example": () => new Response(ATOM),
    });
    const src = createRssSource(config({ RSS_FEEDS: "https://promo.example/feed, https://atom.example/feed" }), new TtlCache());
    expect(src.enabled()).toBe(true);
    const cafe = await src.search({ termo: "cafe", limite: 10 });
    expect(cafe.map((o) => o.link).sort()).toEqual(["https://promo.example/1", "https://promo.example/2"]);
    const latest = await src.latest!(10);
    expect(latest.map((o) => o.link)).toEqual(["https://promo.example/3", "https://atom.example/a1", "https://promo.example/1"]);
    expect(f).toHaveBeenCalledTimes(2); // segunda consulta veio do cache
  });

  it("um feed quebrado não derruba os outros", async () => {
    mockFetch({ "promo.example": () => new Response(RSS), "ruim.example": () => new Response("x", { status: 500 }) });
    const src = createRssSource(config({ RSS_FEEDS: "https://promo.example/f,https://ruim.example/f" }), new TtlCache());
    expect(await src.search({ termo: "cerveja", limite: 5 })).toHaveLength(1);
  });
});

describe("Lomadee", () => {
  it("fica desativada sem credenciais", () => {
    expect(createLomadeeSource(config()).enabled()).toBe(false);
  });

  it("consulta a API e não vaza o token em erros", async () => {
    const f = mockFetch({
      "api.lomadee.com": (u) =>
        u.searchParams.get("keyword") === "erro"
          ? new Response("falhou", { status: 500 })
          : json({
              offers: [
                { id: 9, name: "Arroz Tio João 5kg", price: 24.9, priceFrom: 29.9, link: "https://redir.lomadee.com/9", store: { name: "Carrefour" } },
              ],
            }),
    });
    const src = createLomadeeSource(config({ LOMADEE_APP_TOKEN: "SEGREDO", LOMADEE_SOURCE_ID: "123" }));
    const [o] = await src.search({ termo: "arroz", limite: 5 });
    expect(o).toMatchObject({ loja: "Carrefour", preco: 24.9, descontoPct: 17, precoPorUnidade: { valor: 4.98, unidade: "kg" } });
    const u = new URL(f.mock.calls[0][0] as string);
    expect(u.pathname).toBe("/v3/SEGREDO/offer/_search");
    expect(u.searchParams.get("sourceId")).toBe("123");
    const erro = await src.search({ termo: "erro", limite: 5 }).catch((e: Error) => e.message);
    expect(erro).toContain("HTTP 500");
    expect(erro).not.toContain("SEGREDO");
  });
});

const CSV = `aw_product_id,product_name,search_price,rrp_price,aw_deep_link,merchant_name,category_name,aw_image_url
1,Café Orfeu 250g,"22.90",29.90,https://awin1.com/c?p=1,Empório,Alimentos,https://img/1.jpg
2,Chá Verde 20 sachês,9.50,,https://awin1.com/c?p=2,Empório,Alimentos,
3,Caneca de Café,35.00,,https://awin1.com/c?p=3,Casa,Utilidades,
`;

describe("Awin", () => {
  it("lê CSV puro e gzip", () => {
    for (const buf of [Buffer.from(CSV), gzipSync(Buffer.from(CSV))]) {
      const itens = parseAwinFeed(buf);
      expect(itens).toHaveLength(3);
      expect(itens[0]).toMatchObject({ preco: 22.9, precoOriginal: 29.9, descontoPct: 23, loja: "Empório", imagem: "https://img/1.jpg" });
    }
  });

  it("detecta delimitador ponto e vírgula", () => {
    const itens = parseAwinFeed(Buffer.from(CSV.replace(/,/g, ";").replace(/"22.90"/, "22.90")));
    expect(itens[0].preco).toBe(22.9);
  });

  it("busca no catálogo em memória ordenando por preço", async () => {
    mockFetch({ "feeds.example": () => new Response(CSV) });
    const src = createAwinSource(config({ AWIN_FEED_URLS: "https://feeds.example/f.csv" }), new TtlCache());
    const r = await src.search({ termo: "café", limite: 10 });
    expect(r.map((o) => o.preco)).toEqual([22.9, 35]);
  });
});

describe("Amazon", () => {
  const env = { AMAZON_ACCESS_KEY: "AK", AMAZON_SECRET_KEY: "SK", AMAZON_PARTNER_TAG: "tag-20" };

  it("assina a requisição e converte itens", async () => {
    const f = mockFetch({
      "webservices.amazon.com.br": () =>
        json({
          SearchResult: {
            Items: [
              {
                ASIN: "B01",
                DetailPageURL: "https://www.amazon.com.br/dp/B01?tag=tag-20",
                ItemInfo: { Title: { DisplayValue: "Café 3 Corações 500g" } },
                Offers: { Listings: [{ Price: { Amount: 18.5 }, SavingBasis: { Amount: 21 } }] },
                Images: { Primary: { Medium: { URL: "https://m.media-amazon.com/1.jpg" } } },
              },
            ],
          },
        }),
    });
    const src = createAmazonSource(config(env));
    expect(src.enabled()).toBe(true);
    const [o] = await src.search(q);
    expect(o).toMatchObject({ id: "amazon:B01", preco: 18.5, descontoPct: 12, loja: "Amazon.com.br" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://webservices.amazon.com.br/paapi5/searchitems");
    const h = init.headers as Record<string, string>;
    expect(h.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/us-east-1\/ProductAdvertisingAPI\/aws4_request/);
    expect(h["x-amz-target"]).toBe("com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems");
    expect(JSON.parse(init.body as string)).toMatchObject({ Keywords: "café", PartnerTag: "tag-20", Marketplace: "www.amazon.com.br", ItemCount: 10 });
  });

  it("fica desativada sem credenciais", () => {
    expect(createAmazonSource(config({ AMAZON_ACCESS_KEY: "AK" })).enabled()).toBe(false);
  });
});

describe("timeout", () => {
  it("vira mensagem clara", async () => {
    vi.stubGlobal("fetch", (_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener("abort", () => rej(init.signal!.reason))));
    const src = createLomadeeSource(config({ LOMADEE_APP_TOKEN: "t", LOMADEE_SOURCE_ID: "1", REQUEST_TIMEOUT_MS: "20" }));
    await expect(src.search(q)).rejects.toThrow("tempo esgotado ao consultar api.lomadee.com");
  });
});
