import { PerfilUsuario } from '../../generated/prisma/enums';

export const Role = {
  Administrator: PerfilUsuario.ADMINISTRADOR,
  Employee: PerfilUsuario.FUNCIONARIO,
} as const;

export type Role = PerfilUsuario;

export interface AuthContext {
  readonly userId: string;
  readonly companyId: string;
  readonly role: Role;
}
