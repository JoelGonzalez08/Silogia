'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { BarChart, FileText, Lightbulb, TrendingUp } from 'lucide-react';
import type { AnalysisResult } from '@/lib/types';

interface ParagraphEvaluationProps {
  analysisResult: AnalysisResult;
}

function getStrengthColor(strength: string): string {
  switch (strength) {
    case 'muy fuerte': return 'bg-green-500 text-white hover:bg-green-600';
    case 'fuerte': return 'bg-blue-500 text-white hover:bg-blue-600';
    case 'moderada': return 'bg-yellow-500 text-white hover:bg-yellow-600';
    case 'débil': return 'bg-red-500 text-white hover:bg-red-600';
    default: return 'bg-gray-500 text-white hover:bg-gray-600';
  }
}

function getProgressColor(score: number): string {
  if (score >= 70) return 'bg-green-500';
  if (score >= 50) return 'bg-blue-500';
  if (score >= 30) return 'bg-yellow-500';
  return 'bg-red-500';
}

export function ParagraphEvaluation({ analysisResult }: ParagraphEvaluationProps) {
  return (
    <Card className="shadow-lg border-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart className="h-5 w-5 text-primary" />
          Evaluación Argumentativa por Párrafo
        </CardTitle>
        <CardDescription>
          Análisis de la fuerza argumentativa de cada párrafo
        </CardDescription>
      </CardHeader>
      <CardContent>
        {analysisResult.paragraph_analysis && analysisResult.paragraph_analysis.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analysisResult.paragraph_analysis.map((para, idx) => (
              <div key={idx} className="border-2 rounded-lg p-4 hover:border-primary hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-3">
                  <Badge variant="outline" className="font-semibold">
                    <FileText className="h-3 w-3 mr-1" />
                    Párrafo {idx + 1}
                  </Badge>
                  <Badge className={getStrengthColor(para.strength)}>
                    <TrendingUp className="h-3 w-3 mr-1" />
                    {para.strength.charAt(0).toUpperCase() + para.strength.slice(1)}
                  </Badge>
                </div>

                <p className="text-sm text-muted-foreground mb-3 line-clamp-2 leading-relaxed">
                  {para.text}
                </p>

                <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                  <div className="flex items-center gap-1">
                    <Badge variant="outline" className="bg-blue-50 dark:bg-blue-950 border-blue-200">
                      {para.premises_count} premisas
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge variant="outline" className="bg-orange-50 dark:bg-orange-950 border-orange-200">
                      {para.conclusions_count} conclusiones
                    </Badge>
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1">
                    <span>{para.word_count} palabras</span>
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1">
                    <span>{Number((para.density * 100).toFixed(1)) + '% densidad'}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium">Fuerza argumentativa</span>
                    <span className="font-semibold">{para.strength_score} de 100</span>
                  </div>
                  <div className="relative">
                    <Progress value={para.strength_score} className="h-2" />
                    <div
                      className={`absolute top-0 left-0 h-2 rounded-full transition-all ${getProgressColor(para.strength_score)}`}
                      style={{ width: para.strength_score + '%' }}
                    />
                  </div>
                </div>

                {para.recommendation && (
                  <div className="mt-3 p-2.5 bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 rounded text-xs">
                    <p className="flex items-start gap-2">
                      <Lightbulb className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                      <span className="text-blue-800 dark:text-blue-200 leading-relaxed">{para.recommendation}</span>
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <BarChart className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No hay evaluación de párrafos disponible</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
