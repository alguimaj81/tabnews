import { createHash, createHmac } from "node:crypto";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (k: Buffer | string, s: string) => createHmac("sha256", k).update(s, "utf8").digest();

export interface SignInput {
  method: string;
  host: string;
  path: string;
  /** Query string já codificada e ordenada, sem "?" */
  query?: string;
  headers: Record<string, string>;
  body: string;
  accessKey: string;
  secretKey: string;
  region: string;
  service: string;
  /** Data no formato AAAAMMDDTHHMMSSZ (padrão: agora) */
  amzDate?: string;
}

/** Assinatura AWS Signature Version 4. Retorna os headers a enviar (incluindo Authorization). */
export function signV4(i: SignInput): Record<string, string> {
  const amzDate = i.amzDate ?? new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const headers: Record<string, string> = { ...i.headers, host: i.host, "x-amz-date": amzDate };
  const nomes = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const canonicalHeaders = nomes.map((h) => `${h}:${String(lower[h]).trim().replace(/\s+/g, " ")}\n`).join("");
  const signedHeaders = nomes.join(";");
  const canonical = [i.method, i.path, i.query ?? "", canonicalHeaders, signedHeaders, sha256(i.body)].join("\n");
  const scope = `${date}/${i.region}/${i.service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${i.secretKey}`, date), i.region), i.service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${i.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}
