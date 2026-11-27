export function normalizeCpf(value: string) {
  return value.replace(/[.\s-]/g, '');
}

export function formatCpf(value: string) {
  const digits = normalizeCpf(value);
  return /^(\d{3})(\d{3})(\d{3})(\d{2})$/.test(digits)
    ? digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
    : value;
}

function checkDigit(base: string) {
  const sum = Array.from(base).reduce(
    (total, digit, index) => total + Number(digit) * (index + 10 - base.length),
    0,
  );
  return (sum % 11) % 10;
}

export function isValidCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const base = cpf.slice(0, 9);
  const first = checkDigit(base);
  const second = checkDigit(`${base}${first}`);
  return cpf.endsWith(`${first}${second}`);
}
