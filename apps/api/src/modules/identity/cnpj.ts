function checkDigit(base: string) {
  const sum = Array.from(base).reduce((total, character, index) => {
    const weight = 2 + ((base.length - index - 1) % 8);
    return total + (character.charCodeAt(0) - 48) * weight;
  }, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(value: unknown): boolean {
  if (
    typeof value !== 'string' ||
    !/^[A-Z0-9]{12}[0-9]{2}$/.test(value) ||
    /^(\d)\1{13}$/.test(value)
  )
    return false;

  const base = value.slice(0, 12);
  const first = checkDigit(base);
  return value.endsWith(`${first}${checkDigit(`${base}${first}`)}`);
}
