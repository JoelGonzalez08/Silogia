'use client';

import { useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { Editor } from '@tiptap/react';
import { ArrowRight, GitCompare, History, Star, TrendingDown, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { AnalysisResult, Conversation, ConversationAnalysis } from '@/lib/types';
import { buildAnalysisResult, computeWordDiff, textToHtml } from '@/lib/analysis-utils';
import { toggleAnalysisFinal } from '@/lib/api-client';

interface VersionHistorySheetProps {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  conversation: Conversation | null;
  conversationAnalyses: ConversationAnalysis[];
  setConversationAnalyses: Dispatch<SetStateAction<ConversationAnalysis[]>>;
  token: string | null;
  editorRef: RefObject<Editor | null>;
  setText: (text: string) => void;
  setAnalysisResult: (result: AnalysisResult | null) => void;
  setLastAnalyzed: (date: Date | null) => void;
  setLastAnalyzedText: (text: string) => void;
  setShowHighlights: (show: boolean) => void;
  toast: (opts: { variant?: 'default' | 'destructive'; title: string; description: string }) => void;
}

interface ComparisonPair {
  prevVersion: number;
  currVersion: number;
  prevText: string;
  currText: string;
  prevPremises: number;
  currPremises: number;
  prevConclusions: number;
  currConclusions: number;
  prevStrength: number | null;
  currStrength: number | null;
}

function getAverageStrength(analysis?: ConversationAnalysis): number | null {
  if (!analysis) return null;
  const paragraphs = analysis.paragraphs;
  if (paragraphs && paragraphs.length > 0) {
    const avg = paragraphs.reduce((acc, p) => acc + (p.strength_score || 0), 0) / paragraphs.length;
    return Math.round(avg);
  }
  const { result } = buildAnalysisResult(analysis);
  if (result.paragraph_analysis && result.paragraph_analysis.length > 0) {
    const avg =
      result.paragraph_analysis.reduce((acc, p) => acc + (p.strength_score || 0), 0) /
      result.paragraph_analysis.length;
    return Math.round(avg);
  }
  return null;
}

function DeltaChip({ value, suffix }: { value: number; suffix: string }) {
  if (value === 0) return null;
  const positive = value > 0;
  return (
    <Badge
      variant="outline"
      className={`text-[11px] font-medium ${
        positive
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
          : 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
      }`}
    >
      {positive ? (
        <TrendingUp className="h-3 w-3 mr-1" />
      ) : (
        <TrendingDown className="h-3 w-3 mr-1" />
      )}
      {positive ? `+${value}` : value} {suffix}
    </Badge>
  );
}

export function VersionHistorySheet({
  isOpen,
  setIsOpen,
  conversation,
  conversationAnalyses,
  setConversationAnalyses,
  token,
  setText,
  setAnalysisResult,
  setLastAnalyzed,
  setLastAnalyzedText,
  setShowHighlights,
  toast,
}: VersionHistorySheetProps) {
  const [comparison, setComparison] = useState<ComparisonPair | null>(null);

  const handleToggleFinal = async (analysis: ConversationAnalysis) => {
    if (!token || !conversation) return;
    try {
      const result = await toggleAnalysisFinal(conversation.id, analysis.id, token);
      setConversationAnalyses((prev) =>
        prev.map((a) => ({
          ...a,
          is_final: a.id === result.id ? result.is_final : false,
        }))
      );
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo actualizar la versión final',
      });
    }
  };

  const handleRestoreVersion = (
    versionNumber: number,
    messageContent: string,
    analysis: ConversationAnalysis | undefined
  ) => {
    if (analysis) {
      const { result, originalText } = buildAnalysisResult(analysis, messageContent);
      const content = textToHtml(originalText || messageContent);
      setText(content);
      setAnalysisResult(result);
      const dateString = analysis.analyzed_at || analysis.created_at;
      setLastAnalyzed(new Date(dateString));
      setLastAnalyzedText(originalText || messageContent);
      setShowHighlights(false);
    } else {
      const content = textToHtml(messageContent);
      setText(content);
      setAnalysisResult(null);
      setLastAnalyzed(null);
      setLastAnalyzedText('');
    }

    setIsOpen(false);
    toast({
      title: 'Versión cargada',
      description: `Versión ${versionNumber} restaurada`,
    });
  };

  const messages = conversation?.messages || [];
  const diffTokens = comparison
    ? computeWordDiff(comparison.prevText, comparison.currText)
    : [];

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Historial de Versiones
            </SheetTitle>
            <SheetDescription>
              Revisa la evolución de tus análisis, compara cambios y marca tu versión final.
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="h-[calc(100vh-120px)] mt-6">
            {messages.length > 0 ? (
              <div className="space-y-4 pr-4">
                {[...messages].reverse().map((message, revIndex) => {
                  const originalIndex = messages.length - 1 - revIndex;
                  const versionNumber = originalIndex + 1;
                  const analysis = conversationAnalyses.find((a) => a.message_id === message.id);

                  const prevMessage = originalIndex > 0 ? messages[originalIndex - 1] : undefined;
                  const prevAnalysis = prevMessage
                    ? conversationAnalyses.find((a) => a.message_id === prevMessage.id)
                    : undefined;

                  const currStrength = getAverageStrength(analysis);
                  const prevStrength = getAverageStrength(prevAnalysis);

                  const deltaPremises =
                    analysis && prevAnalysis
                      ? analysis.total_premises - prevAnalysis.total_premises
                      : 0;
                  const deltaConclusions =
                    analysis && prevAnalysis
                      ? analysis.total_conclusions - prevAnalysis.total_conclusions
                      : 0;
                  const deltaStrength =
                    currStrength !== null && prevStrength !== null
                      ? currStrength - prevStrength
                      : 0;

                  return (
                    <Card
                      key={message.id}
                      className={`border-2 transition-colors ${
                        analysis?.is_final
                          ? 'border-yellow-400 dark:border-yellow-500/50'
                          : 'hover:border-primary/50'
                      }`}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm font-medium flex items-center gap-2 flex-wrap">
                            <Badge variant="outline" className="font-normal">
                              Versión {versionNumber}
                            </Badge>
                            {analysis?.is_final && (
                              <Badge
                                variant="secondary"
                                className="bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800"
                              >
                                Versión Final
                              </Badge>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {new Date(message.created_at).toLocaleDateString('es-ES', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </CardTitle>
                          {analysis && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-8 w-8 flex-shrink-0 ${
                                analysis.is_final ? 'text-yellow-500' : 'text-muted-foreground'
                              }`}
                              onClick={() => handleToggleFinal(analysis)}
                              title={
                                analysis.is_final
                                  ? 'Quitar como versión final'
                                  : 'Marcar como versión final'
                              }
                            >
                              <Star className={`h-4 w-4 ${analysis.is_final ? 'fill-yellow-500' : ''}`} />
                            </Button>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground mb-1.5">
                            Texto analizado:
                          </p>
                          <p className="text-sm bg-muted p-3 rounded-md line-clamp-4 leading-relaxed">
                            {message.content}
                          </p>
                        </div>

                        {analysis && (
                          <div className="pt-2 border-t space-y-2">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex gap-2 flex-wrap">
                                <Badge
                                  variant="secondary"
                                  className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
                                >
                                  <span className="font-semibold">{analysis.total_premises}</span>
                                  <span className="ml-1">
                                    {analysis.total_premises === 1 ? 'Premisa' : 'Premisas'}
                                  </span>
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800"
                                >
                                  <span className="font-semibold">{analysis.total_conclusions}</span>
                                  <span className="ml-1">
                                    {analysis.total_conclusions === 1 ? 'Conclusión' : 'Conclusiones'}
                                  </span>
                                </Badge>
                                {currStrength !== null && (
                                  <Badge variant="outline">Fuerza prom.: {currStrength}/100</Badge>
                                )}
                              </div>
                            </div>

                            {prevAnalysis &&
                              (deltaPremises !== 0 || deltaConclusions !== 0 || deltaStrength !== 0) && (
                                <div className="flex gap-1.5 flex-wrap pt-1">
                                  <DeltaChip value={deltaPremises} suffix="premisas" />
                                  <DeltaChip value={deltaConclusions} suffix="conclusiones" />
                                  <DeltaChip value={deltaStrength} suffix="pts fuerza" />
                                </div>
                              )}
                          </div>
                        )}
                      </CardContent>

                      <CardFooter className="pt-3 flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() =>
                            handleRestoreVersion(versionNumber, message.content, analysis)
                          }
                        >
                          Restaurar esta versión
                        </Button>
                        {prevMessage && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setComparison({
                                prevVersion: versionNumber - 1,
                                currVersion: versionNumber,
                                prevText: prevMessage.content,
                                currText: message.content,
                                prevPremises: prevAnalysis?.total_premises ?? 0,
                                currPremises: analysis?.total_premises ?? 0,
                                prevConclusions: prevAnalysis?.total_conclusions ?? 0,
                                currConclusions: analysis?.total_conclusions ?? 0,
                                prevStrength,
                                currStrength,
                              })
                            }
                            title={`Comparar Versión ${versionNumber - 1} con Versión ${versionNumber}`}
                          >
                            <GitCompare className="h-4 w-4 mr-1.5" />
                            Comparar
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-center space-y-4">
                <History className="h-16 w-16 text-muted-foreground" />
                <div>
                  <h3 className="font-semibold text-lg">No hay versiones guardadas</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Realiza un análisis para crear tu primera versión
                  </p>
                </div>
              </div>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(comparison)}
        onOpenChange={(open) => {
          if (!open) setComparison(null);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GitCompare className="h-5 w-5 text-primary" />
              Evolución: Versión {comparison?.prevVersion}
              <ArrowRight className="h-4 w-4" />
              Versión {comparison?.currVersion}
            </DialogTitle>
            <DialogDescription>
              Comparativa de métricas argumentativas y diferencias textuales entre versiones.
            </DialogDescription>
          </DialogHeader>

          {comparison && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg border bg-muted/30">
                  <p className="text-xs text-muted-foreground">Premisas</p>
                  <p className="text-lg font-bold">
                    {comparison.prevPremises} → {comparison.currPremises}
                  </p>
                </div>
                <div className="p-3 rounded-lg border bg-muted/30">
                  <p className="text-xs text-muted-foreground">Conclusiones</p>
                  <p className="text-lg font-bold">
                    {comparison.prevConclusions} → {comparison.currConclusions}
                  </p>
                </div>
                <div className="p-3 rounded-lg border bg-muted/30">
                  <p className="text-xs text-muted-foreground">Fuerza promedio</p>
                  <p className="text-lg font-bold">
                    {comparison.prevStrength ?? '-'} → {comparison.currStrength ?? '-'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Cambios en el texto</span>
                  <div className="flex items-center gap-3">
                    <span className="text-rose-600 line-through">Eliminado</span>
                    <span className="text-emerald-600 font-medium">Agregado</span>
                  </div>
                </div>
                <div className="p-4 rounded-lg border bg-background leading-relaxed text-sm whitespace-pre-wrap">
                  {diffTokens.map((tok, idx) => {
                    if (tok.type === 'added') {
                      return (
                        <span
                          key={idx}
                          className="bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 px-1 rounded mx-0.5"
                        >
                          {tok.text}{' '}
                        </span>
                      );
                    }
                    if (tok.type === 'removed') {
                      return (
                        <span
                          key={idx}
                          className="bg-rose-500/20 text-rose-800 dark:text-rose-300 line-through px-1 rounded mx-0.5"
                        >
                          {tok.text}{' '}
                        </span>
                      );
                    }
                    return <span key={idx}>{tok.text} </span>;
                  })}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
