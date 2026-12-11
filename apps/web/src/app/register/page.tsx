'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Loader2, UserPlus, AlertCircle } from 'lucide-react';
import Link from 'next/link';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('');
  const [countryOther, setCountryOther] = useState('');
  const [profession, setProfession] = useState('');
  const [professionOther, setProfessionOther] = useState('');
  const [universidad, setUniversidad] = useState(''); // input shown to user (label with sigla or free text or 'Otro')
  const [universidadOther, setUniversidadOther] = useState(''); // free text when user selects "Otro"
  const [curso, setCurso] = useState('');
  const [edad, setEdad] = useState('');
  const [carrera, setCarrera] = useState('');
  const [carreraOther, setCarreraOther] = useState('');
  const [semestre, setSemestre] = useState('');
  const [experienciaPrevia, setExperienciaPrevia] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();
  const { toast } = useToast();

  const isInstitutionalEmail = (emailValue: string) => {
    const lower = emailValue.toLowerCase();
    // Patrones institucionales clásicos
    const institutionalPatterns = ['.edu', '.ac.', '.gob.', '.gov.', '.university', '.uni.'];
    if (institutionalPatterns.some(pattern => lower.includes(pattern))) return true;
    // Dominios con ccTLD de país (ej: inaoep.mx, csic.es, conicet.ar)
    const domain = lower.split('@')[1];
    if (!domain) return false;
    const ccTLDs = ['mx', 'es', 'ar', 'co', 'cl', 'pe', 've', 'ec', 'gt', 'cu', 'bo', 'do', 'hn', 'py', 'sv', 'ni', 'cr', 'pa', 'uy', 'br', 'pt'];
    const tld = domain.split('.').pop();
    return tld ? ccTLDs.includes(tld) : false;
  };

  const resolvedCountry = country === 'Otro' ? countryOther : country;
  const resolvedProfession = profession === 'Otro' ? professionOther : profession;

  const UNIVERSITY_OPTIONS = [
    { label: 'Benemérita Universidad Autónoma de Puebla (BUAP)', sigla: 'BUAP' },
    { label: 'Universidad de la Sierra (UNISIERRA)', sigla: 'UNISIERRA' },
    { label: 'Instituto Nacional de Astrofísica, Óptica y Electrónica (INAOE)', sigla: 'INAOE' },
    { label: 'Instituto Tecnológico de Sonora (ITSON)', sigla: 'ITSON' },
    { label: 'Instituto Tecnológico de Nogales (ITN)', sigla: 'ITN' },
    { label: 'Universidad Tecnológica de Bolívar (UTB)', sigla: 'UTB' },
    { label: 'Tecnológico de Monterrey Campus (ITESM)', sigla: 'ITESM' },
    { label: 'Tecnológico Nacional de México Campus Ixtapaluca (TECNM)', sigla: 'TECNM' },
  ];
  const [uniFilter, setUniFilter] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isInstitutionalEmail(email)) {
      toast({
        variant: 'destructive',
        title: 'Correo no institucional',
        description: 'Por favor usa tu correo institucional (ej: usuario@universidad.edu o usuario@institucion.mx)',
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Las contraseñas no coinciden',
      });
      return;
    }

    if (password.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'La contraseña debe tener al menos 8 caracteres',
      });
      return;
    }

    const requiresCareer = profession === 'Estudiante' || profession === 'Docente' || profession === 'Investigador';

    if (!universidad || (universidad === 'Otro' && !universidadOther.trim())) {
      toast({
        variant: 'destructive',
        title: 'Falta información',
        description: 'Completa el campo de universidad.',
      });
      return;
    }

    if (!curso.trim()) {
      toast({
        variant: 'destructive',
        title: 'Falta información',
        description: 'Completa el campo de curso.',
      });
      return;
    }

    if (requiresCareer && (!carrera || (carrera === 'Otra' && !carreraOther.trim()))) {
      toast({
        variant: 'destructive',
        title: 'Falta información',
        description: 'Completa el campo de carrera.',
      });
      return;
    }

    setIsLoading(true);

    try {
      const resolvedCarrera = carrera === 'Otra' ? carreraOther : carrera;

      const getSiglaFromInput = (input: string) => {
        if (!input) return undefined;
        if (input === 'Otro') return undefined;
        const paren = input.match(/\(([^)]+)\)\s*$/);
        if (paren && paren[1]) return paren[1].trim();
        const found = UNIVERSITY_OPTIONS.find(u => u.label.toLowerCase() === input.toLowerCase());
        if (found) return found.sigla;
        return input; // custom free text
      };

      const resolvedUniversidadForDB = universidad === 'Otro' ? (universidadOther || undefined) : (getSiglaFromInput(universidad) || undefined);

      await register(email, username, password, fullName, resolvedCountry || undefined, resolvedProfession || undefined, {
        universidad: resolvedUniversidadForDB || undefined,
        curso: curso.trim() || undefined,
        edad: edad || undefined,
        carrera: resolvedCarrera || undefined,
        semestre: semestre || undefined,
        experiencia_previa: experienciaPrevia || undefined,
      });
      toast({
        title: '¡Cuenta creada!',
        description: 'Tu cuenta ha sido creada exitosamente',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error al registrarse',
        description: error.message || 'No se pudo crear la cuenta',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">Crear Cuenta</CardTitle>
          <CardDescription className="text-center">
            Regístrate para empezar a analizar tus argumentos
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email Institucional</Label>
              <Input
                id="email"
                type="email"
                placeholder="tu@universidad.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
              {email && !isInstitutionalEmail(email) && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Se requiere un correo institucional (.edu, .gob, o dominio de país)
                </p>
              )}
            </div>

            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="username">Usuario</Label>
                <Input
                  id="username"
                  type="text"
                  placeholder="tu_usuario"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))}
                  required
                  disabled={isLoading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fullName">Nombre Completo</Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Juan Pérez"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="country">País</Label>
                <Select value={country} onValueChange={(val) => { setCountry(val); if (val !== 'Otro') setCountryOther(''); }} disabled={isLoading}>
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
                {country === 'Otro' && (
                  <Input
                    placeholder="Escribe tu país"
                    value={countryOther}
                    onChange={(e) => setCountryOther(e.target.value)}
                    disabled={isLoading}
                    className="mt-2"
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="profession">Profesión</Label>
                <Select value={profession} onValueChange={(val) => { setProfession(val); if (val !== 'Otro') setProfessionOther(''); if (val !== 'Estudiante') { setSemestre(''); } if (val !== 'Estudiante' && val !== 'Docente' && val !== 'Investigador') { setCarrera(''); setCarreraOther(''); } }} disabled={isLoading}>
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
                {profession === 'Otro' && (
                  <Input
                    placeholder="Escribe tu profesión"
                    value={professionOther}
                    onChange={(e) => setProfessionOther(e.target.value)}
                    disabled={isLoading}
                    className="mt-2"
                  />
                )}
              </div>
            </div>

            {/* Información Académica */}
            <div className="pt-2 border-t">
              <p className="text-sm font-semibold text-muted-foreground mb-3">Información Académica</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="universidad">Universidad</Label>
              <Select value={universidad} onValueChange={(val) => { setUniversidad(val); if (val !== 'Otro') setUniversidadOther(''); }} disabled={isLoading}>
                <SelectTrigger id="universidad">
                  <SelectValue placeholder="Selecciona tu universidad" />
                </SelectTrigger>
                <SelectContent>
                  <div className="px-2 pb-2">
                    <Input
                      aria-label="Buscar universidad"
                      placeholder="Buscar..."
                      value={uniFilter}
                      onChange={(e) => setUniFilter(e.target.value)}
                      className="w-full"
                      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); } }}
                      onKeyUp={(e) => { e.stopPropagation(); }}
                      onKeyPress={(e) => { e.stopPropagation(); }}
                    />
                  </div>
                  { (UNIVERSITY_OPTIONS.filter(u => (u.label + ' ' + u.sigla).toLowerCase().includes(uniFilter.toLowerCase())).length > 0) ? (
                    UNIVERSITY_OPTIONS.filter(u => (u.label + ' ' + u.sigla).toLowerCase().includes(uniFilter.toLowerCase())).map((u) => (
                      <SelectItem key={u.sigla} value={u.label}>{u.label}</SelectItem>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-sm text-muted-foreground">No se encontraron opciones</div>
                  )}
                  <SelectItem value="Otro">Otro</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Se guardará únicamente la sigla (p.ej. BUAP) cuando selecciones una opción. Si eliges &quot;Otro&quot;, podrás escribir libremente y se guardará ese texto.</p>
              {universidad === 'Otro' && (
                <Input
                  placeholder="Escribe tu universidad"
                  value={universidadOther}
                  onChange={(e) => setUniversidadOther(e.target.value)}
                  disabled={isLoading}
                  className="mt-2"
                    required
                />
              )}
            </div>

            {profession === 'Estudiante' && (
              <div className="grid gap-4 grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="carrera">Carrera</Label>
                  <Select value={carrera} onValueChange={(val) => { setCarrera(val); if (val !== 'Otra') setCarreraOther(''); }} disabled={isLoading}>
                    <SelectTrigger id="carrera">
                      <SelectValue placeholder="Selecciona tu carrera" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Ciencias de la Computación">Ciencias de la Computación</SelectItem>
                      <SelectItem value="Ingeniería Electrónica">Ingeniería Electrónica</SelectItem>
                      <SelectItem value="Ingeniería Mecánica">Ingeniería Mecánica</SelectItem>
                      <SelectItem value="Matemáticas">Matemáticas</SelectItem>
                      <SelectItem value="Física">Física</SelectItem>
                      <SelectItem value="Biología">Biología</SelectItem>
                      <SelectItem value="Química">Química</SelectItem>
                      <SelectItem value="Medicina">Medicina</SelectItem>
                      <SelectItem value="Ciencias Sociales">Ciencias Sociales</SelectItem>
                      <SelectItem value="Ciencias Exactas">Ciencias Exactas</SelectItem>
                      <SelectItem value="Derecho">Derecho</SelectItem>
                      <SelectItem value="Humanidades">Humanidades</SelectItem>
                      <SelectItem value="Artes">Artes</SelectItem>
                      <SelectItem value="Otra">Otra</SelectItem>
                    </SelectContent>
                  </Select>
                  {carrera === 'Otra' && (
                    <Input
                      placeholder="Escribe tu carrera"
                      value={carreraOther}
                      onChange={(e) => setCarreraOther(e.target.value)}
                      disabled={isLoading}
                      className="mt-2"
                    />
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="semestre">Semestre</Label>
                  <Select value={semestre} onValueChange={setSemestre} disabled={isLoading}>
                    <SelectTrigger id="semestre">
                      <SelectValue placeholder="Semestre" />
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

            {(profession === 'Docente' || profession === 'Investigador') && (
              <div className="space-y-2">
                <Label htmlFor="carrera">Área o Departamento</Label>
                <Select value={carrera} onValueChange={(val) => { setCarrera(val); if (val !== 'Otra') setCarreraOther(''); }} disabled={isLoading}>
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
                {carrera === 'Otra' && (
                  <Input
                    placeholder="Escribe tu área o departamento"
                    value={carreraOther}
                    onChange={(e) => setCarreraOther(e.target.value)}
                    disabled={isLoading}
                    className="mt-2"
                  />
                )}
              </div>
            )}

            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="curso">Curso</Label>
                <Input
                  id="curso"
                  type="text"
                  placeholder="Nombre del curso"
                  value={curso}
                  onChange={(e) => setCurso(e.target.value)}
                  disabled={isLoading}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edad">Rango de Edad</Label>
                <Select value={edad} onValueChange={setEdad} disabled={isLoading}>
                  <SelectTrigger id="edad">
                    <SelectValue placeholder="Edad" />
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
              <Label htmlFor="experienciaPrevia">¿Has escrito protocolos o artículos previamente?</Label>
              <Select value={experienciaPrevia} onValueChange={setExperienciaPrevia} disabled={isLoading}>
                <SelectTrigger id="experienciaPrevia">
                  <SelectValue placeholder="Selecciona una opción" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sí">Sí</SelectItem>
                  <SelectItem value="No">No</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Contraseña */}
            <div className="pt-2 border-t">
              <p className="text-sm font-semibold text-muted-foreground mb-3">Seguridad</p>
            </div>

            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
                <p className="text-xs text-muted-foreground">Mínimo 8 caracteres</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4">
            <Button
              type="submit"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creando cuenta...
                </>
              ) : (
                <>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Registrarse
                </>
              )}
            </Button>
            <div className="text-center text-sm text-muted-foreground">
              ¿Ya tienes cuenta?{' '}
              <Link href="/login" className="text-primary hover:underline font-medium">
                Inicia sesión
              </Link>
            </div>
            <div className="text-center text-sm text-muted-foreground">
              <Link href="/" className="text-primary hover:underline">
                Volver al inicio
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}