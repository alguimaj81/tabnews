import { describe, expect, it } from "vitest";
import { buscarPromocoes, compararLista, ofertasDoDia } from "../src/aggregate.js";
import { formatBusca, formatLista } from "../src/format.js";
import { makeOffer } from "../src/offer.js";
import { deps, fakeSource, offer } from "./helpers.js";

const ml = fakeSource("mercadolivre", [
  makeOffer(offer({ titulo: "Café A 500g", preco: 20, precoOriginal: 25 })),
  makeOffer(offer({ titulo: "Café B 1kg", preco: 30 })),
  makeOffer(offer({ titulo: "Arroz 5kg", preco: 25 })),
]);
const amz = fakeSource("amazon", [
  makeOffer(offer({ titulo: "Café C 250g", preco: 12, precoOriginal: 24 }, "amazon")),
  // mesmo link de uma oferta do ML → duplicada
  { ...makeOffer(offer({ titulo: "Café A 500g", preco: 20 })), id: "amazon:dup", fonte: "amazon" },
]);
const quebrada = fakeSource("lomadee", new Error("HTTP 500 em api.lomadee.com"));

describe("buscarPromocoes", () => {
  it("junta fontes, remove duplicadas e ordena por preço", async () => {
    const r = await buscarPromocoes(deps([ml, amz]), { termo: "café" });
    expect(r.ofertas.map((o) => o.preco)).toEqual([12, 20, 30]);
    expect(r.fontesConsultadas).toEqual(["Fonte mercadolivre", "Fonte amazon"]);
  });

  it("ordena por preço unitário e por desconto", async () => {
    const d = deps([ml, amz]);
    const unit = await buscarPromocoes(d, { termo: "café", ordenarPor: "preco_unitario" });
    expect(unit.ofertas.map((o) => o.precoPorUnidade?.valor)).toEqual([30, 40, 48]);
    const desc = await buscarPromocoes(d, { termo: "café", ordenarPor: "desconto" });
    expect(desc.ofertas[0].descontoPct).toBe(50);
  });

  it("aplica preço máximo, limite e filtro de fontes", async () => {
    const d = deps([ml, amz]);
    expect((await buscarPromocoes(d, { termo: "café", precoMax: 20 })).ofertas).toHaveLength(2);
    expect((await buscarPromocoes(d, { termo: "café", limite: 1 })).ofertas).toHaveLength(1);
    const so = await buscarPromocoes(d, { termo: "café", fontes: ["amazon"] });
    expect(so.ofertas.every((o) => o.fonte === "amazon")).toBe(true);
  });

  it("isola falhas de uma fonte", async () => {
    const r = await buscarPromocoes(deps([ml, quebrada]), { termo: "café" });
    expect(r.ofertas).toHaveLength(2);
    expect(r.erros).toEqual([{ fonte: "Fonte lomadee", mensagem: "HTTP 500 em api.lomadee.com" }]);
    expect(formatBusca(r, "Teste")).toContain("Fontes com erro");
  });

  it("usa cache por fonte e termo", async () => {
    const d = deps([ml]);
    await buscarPromocoes(d, { termo: "Café" });
    await buscarPromocoes(d, { termo: "cafe" });
    expect(ml.search).toHaveBeenCalledTimes(1);
  });

  it("avisa quando nenhuma fonte está habilitada", async () => {
    const r = await buscarPromocoes(deps([]), { termo: "café" });
    expect(formatBusca(r, "x")).toMatch(/Nenhuma fonte/);
  });
});

describe("compararLista", () => {
  it("escolhe o mais barato de cada item e soma", async () => {
    const r = await compararLista(deps([ml, amz]), ["café", "arroz", "feijão"]);
    expect(r.itens.map((i) => i.melhor?.preco)).toEqual([12, 25, undefined]);
    expect(r.total).toBe(37);
    const txt = formatLista(r.itens, r.total);
    expect(txt).toContain("feijão: nenhuma oferta");
    expect(txt).toMatch(/Total estimado \(sem frete\): R\$ 37,00/);
  });
});

describe("ofertasDoDia", () => {
  it("usa só fontes com latest e filtra por palavra", async () => {
    const feed = fakeSource("rss", [], {
      latest: async () => [
        makeOffer(offer({ titulo: "Cerveja 350ml", publicadoEm: "2026-12-08T10:00:00Z" }, "rss")),
        makeOffer(offer({ titulo: "Café 500g", publicadoEm: "2026-12-08T12:00:00Z" }, "rss")),
      ],
    });
    const todos = await ofertasDoDia(deps([ml, feed]), 10);
    expect(todos.ofertas.map((o) => o.titulo)).toEqual(["Café 500g", "Cerveja 350ml"]);
    expect(todos.fontesConsultadas).toEqual(["Fonte rss"]);
    const filtrado = await ofertasDoDia(deps([feed]), 10, "cerveja");
    expect(filtrado.ofertas).toHaveLength(1);
  });
});
