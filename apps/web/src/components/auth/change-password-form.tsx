'use client';

import { useRouter } from 'next/navigation';
import {
  useActionState,
  useState,
  useTransition,
  type SubmitEvent,
} from 'react';
import { PasswordInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import {
  changeWorkspacePassword,
  logoutWorkspace,
} from '@/services/session-actions';

const fields = [
  {
    key: 'currentPassword',
    label: 'Senha temporária atual',
    autoComplete: 'current-password',
  },
  { key: 'newPassword', label: 'Nova senha', autoComplete: 'new-password' },
  {
    key: 'confirmation',
    label: 'Confirme a nova senha',
    autoComplete: 'new-password',
  },
] as const;

const messages = {
  'invalid-current-password': 'A senha temporária informada está incorreta.',
  'password-must-change':
    'A nova senha deve ser diferente da senha temporária.',
  invalid: 'Revise os dados informados e tente novamente.',
  unavailable: 'Não foi possível alterar a senha. Tente novamente.',
};

export function ChangePasswordForm() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [saving, startSaving] = useTransition();
  const [logoutError, signOut, leaving] = useActionState(logoutWorkspace, '');

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || leaving) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const current = String(values.get('currentPassword') ?? '');
    const password = String(values.get('newPassword') ?? '');
    if (Array.from(password).length < 8) {
      setMessage('Use pelo menos 8 caracteres na nova senha.');
      return;
    }
    if (password !== values.get('confirmation')) {
      setMessage('As senhas não coincidem.');
      return;
    }
    setMessage('');
    startSaving(async () => {
      try {
        const result = await changeWorkspacePassword(current, password);
        if (result === 'changed')
          router.replace('/login?estado=senha-alterada');
        else if (result === 'expired' || result === 'signed-out')
          router.replace('/login?estado=expirada');
        else setMessage(messages[result]);
      } catch {
        setMessage(messages.unavailable);
      } finally {
        form.reset();
      }
    });
  }

  return (
    <>
      <form method="post" className="mt-6 space-y-4" onSubmit={submit}>
        {fields.map(({ key, label, autoComplete }) => (
          <div key={key}>
            <label htmlFor={key} className="mb-1.5 block text-sm font-medium">
              {label}
            </label>
            <PasswordInput
              id={key}
              name={key}
              autoComplete={autoComplete}
              visibilityLabel={label.toLowerCase()}
              required
              readOnly={saving || leaving}
            />
          </div>
        ))}
        {message && (
          <p role="alert" className="text-sm text-red-700">
            {message}
          </p>
        )}
        <Button
          type="submit"
          disabled={saving || leaving}
          className="h-10 w-full bg-landing-blue text-white hover:bg-landing-link"
        >
          {saving ? 'Salvando…' : 'Alterar senha'}
        </Button>
      </form>
      <form action={signOut} className="mt-4 text-center">
        <button
          type="submit"
          disabled={saving || leaving}
          className="rounded-sm text-sm font-medium text-landing-blue hover:underline"
        >
          {leaving ? 'Saindo…' : 'Sair'}
        </button>
        {logoutError && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {logoutError}
          </p>
        )}
      </form>
    </>
  );
}
