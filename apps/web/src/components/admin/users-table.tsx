'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  activateUser,
  AdminUser,
  changeUserPassword,
  getAdminUsers,
  getUserAuditReport,
  getUserDetail,
  UserAuditReport,
} from '@/lib/admin-api-client';
import { useAuth } from '@/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';

interface UsersTableProps {
  token: string;
}

const PAGE_SIZE = 20;
const MIN_PASS = 8;

export function UsersTable({ token }: UsersTableProps) {
  const { logout } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'student'>('all');

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordReason, setPasswordReason] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [confirmToggleUser, setConfirmToggleUser] = useState<AdminUser | null>(null);
  const [detailUser, setDetailUser] = useState<AdminUser | null>(null);
  const [detailAudit, setDetailAudit] = useState<UserAuditReport | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setDebouncedSearch(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await getAdminUsers(token, page * PAGE_SIZE, PAGE_SIZE, {
        q: debouncedSearch || undefined,
        is_active:
          statusFilter === 'all' ? undefined : statusFilter === 'active',
        is_superadmin:
          roleFilter === 'all' ? undefined : roleFilter === 'admin',
      });
      setUsers(data.users || []);
      setTotal(data.total ?? 0);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Error cargando usuarios',
        description: err instanceof Error ? err.message : 'Error al consultar usuarios',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch, statusFilter, roleFilter]);

  const executeToggleActive = async (user: AdminUser) => {
    try {
      const updated = await activateUser(token, user.id, !user.is_active);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, ...updated } : u))
      );
      toast({
        title: updated.is_active ? 'Usuario activado' : 'Usuario desactivado',
        description: `@${user.username} fue ${updated.is_active ? 'activado' : 'desactivado'}.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'No se pudo actualizar el estado',
        description: err instanceof Error ? err.message : 'Error actualizando usuario',
      });
    } finally {
      setConfirmToggleUser(null);
    }
  };

  const handlePasswordChange = async () => {
    if (!selectedUser) return;
    if (!newPassword || newPassword.length < MIN_PASS) {
      toast({
        variant: 'destructive',
        title: 'Contraseña inválida',
        description: `La contraseña debe tener al menos ${MIN_PASS} caracteres.`,
      });
      return;
    }

    setPasswordLoading(true);
    try {
      await changeUserPassword(
        token,
        selectedUser.id,
        newPassword,
        passwordReason.trim() || 'Cambio desde panel admin'
      );
      toast({
        title: 'Contraseña actualizada',
        description: `Se revocaron las sesiones activas de @${selectedUser.username}.`,
      });
      setShowPasswordDialog(false);
      setNewPassword('');
      setPasswordReason('');
      setSelectedUser(null);
      await loadUsers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error changing password';
      if (msg === 'Unauthorized') {
        try {
          await logout();
        } catch {
          // ignore
        }
        router.push('/login');
        return;
      }
      toast({
        variant: 'destructive',
        title: 'Error',
        description:
          msg === 'Forbidden' ? 'No tienes permisos para realizar esta acción' : msg,
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleOpenDetail = async (user: AdminUser) => {
    setDetailUser(user);
    setDetailAudit(null);
    setDetailLoading(true);
    try {
      const [freshUser, auditReport] = await Promise.all([
        getUserDetail(token, user.id),
        getUserAuditReport(token, user.id),
      ]);
      setDetailUser(freshUser);
      setDetailAudit(auditReport);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: err instanceof Error ? err.message : 'No se pudo cargar el detalle',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, (page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            placeholder="Buscar por usuario, email, nombre o universidad..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(v: 'all' | 'active' | 'inactive') => {
            setPage(0);
            setStatusFilter(v);
          }}
        >
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los estados</SelectItem>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="inactive">Inactivos</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={roleFilter}
          onValueChange={(v: 'all' | 'admin' | 'student') => {
            setPage(0);
            setRoleFilter(v);
          }}
        >
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder="Rol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los roles</SelectItem>
            <SelectItem value="student">Estudiantes / Otros</SelectItem>
            <SelectItem value="admin">Superadmins</SelectItem>
          </SelectContent>
        </Select>

        <Button variant="outline" onClick={loadUsers} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Universidad / Carrera</TableHead>
                <TableHead className="text-center">Conversaciones</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length > 0 ? (
                users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium flex items-center gap-1.5">
                          @{user.username}
                          {user.is_superadmin && (
                            <Badge variant="secondary" className="text-[10px]">
                              Admin
                            </Badge>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {user.full_name || 'Sin nombre'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{user.email}</TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span>{user.universidad || '-'}</span>
                        {user.carrera && (
                          <span className="text-xs text-muted-foreground">{user.carrera}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-medium">
                      {user.total_conversations ?? 0}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.is_active ? 'default' : 'destructive'}>
                        {user.is_active ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenDetail(user)}
                          title="Ver detalle y auditoría"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedUser(user);
                            setShowPasswordDialog(true);
                          }}
                          className="text-xs"
                        >
                          <KeyRound className="h-3.5 w-3.5 mr-1" />
                          Clave
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (user.is_active) {
                              setConfirmToggleUser(user);
                            } else {
                              executeToggleActive(user);
                            }
                          }}
                          className="text-xs"
                        >
                          {user.is_active ? (
                            <>
                              <UserX className="h-3.5 w-3.5 mr-1 text-destructive" />
                              Desactivar
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                              Activar
                            </>
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    {loading ? 'Cargando usuarios...' : 'No se encontraron usuarios con esos filtros.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Mostrando {rangeStart}–{rangeEnd} de {total} usuarios
        </span>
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
          <span className="px-2">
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

      {/* Password Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar contraseña de @{selectedUser?.username}</DialogTitle>
            <DialogDescription>
              Debe tener al menos {MIN_PASS} caracteres. Al guardar se revocarán todas sus sesiones activas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="block text-sm font-medium mb-1.5">Nueva contraseña</label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Motivo (auditoría)</label>
              <Input
                type="text"
                value={passwordReason}
                onChange={(e) => setPasswordReason(e.target.value)}
                placeholder="Opcional: Solicitud del usuario"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setShowPasswordDialog(false);
                  setNewPassword('');
                  setPasswordReason('');
                }}
              >
                Cancelar
              </Button>
              <Button
                onClick={handlePasswordChange}
                disabled={passwordLoading || newPassword.length < MIN_PASS}
              >
                {passwordLoading ? 'Guardando...' : 'Cambiar contraseña'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation */}
      <AlertDialog
        open={Boolean(confirmToggleUser)}
        onOpenChange={(open) => {
          if (!open) setConfirmToggleUser(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              Desactivar a @{confirmToggleUser?.username}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se cerrarán sus sesiones activas y no podrá iniciar sesión hasta ser reactivado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmToggleUser && executeToggleActive(confirmToggleUser)}
            >
              Desactivar cuenta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* User Detail + Audit Modal */}
      <Dialog
        open={Boolean(detailUser)}
        onOpenChange={(open) => {
          if (!open) setDetailUser(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalle de @{detailUser?.username}</DialogTitle>
            <DialogDescription>Información de perfil y bitácora administrativa</DialogDescription>
          </DialogHeader>
          {detailUser && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg border bg-muted/30">
                <div>
                  <span className="text-xs text-muted-foreground">Nombre</span>
                  <p className="font-medium">{detailUser.full_name || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Email</span>
                  <p className="font-medium break-all">{detailUser.email}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Universidad</span>
                  <p className="font-medium">{detailUser.universidad || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Carrera / Área</span>
                  <p className="font-medium">{detailUser.carrera || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Conversaciones activas</span>
                  <p className="font-medium">{detailUser.total_conversations ?? 0}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Registro</span>
                  <p className="font-medium">
                    {new Date(detailUser.created_at).toLocaleDateString('es-ES')}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">
                  Acciones administrativas ({detailAudit?.total_actions ?? 0})
                </h4>
                {detailLoading ? (
                  <p className="text-muted-foreground">Cargando historial...</p>
                ) : detailAudit && detailAudit.actions.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {detailAudit.actions.map((act) => (
                      <div key={act.id} className="p-2 border rounded text-xs flex justify-between gap-2">
                        <div>
                          <span className="font-semibold">{act.action_type}</span>
                          {act.reason && <p className="text-muted-foreground">{act.reason}</p>}
                        </div>
                        <span className="text-muted-foreground shrink-0">
                          {new Date(act.created_at).toLocaleDateString('es-ES')}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Sin acciones registradas.</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
