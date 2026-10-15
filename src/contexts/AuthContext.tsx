import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiAuth, UserSummary } from '../lib/apiAuth';

export type Role = 'user' | 'police' | 'doctor' | 'court' | 'admin' | 'investigator' | 'super_admin' | 'auditor';

export interface AuthContextType {
  user: UserSummary | null;
  role: Role | string | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserSummary>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (permissionKey: string) => boolean;
  hasRole: (roleName: string) => boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  token: null,
  loading: true,
  login: async () => { throw new Error('Auth not initialized'); },
  signOut: async () => {},
  refreshUser: async () => {},
  hasPermission: () => false,
  hasRole: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('auth_token'));
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem('auth_token');
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiAuth.me(storedToken);
      setUser(data);
      setToken(storedToken);
      localStorage.setItem('auth_user', JSON.stringify(data));
    } catch {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<UserSummary> => {
    setLoading(true);
    try {
      const resp = await apiAuth.login(email, password);
      localStorage.setItem('auth_token', resp.token);
      localStorage.setItem('auth_user', JSON.stringify(resp.user));
      setToken(resp.token);
      setUser(resp.user);
      return resp.user;
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    const currentToken = token || localStorage.getItem('auth_token');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    setUser(null);
    setToken(null);
    if (currentToken) {
      await apiAuth.logout(currentToken);
    }
  };

  const hasRole = useCallback((roleName: string): boolean => {
    if (!user) return false;
    const target = roleName.trim().toUpperCase();
    if (user.role && user.role.toUpperCase() === target) return true;
    if (user.roles && user.roles.some(r => r.toUpperCase() === target)) return true;
    return false;
  }, [user]);

  const hasPermission = useCallback((permissionKey: string): boolean => {
    if (!user) return false;
    // Super Admin has all permissions
    if (hasRole('SUPER_ADMIN')) return true;
    if (!user.permissions || !Array.isArray(user.permissions)) return false;
    return user.permissions.includes(permissionKey);
  }, [user, hasRole]);

  // Backward compatibility: single primary role mapped to lowercase
  const role = user?.role ? (user.role.toLowerCase() as Role) : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        token,
        loading,
        login,
        signOut,
        refreshUser,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
