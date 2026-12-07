/**
 * Fila serial que garante um intervalo mínimo entre chamadas a um fornecedor
 * (Nominatim e Photon pedem no máximo 1 requisição por segundo).
 * Vale por instância do servidor; o cache reduz a pressão entre instâncias.
 */
export class RateLimiter {
  private tail: Promise<void> = Promise.resolve();
  private last = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly minIntervalMs: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
  ) {}

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      const wait = this.last + this.minIntervalMs - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
    });
    this.tail = run.catch(() => undefined);
    return run.then(task);
  }
}
