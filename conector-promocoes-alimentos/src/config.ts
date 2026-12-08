export interface Config {
  port: number;
  /** Se definido, o endpoint /mcp exige este token (header Bearer ou ?token=). */
  authToken?: string;
  cacheTtlSeconds: number;
  requestTimeoutMs: number;
  mercadoLivre: {
    enabled: boolean;
    accessToken?: string;
    siteId: string;
    categoryId: string;
  };
  rss: { feeds: string[] };
  lomadee: { appToken?: string; sourceId?: string };
  awin: { feedUrls: string[]; cacheTtlSeconds: number };
  amazon: {
    accessKey?: string;
    secretKey?: string;
    partnerTag?: string;
    host: string;
    region: string;
    marketplace: string;
    searchIndex: string;
  };
}

const list = (v?: string) =>
  (v ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const int = (v: string | undefined, fallback: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const opt = (v?: string) => (v && v.trim() ? v.trim() : undefined);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: int(env.PORT, 3000),
    authToken: opt(env.MCP_AUTH_TOKEN),
    cacheTtlSeconds: int(env.CACHE_TTL_SECONDS, 900),
    requestTimeoutMs: int(env.REQUEST_TIMEOUT_MS, 8000),
    mercadoLivre: {
      enabled: (env.ML_ENABLED ?? "true").toLowerCase() !== "false",
      accessToken: opt(env.ML_ACCESS_TOKEN),
      siteId: opt(env.ML_SITE_ID) ?? "MLB",
      // MLB1403 = "Alimentos e Bebidas" no Mercado Livre Brasil
      categoryId: env.ML_CATEGORY_ID ?? "MLB1403",
    },
    rss: { feeds: list(env.RSS_FEEDS) },
    lomadee: {
      appToken: opt(env.LOMADEE_APP_TOKEN),
      sourceId: opt(env.LOMADEE_SOURCE_ID),
    },
    awin: {
      feedUrls: list(env.AWIN_FEED_URLS),
      cacheTtlSeconds: int(env.AWIN_CACHE_TTL_SECONDS, 21600),
    },
    amazon: {
      accessKey: opt(env.AMAZON_ACCESS_KEY),
      secretKey: opt(env.AMAZON_SECRET_KEY),
      partnerTag: opt(env.AMAZON_PARTNER_TAG),
      host: opt(env.AMAZON_HOST) ?? "webservices.amazon.com.br",
      region: opt(env.AMAZON_REGION) ?? "us-east-1",
      marketplace: opt(env.AMAZON_MARKETPLACE) ?? "www.amazon.com.br",
      searchIndex: opt(env.AMAZON_SEARCH_INDEX) ?? "All",
    },
  };
}
