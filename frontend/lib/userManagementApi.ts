import { api } from "@/lib/api";
import {
  mockCreateUser,
  mockListUsers,
  mockResetUserPassword,
  mockRevokeUserSessions,
  mockSetUserStatus,
  mockUpdateUser,
} from "@/components/user-management/mockUsers";

// TODO(phase-2): Set USE_MOCK to false only after backend fixes B1-B5 and
// adds PATCH /{id}, POST /{id}/status, POST /{id}/reset-password, and
// POST /{id}/revoke-sessions on /api/user_management.
const USE_MOCK = true;

export type AccountStatus = "active" | "disabled";
export type AssignableRole = "Admin" | "Staff";

export interface ManagedUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  birth_date: string; // "YYYY-MM-DD"
  employee_number: string; // Kept as string to preserve leading zeros (B4)
  position: string;
  office: string;
  division: string;
  account_status: AccountStatus;
  is_active: boolean;
  is_superuser: boolean;
  system_role: string;
  system_role_id: number; // 1 = Admin, 2 = Staff
  created_at: string;
  updated_at: string | null;
  last_login: string | null;
}

export type CreateUserPayload = Omit<
  ManagedUser,
  | "id"
  | "is_active"
  | "is_superuser"
  | "system_role_id"
  | "created_at"
  | "updated_at"
  | "last_login"
  | "system_role"
  | "account_status"
> & {
  password: string;
  system_role: AssignableRole;
  account_status?: AccountStatus;
};

export type UpdateUserPayload = Partial<Omit<CreateUserPayload, "password" | "username">> & {
  account_status?: AccountStatus;
};

export interface ResetPasswordResponse {
  temporary_password: string;
}

export interface RevokeSessionsResponse {
  revoked: number;
}

export async function listUsers(signal?: AbortSignal): Promise<ManagedUser[]> {
  if (USE_MOCK) {
    return mockListUsers(signal);
  }
  return api.get<ManagedUser[]>("/user_management/lists", { signal });
}

export async function createUser(payload: CreateUserPayload): Promise<ManagedUser> {
  if (USE_MOCK) {
    return mockCreateUser(payload);
  }
  return api.post<ManagedUser>("/user_management/create", payload);
}

export async function updateUser(
  id: number,
  payload: UpdateUserPayload
): Promise<ManagedUser> {
  if (USE_MOCK) {
    return mockUpdateUser(id, payload);
  }
  return api.patch<ManagedUser>(`/user_management/${id}`, payload);
}

export async function setUserStatus(
  id: number,
  status: AccountStatus
): Promise<ManagedUser> {
  if (USE_MOCK) {
    return mockSetUserStatus(id, status);
  }
  return api.post<ManagedUser>(`/user_management/${id}/status`, {
    account_status: status,
  });
}

export async function resetUserPassword(id: number): Promise<ResetPasswordResponse> {
  if (USE_MOCK) {
    return mockResetUserPassword(id);
  }
  return api.post<ResetPasswordResponse>(`/user_management/${id}/reset-password`);
}

export async function revokeUserSessions(id: number): Promise<RevokeSessionsResponse> {
  if (USE_MOCK) {
    return mockRevokeUserSessions(id);
  }
  return api.post<RevokeSessionsResponse>(`/user_management/${id}/revoke-sessions`);
}
