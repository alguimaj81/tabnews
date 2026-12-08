#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createDeps } from "./deps.js";
import { createMcpServer } from "./server.js";

// Modo local (Claude Desktop / Claude Code): comunica por stdin/stdout. Logs vão para stderr.
const server = createMcpServer(createDeps(loadConfig()));
await server.connect(new StdioServerTransport());
console.error("Conector de promoções rodando via stdio");
