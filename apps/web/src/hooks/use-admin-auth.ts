'use client';

import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export function useAdminAuth() {
  const { user, token, isLoading } = useAuth();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (isLoading) return;

    const isAdminUser = user?.is_superadmin === true;

    if (!isAdminUser) {
      router.push('/');
      setIsAdmin(false);
    } else {
      setIsAdmin(true);
    }
  }, [user, isLoading, router]);

  return {
    isAdmin,
    isLoading,
    user,
    token,
    isAuthenticated: !!token && isAdmin,
  };
}
