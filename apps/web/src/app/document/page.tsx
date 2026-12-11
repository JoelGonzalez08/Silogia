'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  Star,
} from 'lucide-react';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/auth-context';
import { useToast } from '@/hooks/use-toast';
import { exportFinalDocument, getFinalDocument } from '@/lib/api-client';
import type { FinalDocumentResponse } from '@/lib/types';

export default function FinalDocumentPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [docData, setDocData] = useState<FinalDocumentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'md' | 'docx' | 'pdf' | null>(null);

  const loadDocument = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await getFinalDocument(token);
      setDocData(data);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Error cargando documento',
        description:
          err instanceof Error ? err.message : 'No se pudo construir el documento final',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocument();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleExport = async (format: 'md' | 'docx' | 'pdf') => {
    if (!token) return;
    setExporting(format);
    try {
      const blob = await exportFinalDocument(format, token);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `silogia-documento-final-${new Date().toISOString().split('T')[0]}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast({
        title: 'Documento exportado',
        description: `Archivo .${format} descargado correctamente.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Error exportando',
        description: err instanceof Error ? err.message : 'No se pudo descargar el archivo',
      });
    } finally {
      setExporting(null);
    }
  };

  const handleCopyAll = async () => {
    if (!docData || docData.sections.length === 0) return;
    const text = docData.sections
      .map((s) => `${s.section_label.toUpperCase()}\n\n${s.text}`)
      .join('\n\n---\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: 'Documento copiado',
        description: 'Todas las secciones finales fueron copiadas al portapapeles.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo copiar al portapapeles.',
      });
    }
  };

  const completionPct = docData
    ? Math.min(
        100,
        Math.round(
          (docData.summary.total_sections / Math.max(1, docData.summary.expected_sections)) * 100
        )
      )
    : 0;

  return (
    <ProtectedRoute>
      <div className="max-w-5xl mx-auto p-4 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2.5">
              <BookOpen className="h-7 w-7 text-primary" />
              Documento Final Consolidado
            </h1>
            <p className="text-muted-foreground mt-1">
              Reúne en orden académico todas tus conversaciones marcadas como versión final.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={loadDocument} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyAll}
              disabled={!docData || docData.sections.length === 0}
            >
              <Copy className="h-4 w-4 mr-1.5" />
              Copiar texto
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('md')}
              disabled={!docData || docData.sections.length === 0 || exporting !== null}
            >
              <Download className="h-4 w-4 mr-1.5" />
              {exporting === 'md' ? 'Exportando...' : 'Markdown'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('pdf')}
              disabled={!docData || docData.sections.length === 0 || exporting !== null}
            >
              <Download className="h-4 w-4 mr-1.5" />
              {exporting === 'pdf' ? 'Exportando...' : 'PDF'}
            </Button>
            <Button
              size="sm"
              onClick={() => handleExport('docx')}
              disabled={!docData || docData.sections.length === 0 || exporting !== null}
            >
              <Download className="h-4 w-4 mr-1.5" />
              {exporting === 'docx' ? 'Exportando...' : 'Descargar DOCX'}
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p>Consolidando secciones finales...</p>
          </div>
        ) : docData ? (
          <>
            {/* Summary & Progress */}
            <Card className="border-2">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">Progreso del Documento</CardTitle>
                    <CardDescription>
                      {docData.summary.total_sections} de {docData.summary.expected_sections} secciones académicas marcadas como finales
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="w-fit text-sm px-3 py-1">
                    {completionPct}% completado
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <Progress value={completionPct} className="h-2.5" />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 rounded-lg border bg-muted/30">
                    <p className="text-xs text-muted-foreground">Palabras totales</p>
                    <p className="text-xl font-bold">{docData.summary.total_words}</p>
                  </div>
                  <div className="p-3 rounded-lg border bg-muted/30">
                    <p className="text-xs text-muted-foreground">Premisas</p>
                    <p className="text-xl font-bold text-blue-600">
                      {docData.summary.total_premises}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg border bg-muted/30">
                    <p className="text-xs text-muted-foreground">Conclusiones</p>
                    <p className="text-xl font-bold text-orange-600">
                      {docData.summary.total_conclusions}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg border bg-muted/30">
                    <p className="text-xs text-muted-foreground">Fuerza promedio</p>
                    <p className="text-xl font-bold text-emerald-600">
                      {docData.summary.avg_strength_score !== null &&
                      docData.summary.avg_strength_score !== undefined
                        ? `${docData.summary.avg_strength_score}/100`
                        : '-'}
                    </p>
                  </div>
                </div>

                {docData.missing_sections.length > 0 && (
                  <div className="pt-2 border-t">
                    <p className="text-xs font-medium text-muted-foreground mb-2">
                      Secciones aún sin versión final:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {docData.missing_sections.map((label) => (
                        <Badge key={label} variant="outline" className="text-xs font-normal">
                          {label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Sections */}
            {docData.sections.length > 0 ? (
              <div className="space-y-4">
                {docData.sections.map((sec) => (
                  <Card key={sec.conversation_id} className="border-2">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge className="bg-primary text-primary-foreground">
                              {sec.section_label}
                            </Badge>
                            {sec.is_final_analysis && (
                              <Badge
                                variant="secondary"
                                className="bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300"
                              >
                                <Star className="h-3 w-3 mr-1 fill-yellow-500 text-yellow-500" />
                                Versión final fijada
                              </Badge>
                            )}
                          </div>
                          {sec.title && (
                            <CardTitle className="text-base mt-2">{sec.title}</CardTitle>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="text-xs">
                            {sec.word_count} palabras
                          </Badge>
                          <Badge variant="outline" className="text-xs text-blue-600">
                            {sec.total_premises} P / {sec.total_conclusions} C
                          </Badge>
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/analyzer?conversation=${sec.conversation_id}`}>
                              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                              Editar
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="p-4 rounded-lg bg-muted/40 border text-sm leading-relaxed whitespace-pre-wrap">
                        {sec.text || (
                          <span className="text-muted-foreground italic">
                            Esta conversación aún no tiene texto analizado.
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="p-10 text-center space-y-4 border-dashed border-2">
                <FileText className="h-12 w-12 mx-auto text-muted-foreground" />
                <div className="space-y-1">
                  <h2 className="text-xl font-semibold">
                    Aún no has marcado secciones como finales
                  </h2>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Ve a tu Historial y marca con la estrella la conversación definitiva de cada
                    sección para ensamblar aquí tu documento consolidado.
                  </p>
                </div>
                <div className="flex justify-center gap-2">
                  <Button asChild>
                    <Link href="/history">
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Ir al Historial
                    </Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/analyzer">Abrir Analizador</Link>
                  </Button>
                </div>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </ProtectedRoute>
  );
}
