import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

/** Hash de senha com Argon2id (parâmetros mínimos recomendados pela OWASP). */
@Injectable()
export class PasswordService {
  private readonly options = {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  } as const;

  /** Hash usado para gastar o mesmo tempo quando o e-mail não existe. */
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return argon2.hash(password, this.options);
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /** Executa uma verificação descartável para evitar enumeração de e-mails por tempo de resposta. */
  async verifyAgainstDummy(password: string): Promise<void> {
    this.dummyHash ??= this.hash('dummy-password-0');
    await this.verify(await this.dummyHash, password);
  }
}
