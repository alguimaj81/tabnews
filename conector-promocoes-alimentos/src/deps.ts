import type { Deps } from "./aggregate.js";
import { TtlCache } from "./cache.js";
import type { Config } from "./config.js";
import { createSources } from "./sources/index.js";

export function createDeps(cfg: Config): Deps {
  const cache = new TtlCache();
  return { sources: createSources(cfg, cache), cache, cacheTtlSeconds: cfg.cacheTtlSeconds };
}
