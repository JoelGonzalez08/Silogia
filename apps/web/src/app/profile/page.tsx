
'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Save, AlertCircle, KeyRound } from 'lucide-react';
import { changeOwnPassword } from '@/lib/api-client';

export default function ProfilePage() {
  const { user, token, updateUser, refreshUser } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [countryOther, setCountryOther] = useState('');
  const [professionOther, setProfessionOther] = useState('');
  const [carreraOther, setCarreraOther] = useState('');
  const [formData, setFormData] = useState({
    full_name: '',
    bio: '',
    country: '',
    profession: '',
    avatar_url: '',
    universidad: '',
    curso: '',
    edad: '',
    carrera: '',
    semestre: '',
    experiencia_previa: '',
  });

  // Obtener datos frescos del servidor al montar
  useEffect(() => {
    refreshUser();
  }, []);

  // Sincronizar formData con los datos del usuario cuando se carga
  useEffect(() => {
    if (user) {
      const predefinedCountries = ['México', 'España', 'Argentina', 'Colombia', 'Chile', 'Perú', 'Venezuela', 'Ecuador', 'Guatemala', 'Cuba', 'Bolivia', 'República Dominicana', 'Honduras', 'Paraguay', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panamá', 'Uruguay'];
      const predefinedProfessions = ['Estudiante', 'Docente', 'Investigador', 'Abogado', 'Periodista', 'Escritor', 'Desarrollador', 'Consultor', 'Empresario'];
      const predefinedAreas = ['Física, Matemáticas y Ciencias de la Tierra', 'Biología y Química', 'Medicina y Ciencias de la Salud', 'Humanidades y Ciencias de la Conducta', 'Ciencias Sociales y Económicas', 'Biotecnología y Ciencias Agropecuarias', 'Ingeniería y Tecnología', 'Artes y Diseño'];
      const userCountry = user.country || '';
      const userProfession = user.profession || '';
      const userCarrera = user.carrera || '';
      const isOtherCountry = userCountry && !predefinedCountries.includes(userCountry);
      const isOtherProfession = userProfession && !predefinedProfessions.includes(userProfession);

      // Para Docente/Investigador, detectar si carrera es un área predefinida o "Otra"
      const isDocenteOrInvestigador = userProfession === 'Docente' || userProfession === 'Investigador';
      const isOtherArea = isDocenteOrInvestigador && userCarrera && !predefinedAreas.includes(userCarrera);

      setFormData({
        full_name: user.full_name || '',
        bio: user.bio || '',
        country: isOtherCountry ? 'Otro' : userCountry,
        profession: isOtherProfession ? 'Otro' : userProfession,
        avatar_url: user.avatar_url || '',
        universidad: user.universidad || '',
        curso: user.curso || '',
        edad: user.edad || '',
        carrera: isOtherArea ? 'Otra' : userCarrera,
        semestre: user.semestre || '',
        experiencia_previa: user.experiencia_previa || '',
      });
      setCountryOther(isOtherCountry ? userCountry : '');
      setProfessionOther(isOtherProfession ? userProfession : '');
      setCarreraOther(isOtherArea ? userCarrera : '');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const resolvedCarrera = formData.carrera === 'Otra' ? carreraOther : formData.carrera;
      const dataToSend = {
        ...formData,
        country: formData.country === 'Otro' ? countryOther : formData.country,
        profession: formData.profession === 'Otro' ? professionOther : formData.profession,
        carrera: resolvedCarrera,
      };
      await updateUser(dataToSend);
      toast({
        title: 'Perfil actualizado',
        description: 'Tu información ha sido guardada exitosamente',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'No se pudo actualizar el perfil',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (newPassword.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Contraseña inválida',
        description: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'No coinciden',
        description: 'La confirmación de contraseña no coincide.',
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      await changeOwnPassword(currentPassword, newPassword, token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: 'Contraseña actualizada',
        description: 'Tu contraseña se cambió correctamente y se cerraron otras sesiones activas.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'No se pudo cambiar la contraseña',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const isInstitutionalEmail = (email: string) => {
    const lower = email.toLowerCase();
    const institutionalPatterns = ['.edu', '.ac.', '.gob.', '.gov.', '.university', '.uni.'];
    if (institutionalPatterns.some(pattern => lower.includes(pattern))) return true;
    const domain = lower.split('@')[1];
    if (!domain) return false;
    const ccTLDs = ['mx', 'es', 'ar', 'co', 'cl', 'pe', 've', 'ec', 'gt', 'cu', 'bo', 'do', 'hn', 'py', 'sv', 'ni', 'cr', 'pa', 'uy', 'br', 'pt'];
    const tld = domain.split('.').pop();
    return tld ? ccTLDs.includes(tld) : false;
  };

  if (!user) return null;

  return (
    <ProtectedRoute>
      <div className="container max-w-4xl py-8 px-4">
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold">Mi Perfil</h1>
            <p className="text-muted-foreground">Administra tu información personal</p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {/* Avatar Card */}
            <Card className="md:col-span-1">
              <CardHeader>
                <CardTitle>Foto de Perfil</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center space-y-4">
                <Avatar className="h-32 w-32">
                  <AvatarImage src={formData.avatar_url || undefined} alt={user.full_name || user.username} />
                  <AvatarFallback className="text-4xl">
                    {user.full_name?.charAt(0).toUpperCase() || user.username.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="w-full space-y-2">
                  <Label htmlFor="avatar_url">URL de Avatar</Label>
                  <Input
                    id="avatar_url"
                    type="url"
                    placeholder="https://..."
                    value={formData.avatar_url}
                    onChange={(e) => setFormData({ ...formData, avatar_url: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Info Card */}
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Información Personal</CardTitle>
                <CardDescription>Actualiza tus datos personales</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="username">Usuario</Label>
                      <Input
                        id="username"
                        value={user.username}
                        disabled
                        className="bg-muted"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        value={user.email}
                        disabled
                        className="bg-muted"
                      />
                      {!isInstitutionalEmail(user.email) && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          Se recomienda usar un correo institucional (.edu, .gob, o dominio de país)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="full_name">Nombre Completo <span className="text-red-500">*</span></Label>
                    <Input
                      id="full_name"
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      placeholder="Tu nombre completo"
                      required
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="country">País</Label>
                      <Select 
                        value={formData.country} 
                        onValueChange={(value) => { setFormData({ ...formData, country: value }); if (value !== 'Otro') setCountryOther(''); }}
                      >
                        <SelectTrigger id="country">
                          <SelectValue placeholder="Selecciona tu país" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="México">México</SelectItem>
                          <SelectItem value="España">España</SelectItem>
                          <SelectItem value="Argentina">Argentina</SelectItem>
                          <SelectItem value="Colombia">Colombia</SelectItem>
                          <SelectItem value="Chile">Chile</SelectItem>
                          <SelectItem value="Perú">Perú</SelectItem>
                          <SelectItem value="Venezuela">Venezuela</SelectItem>
                          <SelectItem value="Ecuador">Ecuador</SelectItem>
                          <SelectItem value="Guatemala">Guatemala</SelectItem>
                          <SelectItem value="Cuba">Cuba</SelectItem>
                          <SelectItem value="Bolivia">Bolivia</SelectItem>
                          <SelectItem value="República Dominicana">República Dominicana</SelectItem>
                          <SelectItem value="Honduras">Honduras</SelectItem>
                          <SelectItem value="Paraguay">Paraguay</SelectItem>
                          <SelectItem value="El Salvador">El Salvador</SelectItem>
                          <SelectItem value="Nicaragua">Nicaragua</SelectItem>
                          <SelectItem value="Costa Rica">Costa Rica</SelectItem>
                          <SelectItem value="Panamá">Panamá</SelectItem>
                          <SelectItem value="Uruguay">Uruguay</SelectItem>
                          <SelectItem value="Otro">Otro</SelectItem>
                        </SelectContent>
                      </Select>
                      {formData.country === 'Otro' && (
                        <Input
                          placeholder="Escribe tu país"
                          value={countryOther}
                          onChange={(e) => setCountryOther(e.target.value)}
                          className="mt-2"
                        />
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="profession">Profesión</Label>
                      <Select 
                        value={formData.profession} 
                        onValueChange={(value) => {
                          const updates: any = { ...formData, profession: value };
                          if (value !== 'Otro') setProfessionOther('');
                          if (value !== 'Estudiante') { updates.semestre = ''; }
                          if (value !== 'Estudiante' && value !== 'Docente' && value !== 'Investigador') { updates.carrera = ''; setCarreraOther(''); }
                          setFormData(updates);
                        }}
                      >
                        <SelectTrigger id="profession">
                          <SelectValue placeholder="Selecciona tu profesión" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Estudiante">Estudiante</SelectItem>
                          <SelectItem value="Docente">Docente</SelectItem>
                          <SelectItem value="Investigador">Investigador</SelectItem>
                          <SelectItem value="Abogado">Abogado</SelectItem>
                          <SelectItem value="Periodista">Periodista</SelectItem>
                          <SelectItem value="Escritor">Escritor</SelectItem>
                          <SelectItem value="Desarrollador">Desarrollador</SelectItem>
                          <SelectItem value="Consultor">Consultor</SelectItem>
                          <SelectItem value="Empresario">Empresario</SelectItem>
                          <SelectItem value="Otro">Otro</SelectItem>
                        </SelectContent>
                      </Select>
                      {formData.profession === 'Otro' && (
                        <Input
                          placeholder="Escribe tu profesión"
                          value={professionOther}
                          onChange={(e) => setProfessionOther(e.target.value)}
                          className="mt-2"
                        />
                      )}
                    </div>
                  </div>

                  {/* Información Académica */}
                  <div className="pt-4 border-t">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">Información Académica</h3>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="universidad">Universidad</Label>
                    <Input
                      id="universidad"
                      value={formData.universidad}
                      onChange={(e) => setFormData({ ...formData, universidad: e.target.value })}
                      placeholder="Nombre de tu universidad"
                    />
                  </div>

                  {formData.profession === 'Estudiante' && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="carrera">Carrera</Label>
                        <Input
                          id="carrera"
                          value={formData.carrera}
                          onChange={(e) => setFormData({ ...formData, carrera: e.target.value })}
                          placeholder="Ej: Ingeniería en Computación"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="semestre">Semestre</Label>
                        <Select
                          value={formData.semestre}
                          onValueChange={(value) => setFormData({ ...formData, semestre: value })}
                        >
                          <SelectTrigger id="semestre">
                            <SelectValue placeholder="Selecciona tu semestre" />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 12 }, (_, i) => (
                              <SelectItem key={i + 1} value={String(i + 1)}>{`${i + 1}° Semestre`}</SelectItem>
                            ))}
                            <SelectItem value="Egresado">Egresado</SelectItem>
                            <SelectItem value="Posgrado">Posgrado</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}

                  {(formData.profession === 'Docente' || formData.profession === 'Investigador') && (
                    <div className="space-y-2">
                      <Label htmlFor="carrera">Área o Departamento</Label>
                      <Select
                        value={formData.carrera}
                        onValueChange={(value) => { setFormData({ ...formData, carrera: value }); if (value !== 'Otra') setCarreraOther(''); }}
                      >
                        <SelectTrigger id="carrera">
                          <SelectValue placeholder="Selecciona tu área" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Física, Matemáticas y Ciencias de la Tierra">Física, Matemáticas y Ciencias de la Tierra</SelectItem>
                          <SelectItem value="Biología y Química">Biología y Química</SelectItem>
                          <SelectItem value="Medicina y Ciencias de la Salud">Medicina y Ciencias de la Salud</SelectItem>
                          <SelectItem value="Humanidades y Ciencias de la Conducta">Humanidades y Ciencias de la Conducta</SelectItem>
                          <SelectItem value="Ciencias Sociales y Económicas">Ciencias Sociales y Económicas</SelectItem>
                          <SelectItem value="Biotecnología y Ciencias Agropecuarias">Biotecnología y Ciencias Agropecuarias</SelectItem>
                          <SelectItem value="Ingeniería y Tecnología">Ingeniería y Tecnología</SelectItem>
                          <SelectItem value="Artes y Diseño">Artes y Diseño</SelectItem>
                          <SelectItem value="Otra">Otra</SelectItem>
                        </SelectContent>
                      </Select>
                      {formData.carrera === 'Otra' && (
                        <Input
                          placeholder="Escribe tu área o departamento"
                          value={carreraOther}
                          onChange={(e) => setCarreraOther(e.target.value)}
                          className="mt-2"
                        />
                      )}
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="curso">Curso</Label>
                      <Input
                        id="curso"
                        value={formData.curso}
                        onChange={(e) => setFormData({ ...formData, curso: e.target.value })}
                        placeholder="Nombre del curso"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="edad">Rango de Edad</Label>
                      <Select
                        value={formData.edad}
                        onValueChange={(value) => setFormData({ ...formData, edad: value })}
                      >
                        <SelectTrigger id="edad">
                          <SelectValue placeholder="Selecciona tu rango de edad" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="13-17">13-17 años</SelectItem>
                          <SelectItem value="18-24">18-24 años</SelectItem>
                          <SelectItem value="25-34">25-34 años</SelectItem>
                          <SelectItem value="35-44">35-44 años</SelectItem>
                          <SelectItem value="45-54">45-54 años</SelectItem>
                          <SelectItem value="55+">55+ años</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="experiencia_previa">¿Has escrito protocolos o artículos previamente?</Label>
                    <Select
                      value={formData.experiencia_previa}
                      onValueChange={(value) => setFormData({ ...formData, experiencia_previa: value })}
                    >
                      <SelectTrigger id="experiencia_previa">
                        <SelectValue placeholder="Selecciona una opción" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Sí">Sí</SelectItem>
                        <SelectItem value="No">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bio">Biografía</Label>
                    <Textarea
                      id="bio"
                      value={formData.bio}
                      onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                      placeholder="Cuéntanos un poco sobre ti..."
                      rows={4}
                    />
                  </div>

                  <Button type="submit" disabled={isLoading} className="w-full">
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" />
                        Guardar Cambios
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Password Security Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                Seguridad y Contraseña
              </CardTitle>
              <CardDescription>
                Actualiza tu contraseña de acceso (mínimo 8 caracteres). Al cambiarla se cerrarán tus otras sesiones activas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="current_password">Contraseña actual</Label>
                  <Input
                    id="current_password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="new_password">Nueva contraseña</Label>
                    <Input
                      id="new_password"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm_password">Confirmar nueva contraseña</Label>
                    <Input
                      id="confirm_password"
                      type="password"
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <Button type="submit" variant="outline" disabled={isChangingPassword}>
                  {isChangingPassword ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Actualizando...
                    </>
                  ) : (
                    <>
                      <KeyRound className="mr-2 h-4 w-4" />
                      Cambiar Contraseña
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Account Info Card */}
          <Card>
            <CardHeader>
              <CardTitle>Información de la Cuenta</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Estado de la cuenta:</span>
                <span className="font-medium text-green-600">
                  {user.is_active ? 'Activa' : 'Inactiva'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Email verificado:</span>
                <span className="font-medium">
                  {user.email_verified ? 'Sí' : 'No'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Miembro desde:</span>
                <span className="font-medium">
                  {new Date(user.created_at).toLocaleDateString('es-ES', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
