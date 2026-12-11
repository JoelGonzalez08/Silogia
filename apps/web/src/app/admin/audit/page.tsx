'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/auth-context';
import { AuditAction, getAuditLog } from '@/lib/admin-api-client';

const PAGE_SIZE = 25;

export default function AuditPage() {
  const { token } = useAuth();
  const [actions, setActions] = useState<AuditAction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [actionFilter, setActionFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const loadAudit = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await getAuditLog(token, PAGE_SIZE, page * PAGE_SIZE, actionFilter);
      setActions(data.actions || []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading audit log');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, page, actionFilter]);

  const filteredActions = actions.filter(
    (action) =>
      (action.action_type || '').toLowerCase().includes(search.toLowerCase()) ||
      (action.reason || '').toLowerCase().includes(search.toLowerCase()) ||
      (action.ip_address || '').toLowerCase().includes(search.toLowerCase()) ||
      (action.admin_username || '').toLowerCase().includes(search.toLowerCase()) ||
      (action.target_username || '').toLowerCase().includes(search.toLowerCase())
  );

  const getActionBadgeColor = (action = '') => {
    if (action.includes('password') || action.includes('reset'))
      return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-300';
    if (action.includes('activate') && !action.includes('deactivate'))
      return 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300';
    if (action.includes('deactivate'))
      return 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300';
    if (action.includes('create'))
      return 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-300';
    return 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-300';
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-1">Auditoría</h1>
        <p className="text-muted-foreground">
          Registro completo de acciones administrativas realizadas en el sistema
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <Input
          type="text"
          placeholder="Filtrar página actual por admin, usuario, razón o IP..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Select
          value={actionFilter}
          onValueChange={(v) => {
            setPage(0);
            setActionFilter(v);
          }}
        >
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue placeholder="Tipo de acción" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las acciones</SelectItem>
            <SelectItem value="password_reset">Cambio de contraseña</SelectItem>
            <SelectItem value="activate">Activaciones</SelectItem>
            <SelectItem value="deactivate">Desactivaciones</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={loadAudit} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </Button>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded text-sm">
          {error}
        </div>
      )}

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Acción</TableHead>
                <TableHead>Admin</TableHead>
                <TableHead>Usuario Afectado</TableHead>
                <TableHead>Razón</TableHead>
                <TableHead>IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredActions.length > 0 ? (
                filteredActions.map((action) => (
                  <TableRow key={action.id}>
                    <TableCell className="text-sm whitespace-nowrap">
                      {new Date(action.created_at).toLocaleString('es-ES')}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${getActionBadgeColor(
                          action.action_type
                        )}`}
                      >
                        {action.action_type}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium">
                      {action.admin_username || `Admin #${action.admin_id}`}
                    </TableCell>
                    <TableCell>
                      {action.target_username ||
                        (action.target_user_id ? `User #${action.target_user_id}` : '-')}
                    </TableCell>
                    <TableCell className="text-sm">{action.reason || '-'}</TableCell>
                    <TableCell className="text-sm font-mono">
                      {action.ip_address || '-'}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                    {loading ? 'Cargando registros...' : 'No hay registros de auditoría.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Total de registros: {total}</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Anterior
          </Button>
          <span>
            Página {page + 1} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page + 1 >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <p className="text-sm text-muted-foreground">
          <strong>Leyenda:</strong> Los registros de auditoría se guardan automáticamente
          para cada acción administrativa (cambio de contraseña, activación/desactivación
          de usuarios, etc.). Se registra el administrador, usuario afectado, motivo e IP.
        </p>
      </Card>
    </div>
  );
}
