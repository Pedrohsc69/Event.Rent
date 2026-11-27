import { HttpException, HttpStatus } from '@nestjs/common';

const windowMillis = 60_000;
const attemptsPerAccount = 5;
const maxEntries = 10_000;
const maxParallel = 2;

export class LoginAttempts {
  private readonly accounts = new Map<
    string,
    { count: number; until: number }
  >();
  private parallel = 0;

  async check<T>(email: string, authenticate: () => Promise<T>): Promise<T> {
    const now = Date.now();
    for (const [key, entry] of this.accounts) {
      if (entry.until > now) break;
      this.accounts.delete(key);
    }

    let entry = this.accounts.get(email);
    if (
      this.parallel >= maxParallel ||
      (entry && entry.count >= attemptsPerAccount) ||
      (!entry && this.accounts.size >= maxEntries)
    )
      throw new HttpException(
        { message: 'login-rate-limited' },
        HttpStatus.TOO_MANY_REQUESTS,
      );

    if (!entry) {
      entry = { count: 0, until: now + windowMillis };
      this.accounts.set(email, entry);
    }
    entry.count++;
    this.parallel++;
    try {
      return await authenticate();
    } finally {
      this.parallel--;
    }
  }
}
