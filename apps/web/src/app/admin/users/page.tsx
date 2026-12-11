'use client';

import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { UsersTable } from '@/components/admin/users-table';
import { useAdminAccess } from '@/hooks/use-admin-access';

export default function UsersPage() {
  const { token } = useAuth();
  const { isAdmin, isLoading } = useAdminAccess();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAdmin === false) {
      router.push('/');
    }
  }, [isAdmin, isLoading, router]);

  if (isLoading || isAdmin === null || !token) {
    return (
      <div className="flex justify-center items-center h-96">
        <p className="text-slate-500">Cargando...</p>
      </div>
    );
  }
  if (isAdmin === false) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Gestionar Usuarios</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Cambiar contraseñas, activar/desactivar usuarios
        </p>
      </div>

      <UsersTable token={token} />
    </div>
  );
}
