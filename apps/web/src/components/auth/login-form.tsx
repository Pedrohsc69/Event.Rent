'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type SubmitEvent } from 'react';
import { AuthInput, PasswordInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { startWorkspaceSession } from '@/services/session-actions';

const loginMessages = {
  'invalid-credentials':
    'Credenciais inválidas ou acesso indisponível para esta conta.',
  'rate-limited':
    'Muitas tentativas de acesso. Aguarde um momento e tente novamente.',
  unavailable:
    'A autenticação está temporariamente indisponível. Tente novamente mais tarde.',
};

export function LoginForm() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState({ email: '', password: '' });
  const [submitError, setSubmitError] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const email = emailRef.current;
    const password = passwordRef.current;
    if (isPending || !email || !password) return;

    const emailError = email.validity.valueMissing
      ? 'Informe seu e-mail corporativo.'
      : email.validity.typeMismatch
        ? 'Informe um endereço de e-mail válido.'
        : '';
    const passwordError = password.validity.valueMissing
      ? 'Informe sua senha.'
      : '';

    setErrors({ email: emailError, password: passwordError });
    setSubmitError('');
    const invalidField = emailError ? email : passwordError ? password : null;
    if (invalidField) {
      invalidField.focus();
      return;
    }

    startTransition(async () => {
      try {
        const result = await startWorkspaceSession(email.value, password.value);
        if (result === 'authenticated') router.replace('/dashboard');
        else if (result === 'password-change-required')
          router.replace('/alterar-senha');
        else setSubmitError(loginMessages[result]);
      } catch {
        setSubmitError(loginMessages.unavailable);
      } finally {
        password.value = '';
      }
    });
  }

  return (
    <form className="mt-8" method="post" noValidate onSubmit={handleSubmit}>
      <div className="space-y-5">
        <div>
          <label htmlFor="login-email" className="block text-sm/5 font-medium">
            E-mail corporativo:
          </label>
          <AuthInput
            ref={emailRef}
            id="login-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="exemplo@empresa.com.br"
            required
            readOnly={isPending}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            className="mt-1.5"
            onChange={() => {
              setErrors((current) => ({ ...current, email: '' }));
              setSubmitError('');
            }}
          />
          {errors.email && (
            <p
              id="login-email-error"
              role="alert"
              className="mt-1.5 text-sm text-red-700"
            >
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-sm/5 font-medium"
          >
            Senha:
          </label>
          <div className="mt-1.5">
            <PasswordInput
              ref={passwordRef}
              id="login-password"
              autoComplete="current-password"
              placeholder="••••••••"
              required
              readOnly={isPending}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? 'login-password-error' : undefined
              }
              onChange={() => {
                setErrors((current) => ({ ...current, password: '' }));
                setSubmitError('');
              }}
            />
          </div>
          {errors.password && (
            <p
              id="login-password-error"
              role="alert"
              className="mt-1.5 text-sm text-red-700"
            >
              {errors.password}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          disabled
          className="h-6 text-xs font-medium text-landing-muted"
        >
          Esqueceu sua senha?
        </button>
      </div>

      <Button
        type="submit"
        disabled={isPending}
        aria-busy={isPending}
        className="mt-6 h-10 w-full rounded-[6px] bg-landing-blue text-white hover:bg-landing-link focus-visible:ring-landing-blue focus-visible:ring-offset-2"
      >
        {isPending ? 'Entrando...' : 'Entrar'}
      </Button>
      {submitError && (
        <p role="alert" className="mt-3 text-sm/5 text-red-700">
          {submitError}
        </p>
      )}
    </form>
  );
}
