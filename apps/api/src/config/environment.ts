export function validateEnvironment(env: Record<string, unknown>) {
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT deve ser uma porta TCP válida.');
  }
  const databaseUrl = String(env.DATABASE_URL ?? '');
  try {
    const url = new URL(databaseUrl);
    if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error();
  } catch {
    throw new Error('DATABASE_URL deve apontar para PostgreSQL.');
  }
  const frontendUrl = String(env.FRONTEND_URL ?? 'http://localhost:3000');
  try {
    const url = new URL(frontendUrl);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.origin !== frontendUrl
    )
      throw new Error();
  } catch {
    throw new Error(
      'FRONTEND_URL deve ser uma origem HTTP válida, sem caminho.',
    );
  }
  const jwtSecret = String(env.JWT_SECRET ?? '');
  if (jwtSecret.length < 32)
    throw new Error('Defina JWT_SECRET com pelo menos 32 caracteres.');
  return {
    ...env,
    PORT: port,
    DATABASE_URL: databaseUrl,
    FRONTEND_URL: frontendUrl,
    JWT_SECRET: jwtSecret,
  };
}
