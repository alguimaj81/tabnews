import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buscarPromocoes, compararLista, type Deps, ofertasDoDia } from "./aggregate.js";
import { formatBusca, formatLista } from "./format.js";
import { SOURCE_IDS } from "./types.js";

const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

export function createMcpServer(deps: Deps): McpServer {
  const server = new McpServer({ name: "promocoes-alimentos", version: "1.0.0" });
  const fontesSchema = z
    .array(z.enum(SOURCE_IDS))
    .optional()
    .describe("Restringe a busca a estas fontes. Omita para usar todas as habilitadas.");

  server.registerTool(
    "buscar_promocoes",
    {
      title: "Buscar promoções de alimentos",
      description:
        "Busca ofertas de um alimento ou bebida em sites de compra online (Mercado Livre, supermercados via afiliados, Amazon, feeds de promoções) e devolve preço, desconto, preço por kg/L e link de compra.",
      inputSchema: {
        produto: z.string().min(2).describe('Produto a buscar, ex.: "café 500g", "azeite extra virgem", "leite integral 1L"'),
        preco_max: z.number().positive().optional().describe("Preço máximo em reais"),
        ordenar_por: z
          .enum(["preco", "preco_unitario", "desconto"])
          .default("preco")
          .describe("preco = menor preço; preco_unitario = menor R$/kg ou R$/L; desconto = maior % de desconto"),
        limite: z.number().int().min(1).max(50).default(15).describe("Quantidade máxima de ofertas"),
        fontes: fontesSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ produto, preco_max, ordenar_por, limite, fontes }) => {
      const r = await buscarPromocoes(deps, { termo: produto, precoMax: preco_max, ordenarPor: ordenar_por, limite, fontes });
      return texto(formatBusca(r, `Promoções para "${produto}"`));
    },
  );

  server.registerTool(
    "comparar_lista_compras",
    {
      title: "Comparar lista de compras",
      description:
        "Recebe uma lista de produtos (ex.: lista do mercado) e devolve a oferta mais barata de cada um, com link, mais o total estimado.",
      inputSchema: {
        produtos: z.array(z.string().min(2)).min(1).max(15).describe('Ex.: ["arroz 5kg", "feijão carioca 1kg", "café 500g"]'),
        fontes: fontesSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ produtos, fontes }) => {
      const r = await compararLista(deps, produtos, fontes);
      return texto(formatLista(r.itens, r.total));
    },
  );

  server.registerTool(
    "ofertas_do_dia",
    {
      title: "Ofertas do dia (alimentos)",
      description: "Lista as promoções de alimentos e bebidas publicadas mais recentemente nos feeds de agregadores de promoções.",
      inputSchema: {
        filtro: z.string().optional().describe('Palavra para filtrar, ex.: "cerveja"'),
        limite: z.number().int().min(1).max(50).default(15),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ filtro, limite }) => {
      const r = await ofertasDoDia(deps, limite, filtro);
      if (r.fontesConsultadas.length === 0) {
        return texto("Nenhum feed de promoções configurado. Defina RSS_FEEDS no servidor (veja listar_fontes).");
      }
      return texto(formatBusca(r, filtro ? `Ofertas recentes com "${filtro}"` : "Ofertas recentes de alimentos"));
    },
  );

  server.registerTool(
    "listar_fontes",
    {
      title: "Listar fontes",
      description: "Mostra quais fontes de promoções estão habilitadas neste conector e como habilitar as demais.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      texto(
        deps.sources.map((s) => `- ${s.id} (${s.nome}): ${s.enabled() ? "✅" : "⛔"} ${s.status()}`).join("\n"),
      ),
  );

  return server;
}
