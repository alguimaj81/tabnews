import { loadConfig } from "./config.js";
import { createDeps } from "./deps.js";
import { createApp } from "./http.js";

const cfg = loadConfig();
const deps = createDeps(cfg);
const app = createApp(deps, { authToken: cfg.authToken });

app.listen(cfg.port, "0.0.0.0", () => {
  console.log(`Conector de promoções ouvindo em http://0.0.0.0:${cfg.port}/mcp`);
  for (const s of deps.sources) console.log(`  ${s.enabled() ? "✅" : "⛔"} ${s.nome}: ${s.status()}`);
  if (!cfg.authToken) console.log("  ⚠️  MCP_AUTH_TOKEN não definido: o endpoint /mcp está público.");
});
