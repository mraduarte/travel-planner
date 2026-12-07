import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './auth.js';

describe('registerSchema', () => {
  it('normaliza o e-mail para minúsculas e sem espaços', () => {
    const parsed = registerSchema.parse({
      name: 'Carlos',
      email: '  Carlos@Exemplo.COM ',
      password: 'viagem2027',
    });
    expect(parsed.email).toBe('carlos@exemplo.com');
  });

  it('rejeita senha sem número', () => {
    const result = registerSchema.safeParse({
      name: 'Carlos',
      email: 'c@e.com',
      password: 'somenteletras',
    });
    expect(result.success).toBe(false);
  });

  it('rejeita senha curta', () => {
    const result = registerSchema.safeParse({ name: 'Carlos', email: 'c@e.com', password: 'a1' });
    expect(result.success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('exige e-mail válido', () => {
    expect(loginSchema.safeParse({ email: 'nao-e-email', password: 'x' }).success).toBe(false);
  });
});

import { createTripSchema } from './trips.js';

describe('createTripSchema com valores de formulário', () => {
  it('aceita campos opcionais vazios como null', () => {
    const parsed = createTripSchema.parse({
      name: 'X',
      budgetAmount: '',
      plannedDays: Number.NaN,
      startDate: null,
    });
    expect(parsed.budgetAmount).toBeNull();
    expect(parsed.plannedDays).toBeNull();
  });

  it('normaliza valor com vírgula', () => {
    expect(createTripSchema.parse({ name: 'X', budgetAmount: '2500,50' }).budgetAmount).toBe(
      '2500.50',
    );
  });
});
