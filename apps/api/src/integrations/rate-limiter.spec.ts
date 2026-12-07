import { RateLimiter } from './rate-limiter.js';

describe('RateLimiter', () => {
  it('espaça chamadas pelo intervalo mínimo, em ordem', async () => {
    let clock = 0;
    const waits: number[] = [];
    const limiter = new RateLimiter(
      1000,
      () => clock,
      async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    );
    const order: number[] = [];
    await Promise.all([1, 2, 3].map((n) => limiter.schedule(async () => order.push(n))));
    expect(order).toEqual([1, 2, 3]);
    expect(waits).toEqual([1000, 1000]);
  });

  it('continua funcionando depois de uma tarefa com erro', async () => {
    const limiter = new RateLimiter(0);
    await expect(limiter.schedule(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(limiter.schedule(async () => 'ok')).resolves.toBe('ok');
  });
});
