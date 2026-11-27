'use client';

import { useRouter } from 'next/navigation';
import {
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { AuthInput, PasswordInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { formatCnpj, isValidCnpj, normalizeCnpj } from '@/lib/cnpj';
import {
  registerCompany,
  type RegistrationFailure,
} from '@/services/company-registration';

const fieldIds = {
  companyName: 'registration-company',
  cnpj: 'registration-cnpj',
  administratorName: 'registration-administrator',
  email: 'registration-email',
  password: 'registration-password',
  confirmation: 'registration-confirmation',
};

type Field = keyof typeof fieldIds;
type FieldErrors = Partial<Record<Field, string>>;

const registrationMessages: Record<RegistrationFailure, string> = {
  invalid: 'Revise os dados informados e tente novamente.',
  'cnpj-conflict': 'Este CNPJ já está cadastrado.',
  'email-conflict': 'Este e-mail já está cadastrado.',
  'network-error':
    'Não foi possível se comunicar com o serviço de cadastro. Tente novamente.',
  'server-error':
    'Não foi possível concluir o cadastro. Tente novamente mais tarde.',
};

function SectionLegend({
  number,
  children,
}: {
  number: number;
  children: ReactNode;
}) {
  return (
    <legend className="text-base/6 font-semibold text-landing-ink">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-100 text-xs font-semibold text-landing-link"
        >
          {number}
        </span>
        {children}
      </span>
    </legend>
  );
}

function RegistrationField({
  field,
  label,
  error,
  children,
}: {
  field: Field;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const id = fieldIds[field];

  return (
    <div>
      <label htmlFor={id} className="block text-sm/5 font-medium">
        {label}{' '}
        <span aria-hidden="true" className="text-red-600">
          *
        </span>
      </label>
      <div className="mt-1.5">{children}</div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-sm/5 text-red-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function applyCnpjMask(event: ChangeEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const formatted = formatCnpj(input.value);
  if (formatted === input.value) return;

  const prefix = normalizeCnpj(
    input.value.slice(0, input.selectionStart ?? input.value.length),
  );
  let caret = formatCnpj(prefix).length;
  if (
    event.nativeEvent instanceof InputEvent &&
    event.nativeEvent.inputType === 'deleteContentForward' &&
    /[./-]/.test(formatted.charAt(caret))
  ) {
    caret += 1;
  }
  input.value = formatted;
  input.setSelectionRange(caret, caret);
}

export function RegistrationForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [isPending, startTransition] = useTransition();
  const sending = useRef(false);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || isPending) return;

    const controls = event.currentTarget.elements;
    const input = (field: Field) =>
      controls.namedItem(fieldIds[field]) as HTMLInputElement;
    const companyName = input('companyName').value.trim();
    const cnpj = normalizeCnpj(input('cnpj').value);
    const administratorName = input('administratorName').value.trim();
    const email = input('email');
    const password = input('password');
    const confirmation = input('confirmation');
    const nextErrors: FieldErrors = {};

    input('companyName').value = companyName;
    input('administratorName').value = administratorName;

    if (!companyName) nextErrors.companyName = 'Informe o nome da empresa.';
    if (!cnpj) nextErrors.cnpj = 'Informe o CNPJ.';
    else if (!isValidCnpj(cnpj)) nextErrors.cnpj = 'Informe um CNPJ válido.';
    if (!administratorName)
      nextErrors.administratorName = 'Informe o nome completo.';
    if (!email.value) nextErrors.email = 'Informe seu e-mail corporativo.';
    else if (email.validity.typeMismatch)
      nextErrors.email = 'Informe um endereço de e-mail válido.';
    if (!password.value) nextErrors.password = 'Informe sua senha.';
    else if (Array.from(password.value).length < 8)
      nextErrors.password = 'Use pelo menos 8 caracteres.';
    if (!confirmation.value) nextErrors.confirmation = 'Confirme sua senha.';
    else if (confirmation.value !== password.value)
      nextErrors.confirmation = 'As senhas não coincidem.';

    setErrors(nextErrors);
    setSubmitError('');
    const firstError = (Object.keys(fieldIds) as Field[]).find(
      (field) => nextErrors[field],
    );
    if (firstError) {
      input(firstError).focus();
      return;
    }

    sending.current = true;
    startTransition(async () => {
      try {
        const result = await registerCompany({
          companyName,
          cnpj,
          administratorName,
          email: email.value,
          password: password.value,
        });
        startTransition(() => {
          if (result === 'registered')
            router.replace('/login?estado=cadastrada');
          else setSubmitError(registrationMessages[result]);
        });
      } catch {
        startTransition(() =>
          setSubmitError(registrationMessages['server-error']),
        );
      } finally {
        password.value = '';
        confirmation.value = '';
        sending.current = false;
      }
    });
  }

  function fieldProps(field: Field) {
    return {
      id: fieldIds[field],
      required: true,
      readOnly: isPending,
      'aria-invalid': Boolean(errors[field]),
      'aria-describedby': errors[field]
        ? `${fieldIds[field]}-error`
        : undefined,
      className: 'rounded-lg shadow-xs',
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        if (field === 'cnpj') applyCnpjMask(event);
        setErrors((current) => ({ ...current, [field]: undefined }));
        setSubmitError('');
      },
    };
  }

  return (
    <form className="mt-8" method="post" noValidate onSubmit={handleSubmit}>
      <fieldset className="min-w-0">
        <SectionLegend number={1}>Dados da Empresa</SectionLegend>
        <div className="mt-5 space-y-4">
          <RegistrationField
            field="companyName"
            label="Nome da empresa"
            error={errors.companyName}
          >
            <AuthInput
              {...fieldProps('companyName')}
              autoComplete="organization"
              placeholder="Ex: Som & Luz Eventos Ltda"
            />
          </RegistrationField>
          <RegistrationField field="cnpj" label="CNPJ" error={errors.cnpj}>
            <AuthInput
              {...fieldProps('cnpj')}
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="00.000.000/0001-00"
              className="rounded-lg font-mono shadow-xs"
            />
          </RegistrationField>
        </div>
      </fieldset>

      <hr className="my-6 border-landing-border" />

      <fieldset className="min-w-0">
        <SectionLegend number={2}>Dados do Administrador</SectionLegend>
        <div className="mt-5 space-y-4">
          <RegistrationField
            field="administratorName"
            label="Nome completo"
            error={errors.administratorName}
          >
            <AuthInput
              {...fieldProps('administratorName')}
              autoComplete="name"
              placeholder="Ex: Carlos Silva"
            />
          </RegistrationField>
          <RegistrationField
            field="email"
            label="E-mail corporativo"
            error={errors.email}
          >
            <AuthInput
              {...fieldProps('email')}
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="carlos@empresa.com.br"
            />
          </RegistrationField>
          <RegistrationField
            field="password"
            label="Senha"
            error={errors.password}
          >
            <PasswordInput
              {...fieldProps('password')}
              autoComplete="new-password"
              placeholder="Mínimo de 8 caracteres"
            />
          </RegistrationField>
          <RegistrationField
            field="confirmation"
            label="Confirmar senha"
            error={errors.confirmation}
          >
            <PasswordInput
              {...fieldProps('confirmation')}
              autoComplete="new-password"
              placeholder="Repita a senha digitada"
              visibilityLabel="confirmação da senha"
            />
          </RegistrationField>
        </div>
      </fieldset>

      <Button
        type="submit"
        disabled={isPending}
        aria-busy={isPending}
        className="mt-9 h-[50px] w-full rounded-lg bg-landing-blue text-base font-semibold text-white hover:bg-landing-link focus-visible:ring-landing-blue focus-visible:ring-offset-2"
      >
        {isPending ? 'Criando conta...' : 'Criar Conta'}
      </Button>
      {submitError && (
        <p role="alert" className="mt-3 text-sm/5 text-red-700">
          {submitError}
        </p>
      )}
    </form>
  );
}
