'use client';

import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useState } from 'react';
import { downloadReport } from '@/lib/admin-api-client';
import { useAdminAccess } from '@/hooks/use-admin-access';

export default function ReportsPage() {
  const { token } = useAuth();
  const { isAdmin, isLoading } = useAdminAccess();
  const router = useRouter();
  const [loading, setLoading] = useState<'excel' | 'pdf' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  const handleDownload = async (format: 'excel' | 'pdf') => {
    setLoading(format);
    setError('');
    setSuccess('');

    try {
      const blob = await downloadReport(token, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte-estudiantes-${new Date().toISOString().split('T')[0]}.${
        format === 'excel' ? 'xlsx' : 'pdf'
      }`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setSuccess(`Reporte ${format === 'excel' ? 'Excel' : 'PDF'} descargado correctamente`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Error descargando reporte ${format}`
      );
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Reportes</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Descarga reportes de usuarios, conversaciones y análisis
        </p>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-700 text-red-700 dark:text-red-200 px-4 py-3 rounded">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-900/20 border border-green-700 text-green-700 dark:text-green-200 px-4 py-3 rounded">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-start justify-between mb-4">
            <h3 className="text-lg font-semibold">Reporte Excel</h3>
            <span className="text-2xl">📊</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            Descarga un archivo Excel con todos los usuarios, conversaciones y estadísticas. Ideal para análisis en hojas de cálculo.
          </p>
          <Button
            onClick={() => handleDownload('excel')}
            disabled={loading !== null}
            className="w-full"
          >
            {loading === 'excel' ? 'Descargando...' : 'Descargar Excel'}
          </Button>
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between mb-4">
            <h3 className="text-lg font-semibold">Reporte PDF</h3>
            <span className="text-2xl">📄</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            Descarga un PDF formateado con resumen de usuarios, métricas de uso y gráficos de actividad.
          </p>
          <Button
            onClick={() => handleDownload('pdf')}
            disabled={loading !== null}
            className="w-full"
          >
            {loading === 'pdf' ? 'Descargando...' : 'Descargar PDF'}
          </Button>
        </Card>
      </div>

      <Card className="p-6">
        <h3 className="font-semibold mb-3">Información de reportes</h3>
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <li>• <strong>Excel:</strong> Ideal para filtros, gráficos y análisis avanzado</li>
          <li>• <strong>PDF:</strong> Mejor para presentaciones y distribución formal</li>
          <li>• Los reportes incluyen datos hasta hace 30 días</li>
          <li>• Los reportes se generan en tiempo real</li>
        </ul>
      </Card>
    </div>
  );
}
