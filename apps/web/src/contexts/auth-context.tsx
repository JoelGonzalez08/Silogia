'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE_URL, COOKIE_SESSION_SENTINEL } from '@/lib/api-client';
import type { User } from '@/lib/types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string, redirectTo?: string) => Promise<void>;
  register: (
    email: string,
    username: string,
    password: string,
    full_name?: string,
    country?: string,
    profession?: string,
    extraFields?: Partial<User>
  ) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getSafeRedirect(target?: string): string {
  if (!target || !target.startsWith('/') || target.startsWith('//')) {
    return '/analyzer';
  }
  return target;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem('auth_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem('auth_user') ? COOKIE_SESSION_SENTINEL : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  // Verify HttpOnly session cookie on mount and scrub legacy localStorage auth_token
  useEffect(() => {
    const loadAuth = async () => {
      try {
        localStorage.removeItem('auth_token');
      } catch {
        // Ignore storage errors
      }

      try {
        const response = await fetch(`${API_BASE_URL}/api/users/me`, {
          credentials: 'include',
          signal: AbortSignal.timeout(5000),
        });

        if (response.ok) {
          const userData = await response.json();
          setUser(userData);
          setToken(COOKIE_SESSION_SENTINEL);
          localStorage.setItem('auth_user', JSON.stringify(userData));
        } else if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('auth_user');
          setToken(null);
          setUser(null);
        }
      } catch {
        // Keep cached profile on transient offline/network error
      } finally {
        setIsLoading(false);
      }
    };

    loadAuth();
  }, []);

  const login = async (username: string, password: string, redirectTo = '/analyzer') => {
    const response = await fetch(`${API_BASE_URL}/api/users/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Credenciales inválidas');
    }

    const data = await response.json();

    try {
      localStorage.removeItem('auth_token');
    } catch {
      // Ignore storage errors
    }

    const userResponse = await fetch(`${API_BASE_URL}/api/users/me`, {
      credentials: 'include',
      headers: data.token ? { Authorization: `Bearer ${data.token}` } : undefined,
    });

    if (userResponse.ok) {
      const completeUserData = await userResponse.json();
      setUser(completeUserData);
      localStorage.setItem('auth_user', JSON.stringify(completeUserData));
    } else {
      setUser(data.user);
      localStorage.setItem('auth_user', JSON.stringify(data.user));
    }

    setToken(COOKIE_SESSION_SENTINEL);
    router.push(getSafeRedirect(redirectTo));
  };

  const register = async (
    email: string,
    username: string,
    password: string,
    full_name?: string,
    country?: string,
    profession?: string,
    extraFields?: Partial<User>
  ) => {
    const response = await fetch(`${API_BASE_URL}/api/users/register`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        username,
        password,
        full_name,
        country,
        profession,
        ...extraFields,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Error al crear la cuenta');
    }

    await login(username, password, '/analyzer');
  };

  const logout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/users/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore network errors on logout
    } finally {
      setToken(null);
      setUser(null);
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      router.push('/login');
    }
  };

  const updateUser = async (data: Partial<User>) => {
    if (!token) throw new Error('Not authenticated');

    const response = await fetch(`${API_BASE_URL}/api/users/me`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error('Update failed');
    }

    const updatedUser = await response.json();
    setUser(updatedUser);
    localStorage.setItem('auth_user', JSON.stringify(updatedUser));
  };

  const refreshUser = async () => {
    if (!token) return;
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/me`, {
        credentials: 'include',
      });
      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
        localStorage.setItem('auth_user', JSON.stringify(userData));
      }
    } catch {
      // Silently keep cached data
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
