export function normalizeCnpj(value: string) {
  return value.replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export function formatCnpj(value: string) {
  const cnpj = normalizeCnpj(value);

  return cnpj
    .replace(/^(.{2})(?=.)/, '$1.')
    .replace(/^(.{6})(?=.)/, '$1.')
    .replace(/^(.{10})(?=.)/, '$1/')
    .replace(/^(.{15})(?=.)/, '$1-');
}

function checkDigit(base: string) {
  const sum = Array.from(base).reduce((total, character, index) => {
    const weight = 2 + ((base.length - index - 1) % 8);
    return total + (character.charCodeAt(0) - 48) * weight;
  }, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(cnpj: string) {
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) {
    return false;
  }

  const base = cnpj.slice(0, 12);
  const firstDigit = checkDigit(base);
  const secondDigit = checkDigit(`${base}${firstDigit}`);
  return cnpj.endsWith(`${firstDigit}${secondDigit}`);
}
