import { describe, expect, it, vi } from "vitest";
import { TtlCache } from "../src/cache.js";
import { signV4 } from "../src/sigv4.js";

describe("TtlCache", () => {
  it("reaproveita valor dentro do TTL e expira depois", async () => {
    let agora = 0;
    const cache = new TtlCache(10, () => agora);
    const fn = vi.fn(async () => "v");
    await cache.getOrSet("k", 10, fn);
    await cache.getOrSet("k", 10, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    agora = 11_000;
    await cache.getOrSet("k", 10, fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("não guarda erros e limita o tamanho", async () => {
    const cache = new TtlCache(2);
    await expect(cache.getOrSet("e", 10, async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await Promise.resolve();
    expect(cache.size).toBe(0);
    for (const k of ["a", "b", "c"]) await cache.getOrSet(k, 10, async () => k);
    expect(cache.size).toBe(2);
  });
});

describe("signV4", () => {
  // Vetor de teste oficial da AWS (exemplo IAM ListUsers da documentação do Signature V4)
  it("gera a assinatura esperada", () => {
    const h = signV4({
      method: "GET",
      host: "iam.amazonaws.com",
      path: "/",
      query: "Action=ListUsers&Version=2010-05-08",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=utf-8" },
      body: "",
      accessKey: "AKIDEXAMPLE",
      secretKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
      region: "us-east-1",
      service: "iam",
      amzDate: "20150830T123600Z",
    });
    expect(h.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/iam/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7",
    );
  });
});
