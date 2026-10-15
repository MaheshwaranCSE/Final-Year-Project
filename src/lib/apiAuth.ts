export const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('blockvault_backend_url');
    if (custom && custom.trim()) {
      return custom.trim().replace(/\/+$/, '');
    }
    const envUrl = (import.meta as any).env?.VITE_API_URL;
    if (envUrl && envUrl.trim()) {
      return envUrl.trim().replace(/\/+$/, '');
    }
    if (
      window.location.hostname &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1' &&
      !window.location.hostname.includes('vercel.app')
    ) {
      return `${window.location.protocol}//${window.location.hostname}:8080`;
    }
  }
  return 'http://localhost:8080';
};

export const getApiUrl = () => `${getBackendBaseUrl()}/api/auth`;

export interface UserSummary {
  id: number;
  email: string;
  name: string;
  badgeNumber?: string;
  department?: string;
  status: 'ACTIVE' | 'DISABLED' | 'LOCKED' | string;
  mustChangePassword?: boolean;
  role: string;
  roles: string[];
  permissions: string[];
  permissionVersion?: number;
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export const apiAuth = {
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const res = await fetch(`${getApiUrl()}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Invalid email or password');
    }
    return data;
  },

  me: async (token: string): Promise<UserSummary> => {
    const res = await fetch(`${getApiUrl()}/me`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Session verification failed');
    }
    return data;
  },

  changePassword: async (currentPassword: string, newPassword: string, token: string) => {
    const res = await fetch(`${getApiUrl()}/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Password update failed');
    }
    return data;
  },

  logout: async (token?: string) => {
    try {
      if (token) {
        await fetch(`${getApiUrl()}/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
      }
    } catch {
      // Best-effort logout
    }
  }
};
