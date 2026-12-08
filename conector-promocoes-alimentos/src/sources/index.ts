import type { TtlCache } from "../cache.js";
import type { Config } from "../config.js";
import type { Source } from "../types.js";
import { createAmazonSource } from "./amazon.js";
import { createAwinSource } from "./awin.js";
import { createLomadeeSource } from "./lomadee.js";
import { createMercadoLivreSource } from "./mercadolivre.js";
import { createRssSource } from "./rss.js";

/** Todas as fontes conhecidas (habilitadas ou não). */
export function createSources(cfg: Config, cache: TtlCache): Source[] {
  return [
    createMercadoLivreSource(cfg),
    createLomadeeSource(cfg),
    createAmazonSource(cfg),
    createAwinSource(cfg, cache),
    createRssSource(cfg, cache),
  ];
}
