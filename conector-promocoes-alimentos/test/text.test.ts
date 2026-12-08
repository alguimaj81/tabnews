import { describe, expect, it } from "vitest";
import { matchesAll, pareceAlimento, parsePrecoBR, toNumber } from "../src/text.js";
import { parseQuantidade, precoPorUnidade } from "../src/unit-price.js";

describe("parsePrecoBR", () => {
  it.each([
    ["Café Pilão por R$ 15,90 no Mercado", 15.9],
    ["R$1.234,56", 1234.56],
    ["Só R$ 10 hoje", 10],
    ["R$ 7,5", 7.5],
    ["sem preço", undefined],
  ])("%s → %s", (t, esperado) => expect(parsePrecoBR(t)).toBe(esperado));
});

describe("toNumber", () => {
  it("aceita formatos de API e CSV", () => {
    expect(toNumber(12.9)).toBe(12.9);
    expect(toNumber("12.90")).toBe(12.9);
    expect(toNumber("1.234,50")).toBe(1234.5);
    expect(toNumber("BRL 19,99")).toBe(19.99);
    expect(toNumber("")).toBeUndefined();
    expect(toNumber(null)).toBeUndefined();
  });
});

describe("matchesAll", () => {
  it("ignora acentos e caixa e exige todas as palavras", () => {
    expect(matchesAll("Feijão Carioca Camil 1kg", "feijao carioca")).toBe(true);
    expect(matchesAll("Feijão Preto 1kg", "feijao carioca")).toBe(false);
    expect(matchesAll("qualquer", " ")).toBe(false);
  });
});

describe("pareceAlimento", () => {
  it("reconhece alimentos e ignora eletrônicos", () => {
    expect(pareceAlimento("Café em grãos 1kg com 30% OFF")).toBe(true);
    expect(pareceAlimento("Cerveja Heineken 350ml lata")).toBe(true);
    expect(pareceAlimento("Cafeteira elétrica 110V")).toBe(false);
    expect(pareceAlimento("Fone Bluetooth")).toBe(false);
  });
});

describe("preço por unidade", () => {
  it.each([
    ["Café Torrado 500g", { quantidade: 0.5, unidade: "kg" }],
    ["Arroz Branco 5 kg", { quantidade: 5, unidade: "kg" }],
    ["Azeite 500ml", { quantidade: 0.5, unidade: "L" }],
    ["Kit 6 Leite Integral 1L", { quantidade: 6, unidade: "L" }],
    ["Cerveja 12x 350ml", { quantidade: 4.2, unidade: "L" }],
    ["Refrigerante 2 litros pack com 6", { quantidade: 12, unidade: "L" }],
    ["Chocolate 90 gramas", { quantidade: 0.09, unidade: "kg" }],
  ])("%s", (titulo, esperado) => {
    const q = parseQuantidade(titulo)!;
    expect(q.unidade).toBe(esperado.unidade);
    expect(q.quantidade).toBeCloseTo(esperado.quantidade);
  });

  it("calcula R$/kg", () => {
    expect(precoPorUnidade("Café 500g", 15.9)).toEqual({ valor: 31.8, unidade: "kg" });
    expect(precoPorUnidade("Café", 15.9)).toBeUndefined();
    expect(precoPorUnidade("Café 500g", undefined)).toBeUndefined();
  });
});
