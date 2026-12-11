'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertCircle, FileText, Lightbulb } from 'lucide-react';
import type { AnalysisResult } from '@/lib/types';

interface ComponentsPanelProps {
  analysisResult: AnalysisResult | null;
  isAnalyzing: boolean;
  hoveredComponentId: string | null;
  setHoveredComponentId: (id: string | null) => void;
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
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

export function ComponentsPanel({
  analysisResult,
  isAnalyzing,
  hoveredComponentId,
  setHoveredComponentId,
  openPopoverId,
  setOpenPopoverId,
}: ComponentsPanelProps) {
  return (
    <Card className="shadow-lg flex flex-col border-2 flex-1 min-h-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          Componentes Argumentativos
        </CardTitle>
        <CardDescription>
          Premisas y conclusiones identificadas en tu texto.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto">
        {isAnalyzing ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="space-y-2 p-3 border rounded-lg">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        ) : analysisResult ? (
          (analysisResult.premises.length > 0 || analysisResult.conclusions.length > 0) ? (
            <div className="space-y-3">
              {/* Premisas */}
              {analysisResult.premises.length > 0 && (
                <PremisesList
                  analysisResult={analysisResult}
                  hoveredComponentId={hoveredComponentId}
                  setHoveredComponentId={setHoveredComponentId}
                  openPopoverId={openPopoverId}
                  setOpenPopoverId={setOpenPopoverId}
                />
              )}

              {/* Conclusiones */}
              {analysisResult.conclusions.length > 0 && (
                <ConclusionsList
                  analysisResult={analysisResult}
                  hoveredComponentId={hoveredComponentId}
                  setHoveredComponentId={setHoveredComponentId}
                  openPopoverId={openPopoverId}
                  setOpenPopoverId={setOpenPopoverId}
                />
              )}
            </div>
          ) : (
            <div className="text-muted-foreground flex flex-col items-center justify-center gap-3 p-8 border-dashed border-2 rounded-lg h-full">
              <AlertCircle className="h-8 w-8 text-yellow-500" />
              <div className="text-center space-y-1">
                <p className="font-semibold">No se detectaron componentes argumentativos</p>
                <p className="text-sm">El texto analizado no contiene premisas ni conclusiones identificables.</p>
              </div>
            </div>
          )
        ) : (
          <div className="text-muted-foreground flex items-center justify-center gap-2 p-8 border-dashed border-2 rounded-lg h-full">
            <AlertCircle className="h-5 w-5" />
            <span>Los componentes aparecerán aquí después del análisis.</span>
          </div>
        )}
      </CardContent>
      {analysisResult && (
        <CardFooter className="border-t pt-3 text-sm text-muted-foreground">
          <span>
            {analysisResult.total_premises} premisas • {analysisResult.total_conclusions} conclusiones detectadas
          </span>
        </CardFooter>
      )}
    </Card>
  );
}

// ==================== Premises Sub-list ====================

function PremisesList({
  analysisResult,
  hoveredComponentId,
  setHoveredComponentId,
  openPopoverId,
  setOpenPopoverId,
}: {
  analysisResult: AnalysisResult;
  hoveredComponentId: string | null;
  setHoveredComponentId: (id: string | null) => void;
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Badge variant="default" style={{ backgroundColor: '#3b82f6', color: 'white' }}>
          PREMISAS ({analysisResult.premises.length})
        </Badge>
      </h3>
      <div className="space-y-2">
        {analysisResult.premises.map((premise, index) => {
          const componentId = `premise-${index}`;
          const relatedSuggestion = analysisResult.suggestions.find(s => s.component_index === index);
          const hasSuggestion = !!relatedSuggestion;
          const isHovered = hoveredComponentId === componentId;
          const popoverId = `popover-${componentId}`;
          const bgColor = index % 2 === 0 ? 'bg-blue-100/70 dark:bg-blue-900/40' : 'bg-blue-50/50 dark:bg-blue-950/20';
          const borderColor = index % 2 === 0 ? 'border-blue-300 dark:border-blue-700' : 'border-blue-200 dark:border-blue-800';
          const hoverBorderColor = index % 2 === 0 ? 'hover:border-blue-500 dark:hover:border-blue-500' : 'hover:border-blue-400 dark:hover:border-blue-600';
          const indexBadgeBg = index % 2 === 0 ? 'bg-blue-500' : 'bg-blue-600';

          return (
            <Popover
              key={index}
              open={openPopoverId === popoverId}
              onOpenChange={(open) => {
                setOpenPopoverId(open ? popoverId : null);
                if (open && hasSuggestion) {
                  const premiseSuggestions = analysisResult.suggestions.filter(s => s.component_type === 'premise');
                  const suggestionIdx = premiseSuggestions.findIndex(s => s.component_index === index);
                  if (suggestionIdx >= 0) {
                    scrollToElement(`suggestion-premise-${suggestionIdx}`);
                  }
                }
              }}
            >
              <PopoverTrigger asChild>
                <div
                  id={componentId}
                  className={`p-3 border-2 rounded-lg transition-all cursor-pointer relative ${
                    isHovered
                      ? `border-blue-500 ${bgColor} shadow-lg scale-[1.02]`
                      : `${borderColor} ${bgColor} ${hoverBorderColor}`
                  }`}
                  onMouseEnter={() => setHoveredComponentId(componentId)}
                  onMouseLeave={() => setHoveredComponentId(null)}
                >
                  <div className="flex items-start gap-3">
                    <Badge
                      variant="outline"
                      className={`shrink-0 h-6 w-6 flex items-center justify-center p-0 ${indexBadgeBg} text-white font-bold border-0`}
                    >
                      P{index + 1}
                    </Badge>
                    <p className="text-sm flex-1">{premise.text}</p>
                    {hasSuggestion && (
                      <Lightbulb className="h-4 w-4 text-yellow-500 shrink-0 animate-pulse" />
                    )}
                  </div>
                </div>
              </PopoverTrigger>
              {hasSuggestion && relatedSuggestion && (
                <PopoverContent className="w-96" side="left" align="start">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="h-6 w-6 flex items-center justify-center p-0 border-blue-400 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950 font-bold"
                      >
                        P{index + 1}
                      </Badge>
                      <h4 className="font-semibold text-sm">Sugerencia para esta premisa</h4>
                    </div>
                    <p className="text-sm leading-relaxed">{relatedSuggestion.explanation}</p>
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

// ==================== Conclusions Sub-list ====================

function ConclusionsList({
  analysisResult,
  hoveredComponentId,
  setHoveredComponentId,
  openPopoverId,
  setOpenPopoverId,
}: {
  analysisResult: AnalysisResult;
  hoveredComponentId: string | null;
  setHoveredComponentId: (id: string | null) => void;
  openPopoverId: string | null;
  setOpenPopoverId: (id: string | null) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Badge variant="secondary" style={{ backgroundColor: '#f97316', color: 'white' }}>
          CONCLUSIONES ({analysisResult.conclusions.length})
        </Badge>
      </h3>
      <div className="space-y-2">
        {analysisResult.conclusions.map((conclusion, index) => {
          const globalIndex = analysisResult.premises.length + index;
          const componentId = `conclusion-${index}`;
          const relatedSuggestion = analysisResult.suggestions.find(s => s.component_index === globalIndex);
          const hasSuggestion = !!relatedSuggestion;
          const isHovered = hoveredComponentId === componentId;
          const popoverId = `popover-${componentId}`;
          const bgColor = index % 2 === 0
            ? 'bg-orange-400/20 dark:bg-orange-400/10'
            : 'bg-orange-500/20 dark:bg-orange-500/10';
          const borderColor = index % 2 === 0
            ? 'border-orange-400/50 dark:border-orange-400/30'
            : 'border-orange-500/50 dark:border-orange-500/30';
          const hoverBorderColor = index % 2 === 0
            ? 'hover:border-orange-400 dark:hover:border-orange-400'
            : 'hover:border-orange-500 dark:hover:border-orange-500';
          const indexBadgeBg = index % 2 === 0
            ? 'bg-orange-400 dark:bg-orange-400'
            : 'bg-orange-500 dark:bg-orange-500';

          return (
            <Popover
              key={index}
              open={openPopoverId === popoverId}
              onOpenChange={(open) => {
                setOpenPopoverId(open ? popoverId : null);
                if (open && hasSuggestion) {
                  const conclusionSuggestions = analysisResult.suggestions.filter(s => s.component_type === 'conclusion');
                  const suggestionIdx = conclusionSuggestions.findIndex(s => s.component_index === globalIndex);
                  if (suggestionIdx >= 0) {
                    scrollToElement(`suggestion-conclusion-${suggestionIdx}`);
                  }
                }
              }}
            >
              <PopoverTrigger asChild>
                <div
                  id={componentId}
                  className={`p-3 border-2 rounded-lg transition-all cursor-pointer relative ${bgColor} ${borderColor} ${hoverBorderColor} ${
                    isHovered ? 'shadow-lg scale-[1.02]' : ''
                  }`}
                  onMouseEnter={() => setHoveredComponentId(componentId)}
                  onMouseLeave={() => setHoveredComponentId(null)}
                >
                  <div className="flex items-start gap-3">
                    <Badge
                      variant="outline"
                      className={`shrink-0 h-6 w-6 flex items-center justify-center p-0 border-0 text-white font-bold ${indexBadgeBg}`}
                    >
                      C{index + 1}
                    </Badge>
                    <p className="text-sm flex-1">{conclusion.text}</p>
                    {hasSuggestion && (
                      <Lightbulb className="h-4 w-4 text-yellow-500 shrink-0 animate-pulse" />
                    )}
                  </div>
                </div>
              </PopoverTrigger>
              {hasSuggestion && relatedSuggestion && (
                <PopoverContent className="w-96" side="left" align="start">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="h-6 w-6 flex items-center justify-center p-0 border-orange-400 text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950 font-bold"
                      >
                        C{index + 1}
                      </Badge>
                      <h4 className="font-semibold text-sm">Sugerencia para esta conclusión</h4>
                    </div>
                    <p className="text-sm leading-relaxed">{relatedSuggestion.explanation}</p>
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
