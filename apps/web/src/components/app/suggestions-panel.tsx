'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertCircle, Check, CheckCircle2, Clock, Copy, Lightbulb, Sparkles, Undo2, Wand2 } from 'lucide-react';
import type { AnalysisResult, ArgumentSuggestion } from '@/lib/types';
import { getTimeSinceAnalysis } from '@/lib/analysis-utils';

interface SuggestionsPanelProps {
  analysisResult: AnalysisResult | null;
  isAnalyzing: boolean;
  lastAnalyzed: Date | null;
  hoveredComponentId: string | null;
  setHoveredComponentId: (id: string | null) => void;
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
  applyingKey?: string | null;
  onApplySuggestion?: (suggestion: ArgumentSuggestion, suggestionKey: string) => void;
  onRevertSuggestion?: (suggestion: ArgumentSuggestion, suggestionKey: string) => void;
  onCopySuggestion?: (text: string) => void;
}

function scrollToElement(elementId: string) {
  setTimeout(() => {
    const element = document.getElementById(elementId);
    if (element) {
      const scrollContainer = element.closest('.overflow-y-auto');
      if (scrollContainer) {
        const containerRect = scrollContainer.getBoundingClientRect();
        const elementRect = element.getBoundingClientRect();
        const scrollTop = scrollContainer.scrollTop;
        const offsetTop = elementRect.top - containerRect.top + scrollTop;
        const centerOffset = (containerRect.height - elementRect.height) / 2;
        scrollContainer.scrollTo({ top: offsetTop - centerOffset, behavior: 'smooth' });
      }
    }
  }, 100);
}

export function SuggestionsPanel({
  analysisResult,
  isAnalyzing,
  lastAnalyzed,
  hoveredComponentId,
  setHoveredComponentId,
  openPopoverId,
  setOpenPopoverId,
  applyingKey,
  onApplySuggestion,
  onRevertSuggestion,
  onCopySuggestion,
}: SuggestionsPanelProps) {
  const premiseSuggestions = analysisResult
    ? analysisResult.suggestions.filter((s) => s.component_type === 'premise')
    : [];
  const conclusionSuggestions = analysisResult
    ? analysisResult.suggestions.filter((s) => s.component_type === 'conclusion')
    : [];

  return (
    <Card className="shadow-lg flex flex-col border-2 flex-1 min-h-0">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-primary" />
              Sugerencias
            </CardTitle>
            <CardDescription>
              Mejora tu argumento aplicando las recomendaciones directamente al editor.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto">
        {isAnalyzing ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2 p-4 border rounded-lg">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-8 w-32" />
              </div>
            ))}
          </div>
        ) : analysisResult ? (
          <div className="space-y-4">
            {analysisResult.overall_coherence && (
              <div className="p-3.5 rounded-lg border-2 border-primary/30 bg-primary/5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  Coherencia Global del Texto
                </div>
                <p className="text-sm leading-relaxed text-foreground">
                  {analysisResult.overall_coherence}
                </p>
              </div>
            )}

            {analysisResult.suggestions.length > 0 ? (
              <div className="space-y-4">
                {premiseSuggestions.length > 0 && (
                  <SuggestionGroup
                    kind="premise"
                    suggestions={premiseSuggestions}
                    analysisResult={analysisResult}
                    hoveredComponentId={hoveredComponentId}
                    setHoveredComponentId={setHoveredComponentId}
                    openPopoverId={openPopoverId}
                    setOpenPopoverId={setOpenPopoverId}
                    applyingKey={applyingKey}
                    onApplySuggestion={onApplySuggestion}
                    onRevertSuggestion={onRevertSuggestion}
                    onCopySuggestion={onCopySuggestion}
                  />
                )}
                {conclusionSuggestions.length > 0 && (
                  <SuggestionGroup
                    kind="conclusion"
                    suggestions={conclusionSuggestions}
                    analysisResult={analysisResult}
                    hoveredComponentId={hoveredComponentId}
                    setHoveredComponentId={setHoveredComponentId}
                    openPopoverId={openPopoverId}
                    setOpenPopoverId={setOpenPopoverId}
                    applyingKey={applyingKey}
                    onApplySuggestion={onApplySuggestion}
                    onRevertSuggestion={onRevertSuggestion}
                    onCopySuggestion={onCopySuggestion}
                  />
                )}
              </div>
            ) : (
              <div className="text-muted-foreground flex flex-col items-center justify-center gap-3 p-8 border-dashed border-2 rounded-lg">
                <Lightbulb className="h-8 w-8 text-yellow-500" />
                <div className="text-center space-y-1">
                  <p className="font-semibold">No hay sugerencias disponibles</p>
                  <p className="text-sm">No se generaron sugerencias de mejora para este texto.</p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center justify-center gap-2 p-8 border-dashed border-2 rounded-lg h-full">
            <AlertCircle className="h-5 w-5" />
            <span>Las sugerencias aparecerán aquí después del análisis.</span>
          </div>
        )}
      </CardContent>
      {analysisResult && (
        <CardFooter className="border-t pt-3 flex items-center justify-between text-sm text-muted-foreground">
          <span>Total: {analysisResult.suggestions.length} sugerencias</span>
          {lastAnalyzed && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {getTimeSinceAnalysis(lastAnalyzed)}
            </span>
          )}
        </CardFooter>
      )}
    </Card>
  );
}

interface SuggestionGroupProps {
  kind: 'premise' | 'conclusion';
  suggestions: ArgumentSuggestion[];
  analysisResult: AnalysisResult;
  hoveredComponentId: string | null;
  setHoveredComponentId: (id: string | null) => void;
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
  applyingKey?: string | null;
  onApplySuggestion?: (suggestion: ArgumentSuggestion, suggestionKey: string) => void;
  onRevertSuggestion?: (suggestion: ArgumentSuggestion, suggestionKey: string) => void;
  onCopySuggestion?: (text: string) => void;
}

function SuggestionGroup({
  kind,
  suggestions,
  analysisResult,
  hoveredComponentId,
  setHoveredComponentId,
  openPopoverId,
  setOpenPopoverId,
  applyingKey,
  onApplySuggestion,
  onRevertSuggestion,
  onCopySuggestion,
}: SuggestionGroupProps) {
  const isPremise = kind === 'premise';

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Badge
          variant={isPremise ? 'default' : 'secondary'}
          style={{ backgroundColor: isPremise ? '#3b82f6' : '#f97316', color: 'white' }}
        >
          {isPremise ? `SUGERENCIAS - PREMISAS (${suggestions.length})` : `SUGERENCIAS - CONCLUSIONES (${suggestions.length})`}
        </Badge>
      </h3>
      <div className="space-y-2.5">
        {suggestions.map((suggestion, idx) => {
          const localIndex = isPremise
            ? suggestion.component_index
            : suggestion.component_index !== undefined
              ? suggestion.component_index - analysisResult.premises.length
              : -1;

          const hasValidIndex = localIndex !== undefined && localIndex >= 0;
          const componentId = hasValidIndex ? `${kind}-${localIndex}` : '';
          const isHovered = Boolean(componentId && hoveredComponentId === componentId);
          const componentLabel = hasValidIndex ? `${isPremise ? 'P' : 'C'}${localIndex! + 1}` : null;
          const suggestionKey = `${kind}-${suggestion.id ?? idx}`;
          const popoverId = `popover-suggestion-${kind}-${idx}`;
          const isSelected = openPopoverId === popoverId;
          const relatedComponent = hasValidIndex
            ? (isPremise
                ? analysisResult.premises[localIndex!]
                : analysisResult.conclusions[localIndex!])
            : null;

          const cardTheme = isPremise
            ? isSelected || isHovered
              ? 'border-blue-500 bg-blue-100/70 dark:bg-blue-900/40 shadow-lg scale-[1.01]'
              : 'border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 hover:border-blue-400 dark:hover:border-blue-600'
            : isSelected || isHovered
              ? 'border-orange-500 bg-orange-400/25 dark:bg-orange-400/15 shadow-lg scale-[1.01]'
              : 'border-orange-400/50 dark:border-orange-400/30 bg-orange-400/15 dark:bg-orange-400/10 hover:border-orange-400';

          const badgeClass = isPremise
            ? 'border-blue-400 text-blue-700 dark:text-blue-300'
            : 'border-0 text-white bg-orange-500';

          const rewrite = suggestion.suggested_rewrite?.trim();

          return (
            <Popover
              key={suggestionKey}
              open={isSelected}
              onOpenChange={(open) => {
                setOpenPopoverId(open ? popoverId : null);
                if (open && componentId) {
                  scrollToElement(componentId);
                }
              }}
            >
              <PopoverTrigger asChild>
                <div
                  id={`suggestion-${kind}-${idx}`}
                  className={`p-3 border-2 rounded-lg transition-all cursor-pointer relative space-y-2.5 ${cardTheme}`}
                  onMouseEnter={() => {
                    if (componentId) setHoveredComponentId(componentId);
                  }}
                  onMouseLeave={() => setHoveredComponentId(null)}
                >
                  <div className="flex items-start gap-2.5">
                    {componentLabel && (
                      <Badge
                        variant="outline"
                        className={`shrink-0 h-6 w-6 flex items-center justify-center p-0 font-bold ${badgeClass}`}
                      >
                        {componentLabel}
                      </Badge>
                    )}
                    <div className="flex-1 space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        {suggestion.suggestion && (
                          <span className="text-xs font-semibold text-foreground/90">
                            {suggestion.suggestion}
                          </span>
                        )}
                        {suggestion.applied && (
                          <Badge className="bg-emerald-600 text-white text-[10px] h-5 px-1.5">
                            <Check className="h-3 w-3 mr-1" />
                            Aplicada
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed">{suggestion.explanation}</p>
                    </div>
                  </div>

                  {rewrite && (
                    <div
                      className="rounded-md border bg-background/80 p-2.5 space-y-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <Wand2 className="h-3 w-3" />
                        Propuesta de reescritura
                      </div>
                      <p className="text-xs leading-relaxed text-foreground bg-emerald-500/10 border border-emerald-500/20 rounded p-2">
                        {rewrite}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        {!suggestion.applied ? (
                          <Button
                            size="sm"
                            variant="default"
                            className="h-7 text-xs"
                            disabled={applyingKey === suggestionKey}
                            onClick={() => onApplySuggestion?.(suggestion, suggestionKey)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            {applyingKey === suggestionKey ? 'Aplicando...' : 'Aplicar en editor'}
                          </Button>
                        ) : (
                          onRevertSuggestion && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={applyingKey === suggestionKey}
                              onClick={() => onRevertSuggestion(suggestion, suggestionKey)}
                            >
                              <Undo2 className="h-3.5 w-3.5 mr-1" />
                              Revertir
                            </Button>
                          )
                        )}
                        {onCopySuggestion && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs"
                            onClick={() => onCopySuggestion(rewrite)}
                          >
                            <Copy className="h-3.5 w-3.5 mr-1" />
                            Copiar
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </PopoverTrigger>
              {relatedComponent && (
                <PopoverContent className="w-96" side="right" align="start">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      {componentLabel && (
                        <Badge
                          variant="outline"
                          className={`h-6 w-6 flex items-center justify-center p-0 font-bold ${badgeClass}`}
                        >
                          {componentLabel}
                        </Badge>
                      )}
                      <h4 className="font-semibold text-sm">
                        {isPremise ? 'Premisa relacionada' : 'Conclusión relacionada'}
                      </h4>
                    </div>
                    <p className="text-sm bg-muted/50 p-3 rounded border leading-relaxed">
                      &quot;{relatedComponent.text}&quot;
                    </p>
                  </div>
                </PopoverContent>
              )}
            </Popover>
          );
        })}
      </div>
    </div>
  );
}
