import { isValidCnpj } from '../identity/cnpj';
import { TipoCliente } from '../../generated/prisma/enums';

export function normalizeClientDocument(value: string) {
  return value.replace(/[./\s-]/g, '').toUpperCase();
}

function isValidCpf(value: string) {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  const digit = (base: string) => {
    const sum = Array.from(base).reduce(
      (total, number, position) =>
        total + Number(number) * (position + 10 - base.length),
      0,
    );
    return (sum % 11) % 10;
  };
  const base = value.slice(0, 9);
  const first = digit(base);
  return value.endsWith(`${first}${digit(`${base}${first}`)}`);
}

export function readClientDocument(raw: string, kind: TipoCliente) {
  if (!/^[A-Z0-9./\s-]+$/i.test(raw)) return undefined;
  if (kind === TipoCliente.PESSOA_FISICA && raw.includes('/')) return undefined;
  const document = normalizeClientDocument(raw);
  const valid =
    kind === TipoCliente.PESSOA_FISICA
      ? isValidCpf(document)
      : isValidCnpj(document);
  return valid ? document : undefined;
}
