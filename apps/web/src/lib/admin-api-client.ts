/**
 * Admin API client for super admin operations
 */

import { API_BASE_URL, buildAuthHeaders } from './api-client';

// ==================== USERS ====================

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  full_name?: string;
  universidad?: string;
  carrera?: string;
  is_active: boolean;
  is_superadmin?: boolean;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
  total_conversations?: number;
}

function toStringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeAdminUser(rawUser: unknown): AdminUser {
  const user = (rawUser ?? {}) as Record<string, unknown>;

  return {
    id: typeof user.id === 'number' ? user.id : Number(user.id) || 0,
    username: toStringOrEmpty(user.username),
    email: toStringOrEmpty(user.email),
    full_name: toStringOrEmpty(user.full_name) || undefined,
    universidad: toStringOrEmpty(user.universidad) || undefined,
    carrera: toStringOrEmpty(user.carrera) || undefined,
    is_active: Boolean(user.is_active),
    is_superadmin: typeof user.is_superadmin === 'boolean' ? user.is_superadmin : undefined,
    email_verified: Boolean(user.email_verified),
    created_at: toStringOrEmpty(user.created_at),
    updated_at: toStringOrEmpty(user.updated_at),
    total_conversations:
      typeof user.total_conversations === 'number'
        ? user.total_conversations
        : undefined,
  };
}

type AdminUsersResponse = {
  users?: AdminUser[];
  items?: AdminUser[];
  results?: AdminUser[];
  data?: AdminUser[];
  total?: number;
  count?: number;
  total_items?: number;
  total_count?: number;
};

function normalizeUsersResponse(payload: unknown): { users: AdminUser[]; total: number } {
  if (Array.isArray(payload)) {
    return { users: payload.map(normalizeAdminUser), total: payload.length };
  }

  const response = payload as AdminUsersResponse | null | undefined;
  const users =
    response?.users ??
    response?.items ??
    response?.results ??
    response?.data ??
    [];

  const total =
    response?.total ??
    response?.count ??
    response?.total_items ??
    response?.total_count ??
    users.length;

  return {
    users: users.map(normalizeAdminUser),
    total,
  };
}

export interface AdminUsersFilter {
  q?: string;
  is_active?: boolean;
  is_superadmin?: boolean;
  universidad?: string;
}

export async function getAdminUsers(
  token: string,
  skip = 0,
  limit = 50,
  filters: AdminUsersFilter = {}
): Promise<{ users: AdminUser[]; total: number }> {
  const params = new URLSearchParams({
    skip: String(skip),
    limit: String(limit),
  });
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (typeof filters.is_active === 'boolean') params.set('is_active', String(filters.is_active));
  if (typeof filters.is_superadmin === 'boolean') params.set('is_superadmin', String(filters.is_superadmin));
  if (filters.universidad?.trim()) params.set('universidad', filters.universidad.trim());

  const response = await fetch(
    `${API_BASE_URL}/api/admin/users?${params.toString()}`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const payload = await response.json();
  return normalizeUsersResponse(payload);
}

export async function getUserDetail(
  token: string,
  userId: number
): Promise<AdminUser> {
  const response = await fetch(`${API_BASE_URL}/api/admin/users/${userId}`, {
    credentials: 'include',
    headers: buildAuthHeaders(token),
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return normalizeAdminUser(await response.json());
}

export async function changeUserPassword(
  token: string,
  userId: number,
  password: string,
  reason?: string
): Promise<{ success: boolean; message: string; user_id?: number }> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/users/${userId}/password`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ password, reason }),
    }
  );

  if (response.ok) {
    return response.json();
  }

  if (response.status === 400) {
    try {
      const body = await response.json();
      throw new Error(body.detail || body.message || 'Bad request');
    } catch {
      throw new Error('Bad request');
    }
  }

  if (response.status === 401) {
    throw new Error('Unauthorized');
  }

  if (response.status === 403) {
    throw new Error('Forbidden');
  }

  const text = await response.text();
  throw new Error(text || 'Error updating password');
}

export async function activateUser(
  token: string,
  userId: number,
  isActive: boolean
): Promise<AdminUser> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/users/${userId}/activate`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ is_active: isActive }),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return normalizeAdminUser(await response.json());
}

// ==================== REPORTS ====================

export async function downloadReport(
  token: string,
  format: 'excel' | 'pdf'
): Promise<Blob> {
  const endpoint =
    format === 'excel' ? 'students-excel' : 'students-pdf';

  const response = await fetch(
    `${API_BASE_URL}/api/admin/reports/${endpoint}`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.blob();
}

// ==================== AUDIT ====================

export interface AuditAction {
  id: number;
  admin_id: number;
  admin_username: string;
  target_user_id?: number;
  target_username?: string;
  action_type: string;
  reason?: string;
  ip_address?: string;
  created_at: string;
}

function normalizeAuditResponse(payload: unknown): { actions: AuditAction[]; total: number } {
  if (Array.isArray(payload)) {
    return { actions: payload as AuditAction[], total: payload.length };
  }

  const response = payload as Record<string, unknown> | null | undefined;
  const actions = (
    response?.actions ??
    response?.items ??
    response?.results ??
    response?.data ??
    []
  ) as AuditAction[];

  const total = Number(
    response?.total ??
      response?.count ??
      response?.total_items ??
      response?.total_count ??
      actions.length
  );

  return {
    actions,
    total,
  };
}

export async function getAuditLog(
  token: string,
  limit = 50,
  offset = 0,
  actionType?: string
): Promise<{ actions: AuditAction[]; total: number }> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (actionType && actionType !== 'all') {
    params.set('action_type', actionType);
  }

  const response = await fetch(
    `${API_BASE_URL}/api/admin/audit/actions?${params.toString()}`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const payload = await response.json();
  return normalizeAuditResponse(payload);
}

export interface UserAuditReport {
  target_user_id: number;
  total_actions: number;
  action_summary: Record<string, number>;
  actions: AuditAction[];
}

export async function getUserAuditReport(
  token: string,
  userId: number
): Promise<UserAuditReport> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/audit/user/${userId}`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

// ==================== DASHBOARD ====================

export interface DashboardStats {
  total_users: number;
  active_users: number;
  total_conversations: number;
  total_analyses: number;
  new_users_today: number;
  new_conversations_today: number;
}

export async function getDashboardStats(
  token: string
): Promise<DashboardStats> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/dashboard/stats`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}
