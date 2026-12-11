'use client';

import { useAuth } from '@/contexts/auth-context';
import { useEffect, useState } from 'react';

export function useAdminAccess() {
  const { user, token, isLoading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [checkingAdmin, setCheckingAdmin] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (isLoading) return;

    if (!cancelled) {
      setIsAdmin(user?.is_superadmin === true);
      setCheckingAdmin(false);
    }

    return () => {
      cancelled = true;
    };
  }, [isLoading, user]);

  return {
    isAdmin,
    isLoading: isLoading || checkingAdmin,
    token,
    user,
  };
}