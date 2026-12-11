'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  ClipboardList,
  FileText,
  MessageSquare,
  RefreshCw,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { DashboardStats, getDashboardStats } from '@/lib/admin-api-client';

export default function AdminPage() {
  const { token } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await getDashboardStats(token);
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las estadísticas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const kpiCards = stats
    ? [
        { label: 'Usuarios Totales', value: stats.total_users, icon: Users, accent: 'text-blue-600' },
        { label: 'Usuarios Activos', value: stats.active_users, icon: UserCheck, accent: 'text-emerald-600' },
        { label: 'Nuevos Hoy', value: stats.new_users_today, icon: UserPlus, accent: 'text-indigo-600' },
        { label: 'Conversaciones', value: stats.total_conversations, icon: MessageSquare, accent: 'text-violet-600' },
        { label: 'Análisis Totales', value: stats.total_analyses, icon: Sparkles, accent: 'text-amber-600' },
        { label: 'Conversaciones Hoy', value: stats.new_conversations_today, icon: Activity, accent: 'text-cyan-600' },
      ]
    : [];

  const chartData = stats
    ? [
        { metric: 'Usuarios', total: stats.total_users },
        { metric: 'Activos', total: stats.active_users },
        { metric: 'Conversaciones', total: stats.total_conversations },
        { metric: 'Análisis', total: stats.total_analyses },
      ]
    : [];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Panel de Administración</h1>
          <p className="text-muted-foreground">
            Métricas en tiempo real, gestión de usuarios, reportes y auditoría
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadStats} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </Button>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading && !stats
          ? Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-28" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-16" />
                </CardContent>
              </Card>
            ))
          : kpiCards.map((kpi) => (
              <Card key={kpi.label}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardDescription className="font-medium">{kpi.label}</CardDescription>
                  <kpi.icon className={`h-5 w-5 ${kpi.accent}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{kpi.value}</div>
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Chart + Quick links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="h-5 w-5 text-primary" />
              Resumen de Actividad de la Plataforma
            </CardTitle>
            <CardDescription>Volumen acumulado de usuarios, conversaciones y análisis</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="metric" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="total" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Sin datos disponibles
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="p-5 hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">Usuarios</h3>
              <Users className="w-6 h-6 text-blue-500" />
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Filtrar cuentas, revisar detalles, cambiar contraseñas o activar/desactivar.
            </p>
            <Button className="w-full" variant="outline" asChild>
              <Link href="/admin/users">Ir a Usuarios</Link>
            </Button>
          </Card>

          <Card className="p-5 hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">Reportes</h3>
              <FileText className="w-6 h-6 text-green-500" />
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Descargar reportes consolidados en Excel y PDF con métricas académicas.
            </p>
            <Button className="w-full" variant="outline" asChild>
              <Link href="/admin/reports">Ir a Reportes</Link>
            </Button>
          </Card>

          <Card className="p-5 hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">Auditoría</h3>
              <ClipboardList className="w-6 h-6 text-purple-500" />
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Consultar bitácora completa de acciones administrativas e IPs.
            </p>
            <Button className="w-full" variant="outline" asChild>
              <Link href="/admin/audit">Ir a Auditoría</Link>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
