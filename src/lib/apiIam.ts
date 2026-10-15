import { getBackendBaseUrl, UserSummary } from './apiAuth';

const getIamUrl = () => `${getBackendBaseUrl()}/api/iam`;

export interface RoleDto {
  id: number;
  roleName: string;
  description: string;
  systemRole: boolean;
  permissions: string[];
  userCount: number;
}

export interface PermissionDto {
  id: number;
  permissionKey: string;
  name: string;
  description: string;
  module: string;
}

export interface IamAuditLogDto {
  id: number;
  actorEmail: string;
  targetEmail: string;
  action: string;
  details: string;
  ipAddress: string;
  timestamp: string;
}

const getHeaders = () => {
  const token = localStorage.getItem('auth_token') || '';
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
};

export const apiIam = {
  listUsers: async (search?: string, page = 0, size = 50) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (search) params.append('search', search);
    const res = await fetch(`${getIamUrl()}/users?${params.toString()}`, {
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to list personnel accounts');
    return data;
  },

  createUser: async (payload: {
    email: string;
    name?: string;
    badgeNumber?: string;
    department?: string;
    roles: string[];
    initialPassword?: string;
  }) => {
    const res = await fetch(`${getIamUrl()}/users`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create personnel account');
    return data;
  },

  updateUser: async (id: number, payload: {
    name?: string;
    badgeNumber?: string;
    department?: string;
    roles?: string[];
    status?: string;
  }) => {
    const res = await fetch(`${getIamUrl()}/users/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update personnel account');
    return data as UserSummary;
  },

  setUserStatus: async (id: number, status: string) => {
    const res = await fetch(`${getIamUrl()}/users/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to change account status');
    return data as UserSummary;
  },

  resetPassword: async (id: number) => {
    const res = await fetch(`${getIamUrl()}/users/${id}/reset-password`, {
      method: 'POST',
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to reset password');
    return data as { email: string; temporaryPassword: string; message: string };
  },

  listRoles: async (): Promise<RoleDto[]> => {
    const res = await fetch(`${getIamUrl()}/roles`, {
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to list roles');
    return data;
  },

  createRole: async (payload: { roleName: string; description: string; permissions: string[] }): Promise<RoleDto> => {
    const res = await fetch(`${getIamUrl()}/roles`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create role');
    return data;
  },

  updateRole: async (id: number, payload: { description?: string; permissions?: string[] }): Promise<RoleDto> => {
    const res = await fetch(`${getIamUrl()}/roles/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update role');
    return data;
  },

  deleteRole: async (id: number) => {
    const res = await fetch(`${getIamUrl()}/roles/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete role');
    return data;
  },

  listPermissions: async (): Promise<PermissionDto[]> => {
    const res = await fetch(`${getIamUrl()}/permissions`, {
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to list permissions');
    return data;
  },

  listAuditLogs: async (page = 0, size = 50) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    const res = await fetch(`${getIamUrl()}/audit-logs?${params.toString()}`, {
      headers: getHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch IAM audit logs');
    return data;
  }
};
