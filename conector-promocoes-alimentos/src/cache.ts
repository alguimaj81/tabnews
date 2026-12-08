/** Cache em memória com expiração e deduplicação de requisições simultâneas. */
export class TtlCache {
  private store = new Map<string, { expira: number; valor: Promise<unknown> }>();

  constructor(
    private maxEntries = 500,
    private now: () => number = Date.now,
  ) {}

  async getOrSet<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
    const atual = this.store.get(key);
    if (atual && atual.expira > this.now()) return atual.valor as Promise<T>;

    const valor = fn();
    this.store.set(key, { expira: this.now() + ttlSeconds * 1000, valor });
    // Erros não ficam em cache
    valor.catch(() => {
      if (this.store.get(key)?.valor === valor) this.store.delete(key);
    });
    this.evict();
    return valor;
  }

  clear() {
    this.store.clear();
  }

  get size() {
    return this.store.size;
  }

  private evict() {
    while (this.store.size > this.maxEntries) {
      const primeira = this.store.keys().next().value;
      if (primeira === undefined) break;
      this.store.delete(primeira);
    }
  }
}
