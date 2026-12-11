'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CheckCircle, FolderOpen, History, Pencil, Save } from 'lucide-react';
import type { AnalysisResult, Conversation } from '@/lib/types';

const SECTION_TYPES = [
  { value: 'introducción', label: 'Introducción' },
  { value: 'planteamiento del problema', label: 'Planteamiento del problema' },
  { value: 'justificación', label: 'Justificación' },
  { value: 'objetivos', label: 'Objetivos' },
  { value: 'antecedentes', label: 'Antecedentes' },
  { value: 'marco teórico', label: 'Marco teórico' },
  { value: 'metodología', label: 'Metodología' },
  { value: 'desarrollo', label: 'Desarrollo' },
  { value: 'conclusiones', label: 'Conclusiones' },
] as const;

const HIDDEN_SECTION_TYPES = new Set(['oculto', 'eliminado']);

interface ConversationBarProps {
  conversation: Conversation | null;
  isEditingTitle: boolean;
  setIsEditingTitle: (v: boolean) => void;
  editTitle: string;
  setEditTitle: (v: string) => void;
  onSaveTitle: () => void;
  onSaveConversation: () => void;
  isSaving: boolean;
  token: string | null;
  analysisResult: AnalysisResult | null;
  showHighlights: boolean;
  setShowHighlights: (v: boolean) => void;
  onOpenHistory: () => void;
  onSectionTypeChange: (value: string) => void;
}

export function ConversationBar({
  conversation,
  isEditingTitle,
  setIsEditingTitle,
  editTitle,
  setEditTitle,
  onSaveTitle,
  onSaveConversation,
  isSaving,
  token,
  analysisResult,
  showHighlights,
  setShowHighlights,
  onOpenHistory,
  onSectionTypeChange,
}: ConversationBarProps) {
  const normalizedSectionType = conversation?.section_type?.trim().toLowerCase() || '';
  const sectionValue = HIDDEN_SECTION_TYPES.has(normalizedSectionType.toLowerCase())
    ? ''
    : normalizedSectionType;

  return (
    <Card className="shadow-lg border-2">
      <CardContent className="p-3 md:px-4 md:py-4">
        <div className="flex flex-col gap-3">
          {/* Row 1: Title + Section Type + Save */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <FolderOpen className="h-5 w-5 text-muted-foreground flex-shrink-0" />
              {isEditingTitle ? (
                <div className="flex gap-2 flex-1 min-w-0">
                  <Input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveTitle();
                      if (e.key === 'Escape') setIsEditingTitle(false);
                    }}
                    className="flex-1 min-w-0"
                    autoFocus
                  />
                  <Button size="sm" onClick={onSaveTitle} className="flex-shrink-0">
                    <CheckCircle className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <>
                  <span className="font-semibold truncate">
                    {conversation ? conversation.title : 'Sin guardar'}
                  </span>
                  {conversation && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 flex-shrink-0"
                      onClick={() => setIsEditingTitle(true)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Select
                value={sectionValue}
                onValueChange={onSectionTypeChange}
                disabled={!conversation}
              >
                <SelectTrigger className="w-[180px] h-9 text-xs">
                  <SelectValue placeholder="Tipo de sección" />
                </SelectTrigger>
                <SelectContent>
                  {SECTION_TYPES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={onSaveConversation}
                disabled={isSaving || !token}
              >
                <Save className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">
                  {isSaving ? 'Guardando...' : conversation ? 'Guardado ✓' : 'Crear Conversación'}
                </span>
                <span className="sm:hidden">
                  {isSaving ? 'Guardando...' : conversation ? '✓' : 'Crear'}
                </span>
              </Button>
            </div>
          </div>

          {/* Row 2: Highlight toggle + Versions */}
          <div className="flex items-center gap-2 border-t pt-3">
            {analysisResult && (
              <div className="flex items-center gap-2 px-3 py-1.5 border rounded-lg bg-muted/50">
                <input
                  type="checkbox"
                  id="highlight-toggle"
                  checked={showHighlights}
                  onChange={(e) => setShowHighlights(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-primary flex-shrink-0"
                />
                <label
                  htmlFor="highlight-toggle"
                  className="text-sm font-medium cursor-pointer select-none flex items-center gap-2"
                >
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className="w-3 h-3 rounded-full bg-blue-500"></span>
                    <span className="w-3 h-3 rounded-full bg-orange-500"></span>
                  </div>
                  <span className="hidden sm:inline">Resaltar componentes</span>
                  <span className="sm:hidden">Resaltar</span>
                </label>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={onOpenHistory}
              disabled={!conversation}
            >
              <History className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Ver Versiones</span>
              <span className="sm:hidden">Versiones</span>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
