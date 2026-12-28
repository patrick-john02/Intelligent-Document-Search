import { api } from "./api";

// Matches AccountStatus in api/models/enums/user.py
export type AccountStatusValue = "active" | "disabled";

// Matches UserSchema in api/schema/users_schema.py
// employee_number accepts string | number for forward-compatibility with the String(255) DB column.
export interface ApiManagedUser {
  id?: number;
  username: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  email: string;
  birth_date: string;
  position: string;
  employee_number: string | number;
  office: string;
  division: string;
  account_status: AccountStatusValue;
  is_active: boolean;
  is_superuser: boolean;
  system_role: string;
  created_at?: string | null;
  last_login?: string | null;
}

// Matches CreateUsers in api/schema/users_schema.py
export interface CreateUserPayload {
  username: string;
  password: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  email: string;
  birth_date: string; // ISO datetime string compatible with current backend schema
  position: string;
  employee_number: string | number;
  office: string;
  division: string;
  account_status: AccountStatusValue;
  system_role: string;
}

// GET /api/user_management/lists (currently requires is_superuser on backend)
export const listManagedUsers = (signal?: AbortSignal) =>
  api.get<ApiManagedUser[]>("/user_management/lists", { signal });

// POST /api/user_management/create
export const createManagedUser = (payload: CreateUserPayload) =>
  api.post<ApiManagedUser>("/user_management/create", payload);
