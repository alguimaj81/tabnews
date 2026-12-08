import { timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type NextFunction, type Request, type Response } from "express";
import type { Deps } from "./aggregate.js";
import { createMcpServer } from "./server.js";

function tokenOk(recebido: string | undefined, esperado: string): boolean {
  if (!recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createApp(deps: Deps, opts: { authToken?: string } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/", (_req, res) => {
    res.type("text/plain").send("Conector MCP de promoções de alimentos. Endpoint MCP: POST /mcp  ·  Saúde: GET /health");
  });

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      fontes: deps.sources.map((s) => ({ id: s.id, habilitada: s.enabled() })),
    });
  });

  const auth = (req: Request, res: Response, next: NextFunction) => {
    if (!opts.authToken) return next();
    const header = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    const query = typeof req.query.token === "string" ? req.query.token : undefined;
    if (tokenOk(header, opts.authToken) || tokenOk(query, opts.authToken)) return next();
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Não autorizado" }, id: null });
  };

  // Modo sem estado: um servidor MCP por requisição (ideal para hospedagem com várias instâncias / plano gratuito)
  app.post("/mcp", auth, async (req, res) => {
    const server = createMcpServer(deps);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error("Erro no /mcp:", err);
      if (!res.headersSent) {
        res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Erro interno" }, id: null });
      }
    }
  });

  const naoPermitido = (_req: Request, res: Response) => {
    res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Método não permitido" }, id: null });
  };
  app.get("/mcp", auth, naoPermitido);
  app.delete("/mcp", auth, naoPermitido);

  return app;
}
