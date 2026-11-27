'use server';

import { authRequest, readIdentityJson } from './session-transport';

type CompanyRegistration = {
  companyName: string;
  cnpj: string;
  administratorName: string;
  email: string;
  password: string;
};

export type RegistrationFailure =
  | 'invalid'
  | 'cnpj-conflict'
  | 'email-conflict'
  | 'network-error'
  | 'server-error';

export async function registerCompany(
  details: CompanyRegistration,
): Promise<'registered' | RegistrationFailure> {
  const response = await authRequest('register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  });
  if (!response) return 'network-error';
  if (response.status === 201) return 'registered';
  if (response.status === 409) {
    const error = await readIdentityJson<{ message?: unknown }>(response);
    if (
      error?.message === 'cnpj-conflict' ||
      error?.message === 'email-conflict'
    )
      return error.message;
  }
  if (response.status === 400) return 'invalid';
  return 'server-error';
}
