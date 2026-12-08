import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/http.js";
import { makeOffer } from "../src/offer.js";
import { createMcpServer } from "../src/server.js";
import { deps, fakeSource, offer } from "./helpers.js";

const fonte = fakeSource("mercadolivre", [
  makeOffer(offer({ titulo: "Café Pilão 500g", preco: 15.9, precoOriginal: 19.9, link: "https://ml.example/cafe" })),
]);
const desativada = { ...fakeSource("amazon", []), enabled: () => false, status: () => "desativada: configure X" };
const D = deps([fonte, desativada]);

const textoDe = (r: any) => (r.content as { text: string }[])[0].text;

describe("ferramentas MCP (em memória)", () => {
  let client: Client;
  beforeAll(async () => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await createMcpServer(D).connect(a);
    client = new Client({ name: "teste", version: "1" });
    await client.connect(b);
  });

  it("expõe as 4 ferramentas", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["buscar_promocoes", "comparar_lista_compras", "listar_fontes", "ofertas_do_dia"]);
  });

  it("buscar_promocoes devolve preço, desconto, R$/kg e link", async () => {
    const t = textoDe(await client.callTool({ name: "buscar_promocoes", arguments: { produto: "café" } }));
    expect(t).toContain("Café Pilão 500g — R$ 15,90 (de R$ 19,90, -20%) · R$ 31,80/kg");
    expect(t).toContain("https://ml.example/cafe");
  });

  it("valida argumentos", async () => {
    const r = await client.callTool({ name: "buscar_promocoes", arguments: { produto: "c", fontes: ["inexistente"] } });
    expect(r.isError).toBe(true);
  });

  it("comparar_lista_compras e listar_fontes", async () => {
    const lista = textoDe(await client.callTool({ name: "comparar_lista_compras", arguments: { produtos: ["café", "arroz"] } }));
    expect(lista).toContain("Total estimado (sem frete): R$ 15,90");
    const fontes = textoDe(await client.callTool({ name: "listar_fontes", arguments: {} }));
    expect(fontes).toContain("⛔ desativada: configure X");
  });

  it("ofertas_do_dia sem feeds explica como configurar", async () => {
    const t = textoDe(await client.callTool({ name: "ofertas_do_dia", arguments: {} }));
    expect(t).toContain("RSS_FEEDS");
  });
});

describe("servidor HTTP", () => {
  let base: string;
  let fechar: () => void;
  beforeAll(async () => {
    const server = createApp(D, { authToken: "segredo" }).listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    fechar = () => server.close();
  });
  afterAll(() => fechar());

  it("/health responde sem autenticação", async () => {
    const r = await fetch(`${base}/health`);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ status: "ok", fontes: [{ id: "mercadolivre", habilitada: true }, { id: "amazon", habilitada: false }] });
  });

  it("/mcp recusa sem token", async () => {
    const r = await fetch(`${base}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(r.status).toBe(401);
    const g = await fetch(`${base}/mcp?token=segredo`);
    expect(g.status).toBe(405);
  });

  it.each([
    ["header Bearer", (u: string) => new StreamableHTTPClientTransport(new URL(`${u}/mcp`), { requestInit: { headers: { authorization: "Bearer segredo" } } })],
    ["?token= na URL", (u: string) => new StreamableHTTPClientTransport(new URL(`${u}/mcp?token=segredo`))],
  ])("cliente MCP real conecta com %s", async (_n, transporte) => {
    const client = new Client({ name: "teste-http", version: "1" });
    await client.connect(transporte(base));
    const r = await client.callTool({ name: "buscar_promocoes", arguments: { produto: "café" } });
    expect(textoDe(r)).toContain("Café Pilão 500g");
    await client.close();
  });
});
