export const employeePageSizes = [6, 15, 30] as const;

export type EmployeeQuery = {
  search: string;
  status: 'all' | 'active' | 'inactive';
  page: number;
  pageSize: (typeof employeePageSizes)[number];
};

export const initialEmployeeQuery: EmployeeQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 6,
};

// These types describe the UI. They are not the future API DTOs.
export type EmployeeProfileFields = Partial<Record<'name' | 'email', string>>;
export type EmployeeFields = EmployeeProfileFields & {
  temporaryPassword?: string;
};

export type EmployeeRow = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  status: 'active' | 'inactive';
  actions: {
    view: boolean;
    edit: boolean;
    deactivate: boolean;
    activate: boolean;
  };
};

export type EmployeeAccessFailure =
  'unavailable' | 'signed-out' | 'expired' | 'forbidden';
export type EmployeeFailure = {
  status: EmployeeAccessFailure | 'not-found' | 'conflict' | 'error';
};
export type EmployeesResult =
  | EmployeeFailure
  | {
      status: 'ready';
      employees: EmployeeRow[];
      filteredTotal: number;
      counts: { total: number; active: number; inactive: number };
      canCreate: boolean;
    };
export type EmployeeDetailsResult =
  | EmployeeFailure
  | {
      status: 'ready';
      employee: EmployeeRow;
      editableFields?: EmployeeProfileFields;
    };
export type EmployeeChange =
  | { operation: 'create'; fields: EmployeeFields }
  | { operation: 'update'; id: string; fields: EmployeeProfileFields }
  | { operation: 'activate' | 'deactivate'; id: string };
export type EmployeeChangeResult =
  | EmployeeFailure
  | { status: 'invalid'; errors: EmployeeFields; message?: string }
  | { status: 'success' };
