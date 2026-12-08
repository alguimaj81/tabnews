# Conector de promoções de alimentos (MCP)

Conector para o Claude (servidor **MCP**, Model Context Protocol) que procura promoções de alimentos e bebidas em várias fontes de compra online. Ele devolve preço, desconto, **preço por kg/L** e **link de compra**.

Com o conector ativo, você pode pedir ao Claude coisas como:

- *"Ache o café 500g mais barato"*
- *"Qual azeite extra virgem tem o melhor preço por litro?"*
- *"Monte minha lista: arroz 5kg, feijão 1kg, leite 1L, café 500g — onde comprar cada um mais barato?"*
- *"Quais as promoções de cerveja de hoje?"*

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `buscar_promocoes` | Busca um produto em todas as fontes. Filtros: preço máximo, fontes e ordenação (`preco`, `preco_unitario`, `desconto`) |
| `comparar_lista_compras` | Recebe até 15 produtos e devolve a oferta mais barata de cada um, mais o total estimado |
| `ofertas_do_dia` | Promoções de alimentos mais recentes nos feeds RSS, com filtro opcional |
| `listar_fontes` | Mostra quais fontes estão ativas e o que falta configurar nas outras |

Se uma fonte falhar, as outras continuam respondendo, e o erro aparece no fim da resposta. As buscas ficam em cache por 15 minutos (`CACHE_TTL_SECONDS`).

---

## Guia das fontes: qual usar e como conseguir acesso

Ordem recomendada para começar: **1 → 2 → 3**. As fontes 4 e 5 dependem de aprovação em programas de afiliados.

### 1. Mercado Livre (API oficial): comece por aqui

- **O que traz:** o maior catálogo de alimentos e bebidas online do Brasil, com frete grátis e lojas oficiais. Por padrão, a busca fica na categoria *Alimentos e Bebidas* (`MLB1403`).
- **Como habilitar:** já vem ligada (`ML_ENABLED=true`). Se a API responder 401/403, ela passou a exigir token:
  1. Crie um app em <https://developers.mercadolivre.com.br> (seção *Minhas aplicações*).
  2. Gere um *access token* pelo fluxo OAuth e coloque em `ML_ACCESS_TOKEN`.
- **Atenção:** o token do Mercado Livre expira em cerca de 6 horas. Se a busca exigir token no seu caso, avise que eu implemento a renovação automática (*refresh token*).
- **Custo:** gratuito.

### 2. Feeds RSS de agregadores de promoção

- **O que traz:** as "promoções relâmpago" que a comunidade posta, de vários sites ao mesmo tempo. É a melhor fonte para `ofertas_do_dia`.
- **Como habilitar:** coloque as URLs dos feeds em `RSS_FEEDS`, separadas por vírgula. O conector aceita RSS 2.0 e Atom.
- **Onde achar feeds:**
  - Sites e blogs de promoção feitos em WordPress costumam ter o feed em `https://site/feed/`. Também vale procurar a palavra "RSS" no rodapé do site.
  - Para Pelando, Promobit e similares, confirme se há um feed oficial e leia os **termos de uso** antes de usar.
  - Abra a URL do feed no navegador: se aparecer um XML com `<rss>` ou `<feed>`, ela funciona.
- **Custo:** gratuito.

### 3. Lomadee (rede de afiliados): supermercados online

- **O que traz:** ofertas de varejistas e supermercados parceiros da rede. **Os links já vêm com a sua comissão de afiliado.**
- **Como habilitar:**
  1. Crie uma conta de publisher em <https://www.lomadee.com>.
  2. No painel, crie uma **fonte** (é o `LOMADEE_SOURCE_ID`) e pegue o **app token** na área de desenvolvedor (`LOMADEE_APP_TOKEN`).
- **Atenção:** quais lojas aparecem depende dos anunciantes ativos e dos que aprovarem você. Confirme também no painel que a API de ofertas (v3) continua disponível.

### 4. Awin (rede de afiliados): feeds de produtos

- **O que traz:** o catálogo completo das lojas que aprovarem você, com links de afiliado.
- **Como habilitar:**
  1. Crie uma conta de publisher em <https://www.awin.com/br>.
  2. Candidate-se aos anunciantes de alimentos, bebidas e mercado.
  3. Em *Toolbox → Create-a-Feed*, gere um feed **CSV** só com as categorias de alimentos. O conector aceita CSV puro ou gzip, com vírgula, ponto e vírgula ou tabulação como separador.
  4. Coloque a URL de download em `AWIN_FEED_URLS`.
- O feed é baixado e guardado em memória por 6 horas (`AWIN_CACHE_TTL_SECONDS`). Prefira feeds filtrados e pequenos: o plano gratuito do Render tem 512 MB de RAM.

### 5. Amazon.com.br (Product Advertising API 5.0)

- **O que traz:** produtos de despensa da Amazon, com links de associado.
- **Como habilitar:**
  1. Entre no **Programa de Associados Amazon** (<https://associados.amazon.com.br>).
  2. A Amazon só libera a API depois de algumas **vendas qualificadas** pelos seus links.
  3. No painel, em *Ferramentas → Product Advertising API*, gere a access key e a secret key.
  4. Preencha `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY` e `AMAZON_PARTNER_TAG` (sua tag, ex.: `seunome-20`).
- **Atenção:** a Amazon tem anunciado mudanças na PA-API. Confirme no painel de Associados se a versão 5.0 ainda é a vigente. Se não for, me avise que eu adapto este módulo (`src/sources/amazon.ts`).
- `AMAZON_SEARCH_INDEX=All` funciona sempre. Teste `GroceryAndGourmetFood` para limitar a alimentos.

### Por que não usar scraping de sites de supermercado?

Scraping quebra a cada mudança no site, costuma violar os termos de uso e pode ser bloqueado. Por isso o projeto usa só APIs oficiais, programas de afiliados e feeds públicos. Para adicionar outra fonte, veja [Adicionar uma fonte](#adicionar-uma-fonte).

---

## Rodar localmente

```bash
npm install
cp .env.example .env      # preencha o que tiver
npm run dev               # http://localhost:3000/mcp  (saúde: /health)
```

Use `node --env-file=.env dist/index.js` depois do `npm run build` para carregar o `.env`. Para testar as ferramentas visualmente:

```bash
npx @modelcontextprotocol/inspector
# Transporte: Streamable HTTP · URL: http://localhost:3000/mcp
```

## Testes

```bash
npm test            # 52 testes, sem acesso à internet: as APIs são simuladas
npm run typecheck
```

Os testes cobrem:

- o parser de cada fonte (Mercado Livre, RSS/Atom, Lomadee, Awin CSV/gzip e Amazon);
- a assinatura AWS SigV4, conferida com o vetor de teste oficial da AWS;
- o cálculo de preço por kg/L (ex.: "Kit 6 Leite 1L", "12x 350ml");
- a agregação: ordenação, duplicadas, cache e falha isolada de uma fonte;
- as 4 ferramentas MCP;
- o servidor HTTP com autenticação, usando um cliente MCP real.

O GitHub Actions roda tudo a cada push que altere esta pasta (`.github/workflows/conector-promocoes.yml`, na raiz do repositório).

---

## Deploy no Render

1. Gere um token para proteger o conector: `openssl rand -hex 32`.
2. No [Render](https://dashboard.render.com): **New → Blueprint**, escolha o repositório e, em *Blueprint Path*, informe `conector-promocoes-alimentos/render.yaml`. O arquivo já configura a subpasta (`rootDir`), build, start e health check.
   - Se o seu painel não mostrar o campo *Blueprint Path*, use **New → Web Service**. Escolha o repositório e preencha: *Root Directory* = `conector-promocoes-alimentos`, *Build Command* = `npm ci && npm run build`, *Start Command* = `npm start`, *Health Check Path* = `/health`. Depois adicione as variáveis do `.env.example`.
3. Preencha as variáveis pedidas: `MCP_AUTH_TOKEN` e as credenciais das fontes que você vai usar. As que ficarem em branco desativam a fonte correspondente.
4. Espere o deploy terminar e teste `https://SEU-APP.onrender.com/health`.

O plano **free** "dorme" após 15 minutos sem uso, e a primeira chamada depois disso leva de 30 a 60 segundos. Se o Claude der timeout, chame de novo ou mude para o plano *Starter*.

Também há um `Dockerfile` pronto para Fly.io, Railway ou uma VPS.

## Conectar ao Claude

**claude.ai (web, desktop e celular):** vá em *Configurações → Conectores → Adicionar conector personalizado* e use a URL:

```
https://SEU-APP.onrender.com/mcp?token=SEU_MCP_AUTH_TOKEN
```

O token faz parte da URL, então trate a URL inteira como senha.

**Claude Code:**

```bash
claude mcp add --transport http promocoes https://SEU-APP.onrender.com/mcp \
  --header "Authorization: Bearer SEU_MCP_AUTH_TOKEN"
```

**Claude Desktop, local sem servidor (stdio):** rode `npm run build` e adicione ao `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "promocoes": {
      "command": "node",
      "args": ["/caminho/para/conector-promocoes-alimentos/dist/stdio.js"],
      "env": { "RSS_FEEDS": "https://...", "ML_ACCESS_TOKEN": "..." }
    }
  }
}
```

---

## Estrutura

```
src/
  index.ts          servidor HTTP (deploy)
  stdio.ts          modo local (Claude Desktop)
  http.ts           Express: /mcp, /health e autenticação
  server.ts         definição das ferramentas MCP
  aggregate.ts      busca paralela, duplicadas, filtros e ordenação
  format.ts         texto das respostas
  unit-price.ts     preço por kg/L a partir do título
  sigv4.ts          assinatura AWS (Amazon)
  sources/          uma fonte por arquivo
test/               testes (vitest)
```

## Adicionar uma fonte

1. Crie `src/sources/minhafonte.ts` exportando uma função que devolve um `Source` (veja `lomadee.ts`, que é o exemplo mais simples).
2. Adicione o id em `SOURCE_IDS` (`src/types.ts`) e registre a fonte em `src/sources/index.ts`.
3. Coloque as variáveis de ambiente em `src/config.ts`, `.env.example` e `render.yaml`.
4. Escreva um teste em `test/sources.test.ts` usando `mockFetch`.
