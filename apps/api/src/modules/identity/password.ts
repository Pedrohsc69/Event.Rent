import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const parameters = { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 ** 2 };
const keyLength = 32;
const format = 'scrypt-v1';
const dummySalt = randomBytes(16);

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, parameters, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return [format, salt.toString('hex'), hash.toString('hex')].join('$');
}

export async function verifyPassword(password: string, stored?: string) {
  const [version, salt, hash, extra] = stored?.split('$') ?? [];
  if (
    version !== format ||
    !/^[a-f0-9]{32}$/.test(salt ?? '') ||
    !/^[a-f0-9]{64}$/.test(hash ?? '') ||
    extra !== undefined
  ) {
    await derive(password, dummySalt);
    return false;
  }
  return timingSafeEqual(
    await derive(password, Buffer.from(salt, 'hex')),
    Buffer.from(hash, 'hex'),
  );
}
